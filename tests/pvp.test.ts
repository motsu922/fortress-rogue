import { describe, expect, it } from 'vitest';
import { HERO_LIST } from '../src/data/tanks';
import { effectiveTankDef } from '../src/combat/loadout';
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

  it('ありえない守りは受け取らない（モンスター・同じキャラ2人・改行を含む名前・人数違い）', () => {
    const d = buildDefense(newSave())!;
    const j = () => JSON.parse(JSON.stringify(d));
    const monster = j();
    monster.heroes[0].tankId = 'orc_warrior';
    expect(sanitizeDefense(monster)).toBeNull();
    const dup = j();
    dup.heroes[1].tankId = dup.heroes[0].tankId;
    expect(sanitizeDefense(dup)).toBeNull();
    const name = j();
    name.name = '名前\n偽装';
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

  it('入力した名前を保存し、守りにも反映する', () => {
    const s = newSave();
    pvpOf(s).nickname = 'シノ丸77';
    expect(playerName(sanitizeSave(JSON.parse(JSON.stringify(s))))).toBe('シノ丸77');
    expect(sanitizeDefense(buildDefense(s))?.name).toBe('シノ丸77');
    for (const bad of ['公式', 'ＡＤＭＩＮ', 'あ'.repeat(11), '', 'a@b', 'a\u202eb']) expect(validName(bad)).toBe(false);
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

  it('同じ相手の記録は1日（日本時間）に1回だけ数える。日が変われば、また数える（DECISIONS 494）', () => {
    const s = newSave();
    arenaOf(s).points = 100;
    const day = 86400000;
    const base = 20000 * day; // 日本時間の 9:00
    const logs = [
      { id: 'a', attacker: 'X1', attackerName: '蒼き旅団', attackerWon: true, at: base + 1000 },
      { id: 'b', attacker: 'X1', attackerName: '蒼き旅団', attackerWon: true, at: base + 2000 },
      { id: 'c', attacker: 'X1', attackerName: '蒼き旅団', attackerWon: false, at: base + 3000 },
      { id: 'd', attacker: 'Y2', attackerName: '紅の狼', attackerWon: true, at: base + 4000 },
    ];
    const r = applyDefenseLogs(s, logs);
    expect(r.delta).toBe(PVP.defendLose * 2);
    expect(arenaOf(s).points).toBe(100 + PVP.defendLose * 2);
    expect(pvpOf(s).logs?.find((l) => l.id === 'b')?.pts).toBe(0);
    // 次の起動で届いた、同じ日の同じ相手も数えない
    const r2 = applyDefenseLogs(s, [{ id: 'e', attacker: 'X1', attackerName: '蒼き旅団', attackerWon: true, at: base + 5000 }]);
    expect(r2.delta).toBe(0);
    // 次の日は数える
    const r3 = applyDefenseLogs(s, [{ id: 'f', attacker: 'X1', attackerName: '蒼き旅団', attackerWon: true, at: base + day }]);
    expect(r3.delta).toBe(PVP.defendLose);
    // 保存し直しても覚えている
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(pvpOf(back).counted?.some((c) => c.u === 'X1')).toBe(true);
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

describe('対戦のデータを消す（DECISIONS 494）', () => {
  it('守りの記録・守り・匿名のアカウントを消し、端末のログインも忘れる', async () => {
    const calls: { url: string; method?: string; body?: string }[] = [];
    const store = new Map<string, string>([['archchronicle.pvp.auth', JSON.stringify({ uid: 'u1', refreshToken: 'R' })]]);
    let logsLeft = 2;
    const be = new FirebaseBackend(
      { apiKey: 'k', projectId: 'p' },
      async (url, init) => {
        calls.push({ url, method: init?.method, body: init?.body });
        let json: unknown = {};
        if (url.includes('securetoken')) json = { user_id: 'u1', id_token: 'T', refresh_token: 'R2', expires_in: '3600' };
        else if (url.endsWith('/defenses/u1:runQuery')) json = Array.from({ length: logsLeft }, (_, i) => ({ document: { name: `projects/p/databases/(default)/documents/defenses/u1/logs/l${i}` } }));
        else if (url.endsWith(':commit')) logsLeft = 0;
        return { ok: true, status: 200, json: async () => json };
      },
      { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) },
      () => 0,
    );
    await be.erase();
    const commit = calls.find((c) => c.url.endsWith('/documents:commit'))!;
    expect(JSON.parse(commit.body!).writes.map((w: { delete: string }) => w.delete.split('/').pop())).toEqual(['l0', 'l1']);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/documents/defenses/u1'))).toBe(true);
    expect(calls.some((c) => c.url.includes('accounts:delete'))).toBe(true);
    expect(store.get('archchronicle.pvp.auth')).toBe('');
  });

  it('一度もログインしていなければ、何も送らない', async () => {
    const calls: string[] = [];
    const be = new FirebaseBackend({ apiKey: 'k', projectId: 'p' }, async (url) => (calls.push(url), { ok: true, status: 200, json: async () => ({}) }), { get: () => null, set: () => undefined });
    await be.erase();
    expect(calls).toHaveLength(0);
  });
});

describe('対戦の釣り合いの表', () => {
  it('各SSRの対戦補正が両陣営で同じように効き、通常戦闘には残らない', () => {
    for (const h of HERO_LIST.filter(h => h.rarity === 'SSR')) {
      const units = [0, 1].map(team => ({ tankId: h.id, team, controller: 'ai' as const, name: h.name }));
      const setup = { stageId: 'canyon', seed: 699, mode: 'vsAi' as const, units };
      const { hp, dmg } = pvpTune(h.id);
      expect(hp).toBeGreaterThan(PVP.hpMult);
      expect(dmg).toBeGreaterThan(PVP.dmgMult);
      const pvp = new Battle({...setup, units: units.map(u => ({...u, hpMult: hp, firepowerMult: dmg}))});
      const regular = new Battle(setup);
      for (const t of pvp.tanks) {
        const base = regular.defOf(regular.tanks[t.id]);
        expect(t.maxHp).toBe(Math.round(base.maxHp * hp));
        expect(pvp.defOf(t).firepower).toBeCloseTo(base.firepower * dmg);
        expect(base.firepower).toBeCloseTo(effectiveTankDef(h.id).firepower);
        expect(base.maxHp).toBe(effectiveTankDef(h.id).maxHp);
      }
    }
  });

  it('最大HPの倍率が戦闘に効く', () => {
    const t = pvpTune('storm');
    expect(t.hp).toBeCloseTo(PVP.hpMult);
    const base = new Battle({ stageId: 'canyon', seed: 1, units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'a' }, { tankId: 'vulcan', team: 1, controller: 'ai', name: 'b' }] } as never);
    const pv = new Battle({ stageId: 'canyon', seed: 1, units: [{ tankId: 'storm', team: 0, controller: 'ai', name: 'a', hpMult: 1.5 }, { tankId: 'vulcan', team: 1, controller: 'ai', name: 'b' }] } as never);
    expect(pv.tanks[0].maxHp).toBe(Math.round(base.tanks[0].maxHp * 1.5));
  });
});
