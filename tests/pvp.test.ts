import { describe, expect, it } from 'vitest';
import { PVP, pvpTune } from '../src/data/pvp';
import { arenaOf, arenaOpponents } from '../src/meta/arena';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { applyDefenseLogs, buildDefense, cycleName, pickOpponents, playerName, pvpOf, sanitizeDefense, validName } from '../src/meta/pvp';
import type { RemoteDefense } from '../src/meta/pvp';
import { FirebaseBackend, MemoryBackend, defenseFromDoc, defenseToFields } from '../src/net/pvpBackend';
import { Battle } from '../src/core/battle';

describe('対戦（プレイヤーどうし）：守りの編成', () => {
  it('今の編成3人を写し、届いた形を検めても同じになる', () => {
    const s = newSave();
    const d = buildDefense(s)!;
    expect(d).not.toBeNull();
    expect(d.heroes).toHaveLength(3);
    expect(validName(d.name)).toBe(true);
    const back = sanitizeDefense(JSON.parse(JSON.stringify(d)))!;
    expect(back.heroes.map((h) => h.tankId)).toEqual(d.heroes.map((h) => h.tankId));
    expect(back.power).toBe(d.power);
  });

  it('ありえない守りは受け取らない（モンスター・同じキャラ2人・自由な名前・人数違い）', () => {
    const d = buildDefense(newSave())!;
    const j = () => JSON.parse(JSON.stringify(d));
    const monster = j();
    monster.heroes[0].tankId = 'orc_warrior';
    expect(sanitizeDefense(monster)).toBeNull();
    const dup = j();
    dup.heroes[1].tankId = dup.heroes[0].tankId;
    expect(sanitizeDefense(dup)).toBeNull();
    const name = j();
    name.name = 'ひどい名前';
    expect(sanitizeDefense(name)).toBeNull();
    const two = j();
    two.heroes.pop();
    expect(sanitizeDefense(two)).toBeNull();
    // 値は範囲に丸める・戦力は送られた値を使わず計算し直す
    const big = j();
    big.heroes[0].level = 9999;
    big.heroes[0].skills = { nope: 3 };
    big.power = 99999;
    const ok = sanitizeDefense(big)!;
    expect(ok.heroes[0].level).toBeLessThan(200);
    expect(Object.keys(ok.heroes[0].skills)).toHaveLength(0);
    expect(ok.power).toBeLessThan(1000);
  });

  it('名前は組み合わせから選び、保存データに残る', () => {
    const s = newSave();
    const a = playerName(s);
    const b = cycleName(s, 'b');
    expect(b).not.toBe(a);
    expect(validName(b)).toBe(true);
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(playerName(back)).toBe(b);
  });
});

describe('対戦：相手さがし・守りの記録', () => {
  const mk = (uid: string, power: number): RemoteDefense => ({ ...buildDefense(newSave())!, uid, power });

  it('戦力で段に分け、無い段はAIのライバルで埋める。自分の守りは出ない', () => {
    const s = newSave();
    const ai = arenaOpponents(s);
    const me = 100;
    const got = pickOpponents([mk('me', 100), mk('x', 101), mk('y', 150)], 'me', me, 0, ai);
    expect(got[0]).toBe(ai[0]);
    expect(got[1].uid).toBe('x');
    expect(got[2].uid).toBe('y');
    expect(got.every((o, i) => o.tier === i)).toBe(true);
  });

  it('守り切ると +、破られると −（0 未満にならない）。同じ記録は二度数えない', () => {
    const s = newSave();
    arenaOf(s).points = 2;
    const logs = [
      { id: 'a', attackerName: '蒼き旅団', attackerWon: false, at: 10 },
      { id: 'b', attackerName: '蒼き旅団', attackerWon: true, at: 20 },
      { id: 'c', attackerName: '蒼き旅団', attackerWon: true, at: 30 },
    ];
    const r = applyDefenseLogs(s, logs);
    expect(r.fresh).toHaveLength(3);
    expect(arenaOf(s).points).toBe(Math.max(0, Math.max(0, 2 + PVP.defendWin + PVP.defendLose) + PVP.defendLose));
    expect(applyDefenseLogs(s, logs).fresh).toHaveLength(0);
    expect(pvpOf(s).logs?.[0].id).toBe('c');
  });

  it('端末の中の通信先で、置く・探す・挑む・記録を読むがつながる', async () => {
    let t = 1000;
    const be = new MemoryBackend('alice', () => t);
    const sa = newSave();
    await be.putDefense(buildDefense(sa)!);
    be.me = 'bob';
    const found = await be.findDefenses(0, 100, 10);
    expect(found.map((d) => d.uid)).toEqual(['alice']);
    t = 2000;
    await be.reportAttack('alice', '紅の狼', true);
    be.me = 'alice';
    const logs = await be.myLogs(0, 10);
    expect(logs).toHaveLength(1);
    expect(logs[0].attackerWon).toBe(true);
  });
});

