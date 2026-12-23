import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AiController } from '../src/ui/aiController';
import { isSwordUnit } from '../src/ai/swordAi';
import { Battle } from '../src/core/battle';
import type { MobLinkLevel, UnitSetup } from '../src/core/types';
import { STORY_MOB_LINK } from '../src/data/links';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { STORY } from '../src/data/story';
import { STORY_ENEMY_DAMAGE, storyBattle } from '../src/data/storyDesign';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { initialStars } from '../src/meta/collection';

/**
 * オートの味方の歩き方（DECISIONS 673）。AUTO_WALK=1 のときのみ実行。
 *   AUTO_WALK=1 AUTO_N=3 AUTO_CH=1,2,3 AUTO_OUT=out.txt npx vitest run tests/auto_walk.sim.test.ts
 * 画面のオートと同じく味方3人を AI（normal）で動かし、ストーリーの各ステージで次を数える：
 *  - 勝率
 *  - 壁押し：味方の手番で、歩く入力が入っている・地面にいるのに、ほとんど進まなかった時間（秒、手番あたり）
 *  - 歩き：味方の手番で歩く入力が入っていた時間（秒、手番あたり）
 */
const MAX_TURNS = 120;
const TEAMS: TankId[][] = [
  ['guardian', 'storm', 'medic'],
  ['crimson_sword', 'elf_archer', 'medic'],
  ['vulcan', 'storm', 'guardian'],
];

function play(units: UnitSetup[], seed: number, stageId: string, field: ReturnType<typeof storyBattle>) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true, playerFirst: true, field: field!.field, wind: field!.wind });
  const ai = new AiController(b);
  let guard = 0;
  let turns = 0;
  let push = 0;
  let walk = 0;
  let swordPush = 0;
  while (b.phase !== 'over' && turns < MAX_TURNS && guard++ < 400_000) {
    for (const e of b.drainEvents()) if (e.type === 'turnStart') {
      if (b.tanks[e.unitId].team === 0) turns++;
      ai.begin(e.unitId);
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    const a = b.active;
    const ally = b.phase === 'aiming' && a && a.alive && a.team === 0;
    const x0 = a?.x ?? 0;
    const input = b.moveInput;
    const grounded = !!a?.grounded;
    b.step();
    if (ally && input !== 0) {
      walk += FIXED_DT;
      if (grounded && a!.grounded && Math.abs(a!.x - x0) < 0.02 && b.moveLeft(a!) > 0.5) {
        push += FIXED_DT;
        if (isSwordUnit(b, a!)) swordPush += FIXED_DT;
      }
    }
  }
  return { win: b.result === 'victory', turns, push, walk, swordPush };
}

const run = process.env.AUTO_WALK === '1' ? describe : describe.skip;
run('auto walk', () => {
  it('simulate', () => {
    const N = Number(process.env.AUTO_N ?? 3);
    const only = process.env.AUTO_CH?.split(',').map(Number);
    let games = 0;
    let wins = 0;
    let turns = 0;
    let push = 0;
    let walk = 0;
    let swordPush = 0;
    const lines: string[] = [];
    for (const ch of STORY.filter((c) => !only || only.includes(c.id))) {
      const heroLvs = ch.stages.flatMap((s) => s.enemies.map((e) => (TANKS[e.id].monster ? 0 : (e.level ?? 0))));
      for (const st of ch.stages) {
        const lv = ch.id === 1 ? st.no : Math.max(10 * (ch.id - 1), ...heroLvs);
        const bossStage = st.boss && TANKS[st.enemies[0].id]?.boss;
        const stageId = bossStage ? 'lair' : st.stageId;
        const sb = storyBattle(st.id, stageId, st.enemies);
        if (!sb) continue;
        const foes: UnitSetup[] = sb.foes.map((e, i) => ({ ...e, team: 1, controller: 'ai', difficulty: st.difficulty, firepowerMult: ENEMY_DAMAGE[st.difficulty] * STORY_ENEMY_DAMAGE, noExecute: true, ...(TANKS[e.tankId].monster && !TANKS[e.tankId].boss ? { mobLink: STORY_MOB_LINK.level as MobLinkLevel } : {}), name: `E${i}`, ...(e.stars ? { tankLimitBreak: Math.max(0, e.stars - initialStars(e.tankId)) } : {}) }));
        let sw = 0;
        let sp = 0;
        let sTurns = 0;
        for (let s = 0; s < N; s++) {
          const ids = TEAMS[s % TEAMS.length];
          const mine: UnitSetup[] = ids.map((id, i) => ({ tankId: id, team: 0, controller: 'ai', difficulty: 'normal', name: `P${i}`, level: lv, stars: initialStars(id) }));
          const r = play([...mine, ...foes], 9100 + s * 17, stageId, sb);
          games++;
          if (r.win) { wins++; sw++; }
          turns += r.turns;
          sTurns += r.turns;
          push += r.push;
          sp += r.push;
          walk += r.walk;
          swordPush += r.swordPush;
        }
        const line = `${st.id} ${stageId} 勝ち${sw}/${N} 壁押し${(sp / Math.max(1, sTurns)).toFixed(2)}秒/手番`;
        lines.push(line);
        if (process.env.AUTO_OUT) appendFileSync(process.env.AUTO_OUT, line + '\n');
      }
    }
    const sum = `合計 ${games}戦 勝率${Math.round((wins / games) * 100)}% 壁押し${(push / turns).toFixed(3)}秒/手番（うち近接${(swordPush / turns).toFixed(3)}） 歩き${(walk / turns).toFixed(3)}秒/手番 手番${turns}`;
    lines.push(sum);
    if (process.env.AUTO_OUT) appendFileSync(process.env.AUTO_OUT, sum + '\n');
    console.log(lines.join('\n'));
    expect(games).toBeGreaterThan(0);
  }, 7_200_000);
});
