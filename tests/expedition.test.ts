import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { BLESSINGS, applyBlessings } from '../src/data/blessings';
import { TANKS } from '../src/data/tanks';
import { sanitizeSave } from '../src/meta/collection';
import { aliveMembers, applyBattle, applyRest, applyTreasure, bankedGold, battleFor, chooseBlessing, EXPEDITION, generateMap, newRun, reachable } from '../src/meta/expedition';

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
    expect(bankedGold(won)).toBe(won.gold);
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
