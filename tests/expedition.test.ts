import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { BLESSINGS, applyBlessings } from '../src/data/blessings';
import { TANKS } from '../src/data/tanks';
import { sanitizeSave } from '../src/meta/collection';
import { aliveMembers, applyBattle, applyRest, applyTreasure, bankedGold, clearBonus, rivalsFor, battleFor, buy, canBuy, canChoose, chooseBlessing, EVENTS, EXPEDITION, generateMap, leaveShop, newRun, openEvent, openShop, reachable, resolveEvent } from '../src/meta/expedition';
import type { EventId, RunState } from '../src/meta/expedition';

const team = [
  { tankId: 'guardian' as const, pilotId: null },
  { tankId: 'storm' as const, pilotId: null },
  { tankId: 'medic' as const, pilotId: null },
];

describe('遠征の地図', () => {
  it('同じシードなら同じ地図。どのマスからもボスへたどり着け、どのマスにも道が来ている', () => {
    for (let seed = 1; seed < 40; seed++) {
      const a = generateMap(seed);
      expect(generateMap(seed)).toEqual(a);
      const boss = a.find((n) => n.kind === 'boss')!;
      expect(boss.floor).toBe(EXPEDITION.floors);
      for (const n of a) {
        if (n.kind !== 'boss') expect(n.next.length).toBeGreaterThan(0);
        if (n.floor > 0) expect(a.some((m) => m.next.includes(n.id))).toBe(true);
        for (const id of n.next) expect(a[id].floor).toBe(n.floor + 1);
      }
      // ボスの直前は休息
      for (const n of a.filter((x) => x.floor === EXPEDITION.floors - 1)) expect(n.kind).toBe('rest');
    }
  });
});

describe('遠征の進行', () => {
  it('戦闘のHPを持ち越し、勝てば金貨と祝福の3択。倒れた仲間は休息で復活', () => {
    let run = newRun(7, team);
    const first = reachable(run)[0];
    expect(run.nodes[first].floor).toBe(0);
    run = applyBattle(run, first, true, [
      { member: 0, ratio: 0.6 },
      { member: 1, ratio: 0 },
      { member: 2, ratio: 0.9 },
    ]);
    expect(run.party.map((m) => m.hp)).toEqual([0.6, 0, 0.9]);
    expect(aliveMembers(run)).toEqual([0, 2]);
    expect(run.gold).toBeGreaterThan(0);
    expect(run.pending?.choices).toHaveLength(3);
    expect(reachable(run)).toEqual([]); // 選ぶまで進めない
    run = chooseBlessing(run, run.pending!.choices[0]);
    expect(run.blessings).toHaveLength(1);
    // 休息マスを無理やり通る
    const restId = run.nodes.find((n) => n.kind === 'rest')!.id;
    const r2 = applyRest({ ...run, current: run.nodes.find((n) => n.next.includes(restId))?.id ?? null }, restId);
    expect(r2.party[1].hp).toBe(EXPEDITION.rest.revive);
    expect(r2.party[0].hp).toBeCloseTo(0.95);
  });

  it('全滅か負けで終わり（金貨は半分持ち帰る）。ボスを倒すと踏破（全部持ち帰る）', () => {
    let run = newRun(3, team);
    run = { ...run, gold: 200 };
    const lost = applyBattle(run, reachable(run)[0], false, [{ member: 0, ratio: 0 }]);
    expect(lost.over).toBe('defeat');
    expect(bankedGold(lost)).toBe(Math.round((200 + 0) * 0.5) || bankedGold(lost));
    const boss = run.nodes.find((n) => n.kind === 'boss')!;
    const before = run.nodes.find((n) => n.next.includes(boss.id))!;
    const won = applyBattle({ ...run, current: before.id }, boss.id, true, [{ member: 0, ratio: 0.5 }]);
    expect(won.over).toBe('victory');
    expect(bankedGold(won)).toBe(won.gold + clearBonus(won.depth));
    expect(clearBonus(1)).toBe(450);
    expect(clearBonus(3)).toBe(750);
  });

  it('宝箱は金貨と祝福の3択。行けないマスへは入れない', () => {
    const run = newRun(11, team);
    const far = run.nodes.find((n) => n.floor === 3)!;
    expect(() => applyTreasure(run, far.id)).toThrow();
  });

  it('戦闘の内容：強敵は4体、ボスはボス戦。序盤はやさしい', () => {
    const run = newRun(5, team);
    const b0 = battleFor(run, reachable(run)[0]);
    expect(b0.difficulty).toBe('easy');
    expect(b0.formation).toBe('3');
    const boss = run.nodes.find((n) => n.kind === 'boss')!;
    expect(battleFor(run, boss.id).formation).toBe('boss');
  });

  it('進行中の遠征は保存データに残り、壊れていたら捨てる', () => {
    const run = newRun(9, team);
    const s = sanitizeSave(JSON.parse(JSON.stringify({ run })));
    expect(s.run?.nodes.length).toBe(run.nodes.length);
    expect(sanitizeSave({ run: { nodes: 'x' } }).run).toBeNull();
  });
});

