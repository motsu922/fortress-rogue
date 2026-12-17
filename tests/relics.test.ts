import { describe, expect, it } from 'vitest';
import { applyBattle, applyTreasure, buy, canHoldRelic, chooseRelic, newRun, openShop, reachable, sanitizeRun } from '../src/meta/expedition';
import type { RunState } from '../src/meta/expedition';
import { RELIC, RELICS, RELIC_LIST, applyRelics } from '../src/data/relics';
import { TANKS } from '../src/data/tanks';
import { Battle } from '../src/core/battle';

const team = (['storm', 'vulcan', 'medic'] as const).map((t) => ({ tankId: t, pilotId: null }));
/** そのマスまで進めた形にする（道の検査を通す） */
const at = (run: RunState, id: number): RunState => {
  const n = run.nodes[id];
  const prev = run.nodes.find((x) => x.next.includes(id));
  return { ...run, current: n.floor === 0 ? null : prev!.id, visited: n.floor === 0 ? [] : [prev!.id] };
};

describe('秘宝（DECISIONS 463）', () => {
  it('宝箱と強敵では秘宝の3択、ふつうの戦闘は祝福のまま', () => {
    for (let seed = 1; seed < 20; seed++) {
      let run = newRun(seed, team);
      const tr = run.nodes.find((n) => n.kind === 'treasure');
      if (tr) {
        const r = applyTreasure(at(run, tr.id), tr.id);
        expect(r.relicPick?.choices).toHaveLength(3);
        expect(r.pending).toBeNull();
        expect(reachable(r)).toEqual([]);
      }
      const el = run.nodes.find((n) => n.kind === 'elite');
      if (el) {
        const r = applyBattle(at(run, el.id), el.id, true, []);
        expect(r.relicPick?.choices).toHaveLength(3);
      }
      run = applyBattle(run, reachable(run)[0], true, []);
      expect(run.pending?.choices.length).toBeGreaterThan(0);
      expect(run.relicPick ?? null).toBeNull();
    }
  });

  it('選んだ秘宝は選んだ仲間だけが持つ。1人2つまで・同じ物は2つ持てない・もう持っている物はもう出ない', () => {
    let run = newRun(3, team);
    const pick = (id: (typeof RELIC_LIST)[number]['id'], member: number) => {
      run = { ...run, relicPick: { choices: [id] } };
      run = chooseRelic(run, id, member);
    };
    pick('glass_sword', 0);
    expect(run.party[0].relics).toEqual(['glass_sword']);
    expect(run.party[1].relics ?? []).toEqual([]);
    expect(canHoldRelic(run, 0, 'glass_sword')).toBe(false);
    pick('star_hourglass', 0);
    expect(canHoldRelic(run, 0, 'vampire_fang')).toBe(false); // 2つまで
    expect(canHoldRelic(run, 1, 'vampire_fang')).toBe(true);
    const tr = run.nodes.find((n) => n.kind === 'treasure') ?? run.nodes.find((n) => n.floor === 0)!;
    const r = applyTreasure(at(run, tr.id), tr.id);
    expect(r.relicPick!.choices).not.toContain('glass_sword');
    expect(r.relicPick!.choices).not.toContain('star_hourglass');
    // 受け取らない
    expect(chooseRelic(r, null).relicPick).toBeNull();
  });

  it('もう同じ仕組みを持つ仲間には持たせられない（カイエンに背水の誓い・剣だけの仲間に追尾）', () => {
    const run = newRun(5, [{ tankId: 'crimson_sword', pilotId: null }, ...team.slice(1)]);
    expect(TANKS.crimson_sword.lastStand).toBeTruthy();
    expect(canHoldRelic(run, 0, 'oath_last')).toBe(false);
    expect(canHoldRelic(run, 1, 'oath_last')).toBe(true);
  });

  it('商人で秘宝を買うと、持たせる仲間を選ぶ（受け取らないは選べない）', () => {
    let run = newRun(21, team);
    const shopId = run.nodes.find((n) => n.kind === 'shop')!.id;
    run = { ...at(run, shopId), gold: 999 };
    run = openShop(run, shopId);
    const i = run.shop!.items.findIndex((x) => x.kind === 'relic');
    expect(i).toBeGreaterThan(0);
    const id = run.shop!.items[i].relic!;
    run = buy(run, i);
    expect(run.relicPick).toEqual({ choices: [id], bought: true });
    expect(chooseRelic(run, null).relicPick).toEqual({ choices: [id], bought: true });
    run = chooseRelic(run, id, 2);
    expect(run.party[2].relics).toEqual([id]);
    expect(run.gold).toBeLessThan(999);
  });

  it('保存データの読み戻しで壊れた秘宝は消える', () => {
    const run = newRun(8, team);
    const raw = JSON.parse(JSON.stringify({ ...run, party: run.party.map((m, i) => ({ ...m, relics: i === 0 ? ['glass_sword', 'nope'] : 'x' })), relicPick: { choices: ['nope'] } }));
    const r = sanitizeRun(raw)!;
    expect(r.party[0].relics).toEqual(['glass_sword']);
    expect(r.party[1].relics).toEqual([]);
    expect(r.relicPick).toBeNull();
  });

  it('秘宝は持っている仲間の戦闘の性能だけを変える', () => {
    const d = applyRelics(TANKS.storm, ['glass_sword', 'guide_ring']);
    expect(d.firepower).toBeCloseTo(TANKS.storm.firepower * RELIC.glass.firepower);
    expect(d.armor).toBeCloseTo(TANKS.storm.armor * RELIC.glass.taken);
    expect(d.linkPadAdd).toBe(RELIC.linkPad);
    const b = new Battle({
      mode: 'vsAi',
      stageId: 'canyon',
      seed: 7,
      units: [
        { tankId: 'storm', team: 0, controller: 'human', name: 'A', relics: ['vampire_fang', 'alchemy_tome'] },
        { tankId: 'vulcan', team: 0, controller: 'human', name: 'B' },
        { tankId: 'orc_warrior', team: 1, controller: 'ai', name: 'E' },
      ],
    });
    expect(b.defOf(b.tanks[0]).killHeal).toBe(RELIC.killHeal);
    expect(b.defOf(b.tanks[0]).reactBoost).toBe(RELIC.reactBoost);
    expect(b.defOf(b.tanks[1]).killHeal).toBeUndefined();
  });

  it('どの秘宝にも名前と説明がある', () => {
    for (const r of RELIC_LIST) {
      expect(r.name.length).toBeGreaterThan(1);
      expect(r.text.length).toBeGreaterThan(4);
      expect(RELICS[r.id]).toBe(r);
    }
  });
});