describe('対戦：Firebase（REST）の形', () => {
  it('守りは JSON の文字列とポイントで置き、届いた文書は検めてから使う', () => {
    const d = buildDefense(newSave())!;
    const f = defenseToFields(d);
    const back = defenseFromDoc({ name: 'projects/p/databases/(default)/documents/defenses/u1', fields: f })!;
    expect(back.uid).toBe('u1');
    expect(back.heroes).toHaveLength(3);
    expect(defenseFromDoc({ name: 'x/u2', fields: { data: { stringValue: '{bad' } } })).toBeNull();
  });

  it('匿名ログインしてから、守りを置き・探す（トークンは使い回す）', async () => {
    const calls: { url: string; method?: string; auth?: string; body?: string }[] = [];
    const store = new Map<string, string>();
    const be = new FirebaseBackend(
      { apiKey: 'k', projectId: 'p' },
      async (url, init) => {
        calls.push({ url, method: init?.method, auth: init?.headers?.Authorization, body: init?.body });
        const json = url.includes('accounts:signUp') ? { localId: 'u1', idToken: 'T', refreshToken: 'R', expiresIn: '3600' } : url.endsWith(':runQuery') ? [{ document: { name: 'a/b/defenses/u9', fields: defenseToFields(buildDefense(newSave())!) } }, {}] : {};
        return { ok: true, status: 200, json: async () => json };
      },
      { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) },
      () => 0,
    );
    await be.putDefense(buildDefense(newSave())!);
    const list = await be.findDefenses(0, 300, 20);
    expect(list.map((d) => d.uid)).toEqual(['u9']);
    expect(calls.filter((c) => c.url.includes('signUp'))).toHaveLength(1);
    expect(calls[1].url).toContain('/documents:commit');
    expect(calls[1].auth).toBe('Bearer T');
    expect(JSON.parse(calls[1].body!).writes[0].update.name).toContain('/defenses/u1');
    expect(JSON.parse(store.get('archchronicle.pvp.auth')!).refreshToken).toBe('R');
    // 自分の守りには挑めない
    await be.reportAttack('u1', '蒼き旅団', true);
    expect(calls.some((c) => c.url.includes('/logs'))).toBe(false);
  });
});

describe('対戦の釣り合いの表', () => {
  it('最大HPの倍率が戦闘に効く', () => {
    const t = pvpTune('storm');
    expect(t.hp).toBeCloseTo(PVP.hpMult);
    const base = new Battle({ stageId: 'canyon', seed: 1, units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'a' }, { tankId: 'vulcan', team: 1, controller: 'ai', name: 'b' }] } as never);
    const pv = new Battle({ stageId: 'canyon', seed: 1, units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'a', hpMult: 1.5 }, { tankId: 'vulcan', team: 1, controller: 'ai', name: 'b' }] } as never);
    expect(pv.tanks[0].maxHp).toBe(Math.round(base.tanks[0].maxHp * 1.5));
  });
});