describe('祝福と開始HP', () => {
  it('祝福は性能に重なって効き、開始HPの割合で戦闘を始める', () => {
    const base = TANKS.storm;
    const d = applyBlessings(base, ['sharp', 'sharp', 'iron']);
    expect(d.firepower).toBeCloseTo(base.firepower * 1.15 * 1.15);
    expect(d.armor).toBeCloseTo(base.armor * 0.88);
    expect(Object.keys(BLESSINGS).length).toBeGreaterThanOrEqual(12);
    const b = new Battle({
      seed: 1,
      stageId: 'canyon',
      mode: 'vsAi',
      units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'P', startHp: 0.5, blessings: ['vigor'] },
        { tankId: 'goblin_archer', team: 1, controller: 'ai', name: 'E' },
      ],
    });
    const me = b.tanks[0];
    expect(me.maxHp).toBe(Math.round(base.maxHp * 1.15));
    expect(me.hp).toBe(Math.round(me.maxHp * 0.5));
  });
});

/** そのマスの1つ前に居ることにする */
const before = (run: RunState, id: number): RunState => ({ ...run, current: run.nodes.find((n) => n.next.includes(id))?.id ?? null });

describe('商人', () => {
  it('どの地図にも商人が1つ以上ある', () => {
    for (let seed = 1; seed < 40; seed++) expect(generateMap(seed).some((n) => n.kind === 'shop')).toBe(true);
  });

  it('回復薬・蘇生・祝福を金貨で買える。売り切れ・金貨不足・効果が無いときは買えない。開いている間は先へ進めない', () => {
    let run = newRun(21, team);
    const shopId = run.nodes.find((n) => n.kind === 'shop')!.id;
    run = { ...before(run, shopId), gold: 300, party: [{ ...run.party[0], hp: 0.4 }, { ...run.party[1], hp: 0 }, run.party[2]] };
    run = openShop(run, shopId);
    expect(run.shop!.items.map((i) => i.kind)).toEqual(['potion', 'revive', 'blessing', 'blessing', 'blessing']);
    expect(reachable(run)).toEqual([]);
    run = buy(run, 0); // 回復薬
    expect(run.party[0].hp).toBeCloseTo(0.65);
    expect(run.party[1].hp).toBe(0); // 倒れた仲間には効かない
    run = buy(run, 1); // 蘇生
    expect(run.party[1].hp).toBe(0.5);
    expect(canBuy(run, 1)).toBe(false); // 売り切れ
    const price = run.shop!.items[2].price;
    const g = run.gold;
    run = buy(run, 2);
    expect(run.blessings).toHaveLength(1);
    expect(run.gold).toBe(g - price);
    run = { ...run, gold: 5 };
    expect(canBuy(run, 3)).toBe(false); // 金貨不足
    run = leaveShop(run);
    expect(reachable(run).length).toBeGreaterThan(0);
  });
});

