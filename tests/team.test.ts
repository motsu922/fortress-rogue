import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { waitForSkill } from './skillSetup';
import { Rng } from '../src/core/rng';
import type { BattleSetup, UnitSetup } from '../src/core/types';
import { STAGES } from '../src/data/stages';
import { sanitizeSave } from '../src/meta/collection';

function teamSetup(seed: number, stageId: string, enemyTeams: number[]): BattleSetup {
  const units: UnitSetup[] = [];
  for (let i = 0; i < 3; i++) units.push({ tankId: (['storm', 'vulcan', 'phantom'] as const)[i], team: 0, controller: 'ai', difficulty: 'normal', name: `P${i + 1}` });
  enemyTeams.forEach((n, ti) => {
    for (let i = 0; i < n; i++) units.push({ tankId: (['phantom', 'storm', 'vulcan', 'storm'] as const)[i], team: ti + 1, controller: 'ai', difficulty: 'easy', name: `E${ti}${i}` });
  });
  return { seed, stageId, mode: 'vsAi', units, stageScale: 1.25 };
}

describe('team battles', () => {
  for (const st of STAGES) {
    it(`${st.id}: 3v3 and 3v3v3 spawn grounded, grouped by team, and AI can damage`, () => {
      for (const [seed, teams] of [[1, [3]], [2, [4]], [3, [3, 3]]] as const) {
        const b = new Battle(teamSetup(seed, st.id, [...teams]));
        expect(b.terrain.width).toBe(st.width * 1.25);
        for (const t of b.tanks) expect(t.grounded, `${st.id}/${seed}/${t.name}`).toBe(true);
        // 同じ位置に重ならない
        const xs = b.tanks.map((t) => t.x).sort((a, c) => a - c);
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(30);
        // チームごとにまとまっている（プレイヤーは左側）
        const avg = (team: number) => {
          const m = b.tanks.filter((t) => t.team === team);
          return m.reduce((s, t) => s + t.x, 0) / m.length;
        };
        expect(avg(0)).toBeLessThan(avg(1));
        // 各機体から最寄りの敵は標準弾の射程（約900px）内
        for (const t of b.tanks) {
          const nearest = Math.min(...b.tanks.filter((o) => o.team !== t.team).map((o) => Math.abs(o.x - t.x)));
          expect(nearest).toBeLessThan(880);
        }
        // 飛び道具の仲間（剣士は撃たない）の誰かが、動かずに敵へ当てられる
        const best = Math.max(...b.tanks.filter((t) => t.team === 0 && t.defId !== 'phantom').map((t) => planAiAction(b, t.id, 'normal', new Rng(seed), false).shot?.expectedDamage ?? 0));
        expect(best, `${st.id}/${seed}`).toBeGreaterThan(0);
      }
    }, 60000);
  }

  it('a 3-team melee: AI targets any other team and avoids friendly fire', () => {
    const b = new Battle(teamSetup(5, 'highland', [3, 3]));
    const me = b.active!;
    waitForSkill(b, 'snare');
    const plan = planAiAction(b, me.id, 'hard', new Rng(1), false);
    expect(plan.shot).not.toBeNull();
    expect(plan.shot!.selfDamage).toBe(0);
  }, 30000);

  it('a 3v3 battle is decided only when a whole team is wiped out', () => {
    const b = new Battle(teamSetup(9, 'canyon', [3]));
    const rng = new Rng(3);
    let guard = 0;
    while (b.phase !== 'over' && guard++ < 200) {
      while (b.phase !== 'aiming' && (b.phase as string) !== 'over') b.step();
      if ((b.phase as string) === 'over') break;
      const p = planAiAction(b, b.activeId, 'easy', rng, false);
      if (p.shot) {
        b.apply({ type: 'weapon', weaponId: p.shot.weaponId });
        b.apply({ type: 'face', facing: p.shot.facing });
        b.apply({ type: 'aim', angle: p.shot.angle });
        b.apply({ type: 'power', power: p.shot.power });
        b.apply({ type: 'fire' });
      } else b.apply({ type: 'endTurn' });
      b.step();
    }
    expect(b.phase).toBe('over');
    const alive = (team: number) => b.tanks.some((t) => t.team === team && t.alive);
    if (b.result === 'victory') expect(alive(1)).toBe(false);
    else expect(alive(0)).toBe(false);
  }, 120000);

  it('migrates an old single-tank save into a 3-slot team', () => {
    const s = sanitizeSave({ coins: 100, tanks: { storm: 1, vulcan: 1 }, pilots: { hal: 1, mina: 1 }, selectedTank: 'vulcan', selectedPilot: 'mina' });
    expect(s.team).toHaveLength(3);
    expect(s.team[0]).toMatchObject({ tank: 'vulcan', pilot: 'hal' }); // 装備の作り直しでリセット：はじめの装備（DECISIONS 308）
    expect(new Set(s.team.map((t) => t.unit)).size).toBe(3); // 3枠に別々の英雄
    expect(s.team[1].pilot).toBeNull();
    const dup = sanitizeSave({ tanks: { storm: 1 }, pilots: { hal: 1 }, team: [{ tank: 'storm', pilot: 'hal' }, { tank: 'storm', pilot: 'hal' }, { tank: 'nope', pilot: null }] });
    expect(dup.team[1].pilot).toBeNull(); // パイロットの重複は外す
    expect(dup.team.map(t => t.tank)).toEqual(['storm', 'guardian', 'medic']); // 重複・未所持の枠は空いている初期の仲間で埋める
  });
});
