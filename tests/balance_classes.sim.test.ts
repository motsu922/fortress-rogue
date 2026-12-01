import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { AiController } from '../src/ui/aiController';

/**
 * 職業バランスの検証（BALANCE=1 のときのみ実行。画面と同じ AiController で戦わせる）
 *   BALANCE=1 BALANCE_MODE=pvp|pve BALANCE_N=3 npx vitest run tests/balance_classes.sim.test.ts
 * pvp：1対1の総当たり（左右入れ替え・4ステージ）。pve：同じ職業3人 vs 魔物3体（遠征・自由戦闘に近い）。
 * team：弓使い＋魔法使い＋各職業 vs 魔物3体（補助職の連携の効き）
 */
const CLASSES: TankId[] = ['guardian', 'storm', 'vulcan', 'vulcan_titan', 'phantom_mirage', 'phantom', 'medic'];
const STAGES = ['canyon', 'sky', 'highland', 'fortress'];

interface Result { winner: number | null; turns: number; dealt: Record<number, number>; taken: Record<number, number>; hpLeft: Record<number, number> }

function play(units: UnitSetup[], seed: number, stageId: string): Result {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units });
  const ai = new AiController(b);
  const dealt: Record<number, number> = {};
  const taken: Record<number, number> = {};
  let turns = 0;
  let guard = 0;
  while (b.phase !== 'over' && guard++ < 400_000 && turns < 160) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        turns++;
        ai.begin(e.unitId);
      }
      if (e.type === 'damage' && e.sourceId !== undefined) {
        const src = b.tanks[e.sourceId];
        const dst = b.tanks[e.unitId];
        if (src && dst && src.team !== dst.team) {
          dealt[src.team] = (dealt[src.team] ?? 0) + e.amount;
          taken[dst.team] = (taken[dst.team] ?? 0) + e.amount;
        }
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const hpLeft: Record<number, number> = {};
  for (const t of b.tanks) hpLeft[t.team] = (hpLeft[t.team] ?? 0) + Math.max(0, t.hp) / t.maxHp / units.filter((u) => u.team === t.team).length;
  const alive = new Set(b.tanks.filter((t) => t.alive).map((t) => t.team));
  return { winner: b.phase === 'over' && alive.size === 1 ? [...alive][0] : null, turns, dealt, taken, hpLeft };
}

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('class balance', () => {
  it('simulate', () => {
    const N = Number(process.env.BALANCE_N ?? 2);
    const mode = process.env.BALANCE_MODE ?? 'pvp';
    const lines: string[] = [];
    let seed = 9000;
    if (mode === 'pvp') {
      const win: Record<string, number> = {};
      const games: Record<string, number> = {};
      const draws: Record<string, number> = {};
      const pair: Record<string, string> = {};
      for (const a of CLASSES)
        for (const bb of CLASSES) {
          if (a === bb) continue;
          let wa = 0;
          for (let s = 0; s < N; s++) {
            const sd = seed++;
            const r = play([
              { tankId: a, team: 0, controller: 'ai', difficulty: 'hard', name: 'A' },
              { tankId: bb, team: 1, controller: 'ai', difficulty: 'hard', name: 'B' },
            ], sd, STAGES[sd % 4]);
            games[a] = (games[a] ?? 0) + 1;
            games[bb] = (games[bb] ?? 0) + 1;
            if (r.winner === 0) { win[a] = (win[a] ?? 0) + 1; wa++; }
            else if (r.winner === 1) win[bb] = (win[bb] ?? 0) + 1;
            else { draws[a] = (draws[a] ?? 0) + 1; draws[bb] = (draws[bb] ?? 0) + 1; wa += 0.5; }
          }
          pair[`${a}>${bb}`] = `${wa}/${N}`;
        }
      lines.push('== 1対1 総当たり（勝率・引き分け） ==');
      for (const c of CLASSES) lines.push(`${TANKS[c].name.padEnd(6, '　')} 勝率 ${(((win[c] ?? 0) / games[c]) * 100).toFixed(0).padStart(3)}%  引分 ${draws[c] ?? 0}/${games[c]}`);
      lines.push('== 組み合わせ（左が先に名前の職業の勝ち数。左右入替の合計） ==');
      for (const a of CLASSES) lines.push(`${TANKS[a].name.padEnd(6, '　')} ` + CLASSES.filter((b) => b !== a).map((b) => {
        const [x] = pair[`${a}>${b}`].split('/').map(Number);
        const [y] = pair[`${b}>${a}`].split('/').map(Number);
        return `${TANKS[b].name}:${(x + (N - y))}/${2 * N}`;
      }).join(' '));
    } else if (mode === 'team') {
      // 弓使い＋魔法使いに、3人目として各職業を入れる（補助職が仲間をどれだけ活かすか）
      lines.push(`== 弓使い＋魔法使い＋（3人目） vs 魔物3体（敵の精度 ${process.env.BALANCE_FOE ?? 'normal'}） ==`);
      for (const c of CLASSES) {
        let w = 0, turns = 0, dealt = 0, hp = 0;
        let s2 = 7000;
        for (let s = 0; s < N; s++) {
          const sd = s2 + s;
          const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
          const units: UnitSetup[] = [
            ...(['storm', 'vulcan', c] as TankId[]).map((id, i) => ({ tankId: id, team: 0, controller: 'ai' as const, difficulty: 'hard' as const, name: `P${i}` })),
            ...foes.map((f, i) => ({ tankId: f, team: 1, controller: 'ai' as const, difficulty: (process.env.BALANCE_FOE ?? 'normal') as 'normal', name: `E${i}` })),
          ];
          const r = play(units, sd, STAGES[sd % 4]);
          if (r.winner === 0) w++;
          turns += r.turns; dealt += r.dealt[0] ?? 0; hp += r.hpLeft[0] ?? 0;
        }
        lines.push(`3人目 ${TANKS[c].name.padEnd(6, '　')} 勝率 ${((w / N) * 100).toFixed(0).padStart(3)}%  手番 ${(turns / N).toFixed(0).padStart(3)}  与ダメ ${(dealt / N).toFixed(0).padStart(5)}  残りHP ${((hp / N) * 100).toFixed(0)}%`);
      }
    } else {
      lines.push(`== 同じ職業3人 vs 魔物3体（攻撃役2＋支援1、敵の精度 ${process.env.BALANCE_FOE ?? 'normal'}） ==`);
      for (const c of CLASSES) {
        let w = 0, turns = 0, dealt = 0, taken = 0, hp = 0;
        for (let s = 0; s < N; s++) {
          const sd = seed++;
          const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
          const units: UnitSetup[] = [
            ...[0, 1, 2].map((i) => ({ tankId: c, team: 0, controller: 'ai' as const, difficulty: 'hard' as const, name: `P${i}` })),
            ...foes.map((f, i) => ({ tankId: f, team: 1, controller: 'ai' as const, difficulty: (process.env.BALANCE_FOE ?? 'normal') as 'normal', name: `E${i}` })),
          ];
          const r = play(units, sd, STAGES[sd % 4]);
          if (r.winner === 0) w++;
          turns += r.turns; dealt += r.dealt[0] ?? 0; taken += r.taken[0] ?? 0; hp += r.hpLeft[0] ?? 0;
        }
        lines.push(`${TANKS[c].name.padEnd(6, '　')} 勝率 ${((w / N) * 100).toFixed(0).padStart(3)}%  手番 ${(turns / N).toFixed(0).padStart(3)}  与ダメ ${(dealt / N).toFixed(0).padStart(5)}  被ダメ ${(taken / N).toFixed(0).padStart(5)}  残りHP ${((hp / N) * 100).toFixed(0)}%`);
      }
    }
    const out = '\n' + lines.join('\n');
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, out);
    console.log(out);
  }, 3_600_000);
});