describe('出来事', () => {
  const at = (id: EventId, extra: Partial<RunState> = {}) => {
    const run = newRun(31, team);
    const node = run.nodes.find((n) => n.floor === 2)!;
    return { ...before(run, node.id), ...extra, current: node.id, visited: [node.id], event: { nodeId: node.id, id } } as RunState;
  };
  it('出来事のマスに入ると選択肢が出て、選ぶまで進めない', () => {
    let run = newRun(31, team);
    const ev = run.nodes.find((n) => n.floor >= 1)!;
    run = openEvent(before(run, ev.id), ev.id);
    expect(run.event).not.toBeNull();
    expect(EVENTS[run.event!.id].choices.length).toBeGreaterThanOrEqual(2);
    expect(reachable(run)).toEqual([]);
    run = resolveEvent(run, 1);
    expect(run.event).toBeNull();
  });
  it('祠：HPを捧げて祝福', () => {
    const r = resolveEvent(at('shrine'), 0);
    expect(r.blessings).toHaveLength(1);
    expect(r.party[0].hp).toBeCloseTo(0.85);
  });
  it('行商人：金貨40で祝福の3択（金貨が足りなければ選べない）', () => {
    expect(canChoose(at('peddler', { gold: 10 }), 0)).toBe(false);
    const r = resolveEvent(at('peddler', { gold: 100 }), 0);
    expect(r.gold).toBe(60);
    expect(r.pending?.choices).toHaveLength(3);
  });
  it('泉：HP回復、または金貨で倒れた仲間を復活', () => {
    const hurt = at('spring', { gold: 50 });
    hurt.party = [{ ...hurt.party[0], hp: 0.5 }, { ...hurt.party[1], hp: 0 }, hurt.party[2]];
    expect(resolveEvent(hurt, 0).party[0].hp).toBeCloseTo(0.8);
    const rev = resolveEvent(hurt, 1);
    expect(rev.party[1].hp).toBe(0.25);
    expect(rev.gold).toBe(20);
  });
  it('宝箱・賭場は同じシードなら同じ結果', () => {
    const a = resolveEvent(at('trapped_chest'), 0);
    expect(resolveEvent(at('trapped_chest'), 0)).toEqual(a);
    expect(a.gold).toBe(90);
    const g = resolveEvent(at('gamble', { gold: 100 }), 0);
    expect([50, 150]).toContain(g.gold);
  });
});

describe('祝福はパーティに効くものだけ', () => {
  it('近接職のいないパーティには「持久の祝福（スタミナ）」を出さない・騎士がいれば出ることがある', () => {
    const ranged = ['storm', 'vulcan', 'medic'].map((t) => ({ tankId: t as 'storm', pilotId: null }));
    const melee = ['guardian', 'vulcan', 'medic'].map((t) => ({ tankId: t as 'storm', pilotId: null }));
    let seenStamina = false;
    for (let seed = 1; seed <= 60; seed++) {
      const r1 = newRun(seed, ranged);
      const n1 = reachable(r1)[0];
      expect(applyTreasure(r1, n1).pending!.choices).not.toContain('stamina');
      const r2 = newRun(seed, melee);
      if (applyTreasure(r2, reachable(r2)[0]).pending!.choices!.includes('stamina')) seenStamina = true;
    }
    expect(seenStamina).toBe(true);
  });
});


describe('強敵のライバル冒険者（DECISIONS 172）', () => {
  it('強敵のマスだけ、パーティにいない英雄が2人出る。深度1は R・SR だけ、同じ遠征なら同じ顔ぶれ', () => {
    const team = [{ tankId: 'storm' as const, pilotId: null }, { tankId: 'vulcan' as const, pilotId: null }, { tankId: 'medic' as const, pilotId: null }];
    let elites = 0;
    for (let s = 1; s < 40; s++) {
      const run = newRun(s, team);
      for (const n of run.nodes) {
        const r = rivalsFor(run, n.id);
        if (n.kind !== 'elite') {
          expect(r).toEqual([]);
          continue;
        }
        elites++;
        expect(r.length).toBe(2);
        expect(new Set(r.map((x) => x.tankId)).size).toBe(2);
        for (const x of r) {
          expect(TANKS[x.tankId].monster).toBeFalsy();
          expect(['R', 'SR']).toContain(TANKS[x.tankId].rarity);
          expect(['storm', 'vulcan', 'medic']).not.toContain(x.tankId);
          expect(x.level).toBeGreaterThan(1);
        }
        expect(rivalsFor(run, n.id)).toEqual(r);
        expect(battleFor(run, n.id).rivals).toEqual(r);
      }
    }
    expect(elites).toBeGreaterThan(10);
    // 深い遠征では SSR も出うる・星とレベルが上がる
    const deep = newRun(5, team, 3);
    const e = deep.nodes.find((n) => n.kind === 'elite');
    if (e) for (const x of rivalsFor(deep, e.id)) expect(x.level).toBeGreaterThanOrEqual(20);
  });
});
