import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { BattleCommand, UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { AiController } from '../src/ui/aiController';

/**
 * キャラ（二つ名つき＝限定・ハズレ枠）ごとの検証。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_N=6 BALANCE_OUT=out.txt npx vitest run tests/balance_chars.sim.test.ts
 * 各キャラ＋同じ2人の仲間（騎士・魔法使い）vs 魔物3体。勝率・与ダメと、わざごとの使用回数を出す。
 * BALANCE_ONLY=id1,id2 で対象を絞れる。BALANCE_ATB=1 でセミリアルタイム。
 */
const STAGES = ['canyon', 'sky', 'highland', 'fortress'];
const PARTNERS: TankId[] = ['guardian', 'vulcan'];

function play(units: UnitSetup[], seed: number, stageId: string, watch: number) {
  // BALANCE_ATB=1：セミリアルタイム（DECISIONS 256）
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: process.env.BALANCE_ATB === '1' });
  const ai = new AiController(b);
  const used: Record<string, number> = {};
  const orig = b.apply.bind(b);
  b.apply = (c: BattleCommand) => {
    if (c.type === 'hook' && b.activeId === watch && b.phase === 'aiming') used.hook = (used.hook ?? 0) + 1;
    if (c.type === 'fire' && b.activeId === watch && b.phase === 'aiming') {
      const id = b.weaponOf(b.tanks[watch]).id;
      used[id] = (used[id] ?? 0) + 1;
    }
    return orig(c);
  };
  let dealt = 0;
  let mine = 0;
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
        if (src && dst && src.team !== dst.team && src.team === 0) {
          dealt += e.amount;
          if (src.id === watch) mine += e.amount;
        }
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const alive = new Set(b.tanks.filter((t) => t.alive).map((t) => t.team));
  const win = b.phase === 'over' && alive.size === 1 && alive.has(0);
  return { win, turns, dealt, mine, used, survived: b.tanks[watch].alive };
}

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('character balance', () => {
  it('simulate', () => {
    const N = Number(process.env.BALANCE_N ?? 4);
    const only = process.env.BALANCE_ONLY?.split(',');
    const chars = Object.values(TANKS).filter((t) => (only ? only.includes(t.id) : t.epithet) && !t.id.startsWith('shadow_guard'));
    const lines: string[] = [`== キャラ＋騎士＋魔法使い vs 魔物3体（敵 ${process.env.BALANCE_FOE ?? 'hard'}・${N}戦） ==`];
    for (const c of chars) {
      let w = 0, turns = 0, dealt = 0, mine = 0, surv = 0;
      const used: Record<string, number> = {};
      for (let s = 0; s < N; s++) {
        const sd = 5000 + s;
        const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
        const units: UnitSetup[] = [
          ...([c.id, ...PARTNERS] as TankId[]).map((id, i) => ({ tankId: id, team: 0, controller: 'ai' as const, difficulty: 'hard' as const, name: `P${i}` })),
          ...foes.map((f, i) => ({ tankId: f, team: 1, controller: 'ai' as const, difficulty: (process.env.BALANCE_FOE ?? 'hard') as 'hard', name: `E${i}` })),
        ];
        const r = play(units, sd, STAGES[sd % 4], 0);
        if (r.win) w++;
        if (r.survived) surv++;
        turns += r.turns; dealt += r.dealt; mine += r.mine;
        for (const [k, v] of Object.entries(r.used)) used[k] = (used[k] ?? 0) + v;
      }
      const u = c.weapons.map((wid) => `${wid}:${used[wid] ?? 0}`).join(' ');
      lines.push(`${(c.rarity ?? '-').padEnd(3)} ${(c.name + '(' + c.base + ')').padEnd(20)} 勝率 ${((w / N) * 100).toFixed(0).padStart(3)}%  生存 ${surv}/${N}  手番 ${(turns / N).toFixed(0).padStart(3)}  本人与ダメ ${(mine / N).toFixed(0).padStart(5)}  チーム ${(dealt / N).toFixed(0).padStart(5)}  | ${u}`);
      console.log(lines[lines.length - 1]);
    }
    const out = '\n' + lines.join('\n');
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, out);
    console.log(out);
  }, 7_200_000);
});
