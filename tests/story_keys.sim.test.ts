import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { AiController } from '../src/ui/aiController';
import { Battle } from '../src/core/battle';
import type { MobLinkLevel, UnitSetup } from '../src/core/types';
import { STORY_MOB_LINK } from '../src/data/links';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { STORY } from '../src/data/story';
import { STORY_ENEMY_DAMAGE, STORY_HEROES, STORY_KEYS, storyBattle } from '../src/data/storyDesign';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { initialStars } from '../src/meta/collection';

/**
 * ストーリーの攻略のかぎ（DECISIONS 426）の検証。STORY_SIM=1 のときのみ実行。
 *   STORY_LINK=1 でストーリーの雑魚の魔物の連鎖を弱めない（DECISIONS 434 の前と比べる）。STORY_MOBLINK=none|easy|normal で弱め方を選ぶ（DECISIONS 436）
 *   STORY_SIM=1 STORY_N=4 STORY_CH=1,2 STORY_OUT=out.txt npx vitest run tests/story_keys.sim.test.ts
 * ★3 の目標は Battle.turn（敵も含めた全員の手番の数）で比べる。「全体」がそれ。
 * 各ステージを、かぎを持つ仲間の入った3人と、かぎを持たない3人で戦わせ、勝率・手数・残りHPを比べる（どちらもストーリーで仲間になる英雄から）。
 * 味方も AI が動かす。AI はかぎの使い方を知らないので、差は人が遊ぶときより小さく出る。
 */
const MAX_TURNS = 120;
const order = STORY.flatMap((c) => c.stages.map((s) => s.id));
/** かぎを持たない側の数合わせ（かぎの表にいない英雄） */
const FILLER: TankId = 'apprentice_mage';

function play(units: UnitSetup[], seed: number, stageId: string, field: ReturnType<typeof storyBattle>) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true, playerFirst: true, field: field!.field, wind: field!.wind });
  const ai = new AiController(b);
  let guard = 0;
  let turns = 0;
  while (b.phase !== 'over' && turns < MAX_TURNS && guard++ < 400_000) {
    for (const e of b.drainEvents()) if (e.type === 'turnStart') {
      if (b.tanks[e.unitId].team === 0) turns++;
      ai.begin(e.unitId);
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const mine = b.tanks.filter((t) => t.team === 0);
  return { win: b.result === 'victory', turns, all: b.turn, hp: mine.reduce((s, t) => s + (t.alive ? t.hp : 0), 0) / mine.reduce((s, t) => s + t.maxHp, 0) };
}

const run = process.env.STORY_SIM === '1' ? describe : describe.skip;
run('story keys', () => {
  it('simulate', () => {
    const N = Number(process.env.STORY_N ?? 4);
    const only = process.env.STORY_CH?.split(',').map(Number);
    const lines: string[] = [];
    for (const ch of STORY.filter((c) => !only || only.includes(c.id))) {
      const heroLvs = ch.stages.flatMap((s) => s.enemies.map((e) => (TANKS[e.id].monster ? 0 : (e.level ?? 0))));
      for (const st of ch.stages) {
        if (process.env.STORY_IDS && !process.env.STORY_IDS.split(',').includes(st.id)) continue;
        const d = st.design!;
        const lv = ch.id === 1 ? st.no : Math.max(10 * (ch.id - 1), ...heroLvs);
        const have = STORY_HEROES.filter((h) => !h.after || order.indexOf(h.after) < order.indexOf(st.id)).map((h) => h.id);
        const keyHeroes = new Set(d.keys.flatMap((k) => STORY_KEYS[k].heroes));
        const withKey = have.filter((id) => keyHeroes.has(id));
        const noKey = have.filter((id) => !keyHeroes.has(id));
        // かぎの英雄＋聖職者（回復）＋残り
        const teamA = [...new Set([...withKey.slice(0, 1), 'medic' as TankId, ...have])].slice(0, 3);
        const teamB = [...noKey, FILLER, FILLER].slice(0, 3);
        const bossStage = st.boss && TANKS[st.enemies[0].id]?.boss;
        const stageId = bossStage ? 'lair' : st.stageId;
        const sb = storyBattle(st.id, stageId, st.enemies)!;
        const foes: UnitSetup[] = sb.foes.map((e, i) => ({ ...e, team: 1, controller: 'ai', difficulty: st.difficulty, firepowerMult: ENEMY_DAMAGE[st.difficulty] * Number(process.env.STORY_DMG ?? STORY_ENEMY_DAMAGE), noExecute: true, ...(process.env.STORY_LINK !== '1' && TANKS[e.tankId].monster && !TANKS[e.tankId].boss ? { mobLink: (process.env.STORY_MOBLINK ?? STORY_MOB_LINK.level) as MobLinkLevel } : {}), name: `E${i}`, ...(e.stars ? { tankLimitBreak: Math.max(0, e.stars - initialStars(e.tankId)) } : {}) }));
        const mk = (ids: TankId[]): UnitSetup[] => ids.map((id, i) => ({ tankId: id, team: 0, controller: 'ai', difficulty: 'normal', name: `P${i}`, level: lv, stars: initialStars(id) }));
        const res = (ids: TankId[]) => {
          const rs = Array.from({ length: N }, (_, s) => play([...mk(ids), ...foes], 8100 + s * 13, stageId, sb));
          const w = rs.filter((r) => r.win);
          return `${String(Math.round((w.length / N) * 100)).padStart(3)}% ${(w.length ? w.reduce((a, r) => a + r.turns, 0) / w.length : 0).toFixed(1).padStart(5)}手 全体${(w.length ? w.reduce((a, r) => a + r.all, 0) / w.length : 0).toFixed(0).padStart(3)} HP${String(Math.round(w.length ? (w.reduce((a, r) => a + r.hp, 0) / w.length) * 100 : 0)).padStart(3)}%`;
        };
        const line = `${st.id} Lv${lv} 目標${st.turnGoal} [${d.keys.join(',') || '-'}${d.must ? '!' : ''}] かぎあり(${teamA.join(',')}) ${res(teamA)} | なし(${teamB.join(',')}) ${d.keys.length ? res(teamB) : '-'}`;
        lines.push(line);
        if (process.env.STORY_OUT) appendFileSync(process.env.STORY_OUT + '.part', line + '\n');
      }
    }
    if (process.env.STORY_OUT) writeFileSync(process.env.STORY_OUT, lines.join('\n'));
  }, 7_200_000);
});
