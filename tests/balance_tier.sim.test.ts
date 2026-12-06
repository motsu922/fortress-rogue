import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { storyStage } from '../src/data/story';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { PROGRESSION, maxLevelFor } from '../src/meta/progression';
import { AiController } from '../src/ui/aiController';

/**
 * 育て切った前提のキャラ評価（tier 表の元）。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_SHARD=0/4 BALANCE_OUT=out.txt npx vitest run tests/balance_tier.sim.test.ts
 * 各キャラを 赤★6（★12）・最大レベル・わざ全部 Lv5（装備なし）にし、同じく育て切った騎士・魔法使いと組む。セミリアルタイム。
 *   ・終盤のストーリー（5章・6章の 12 ステージ。敵は決められた Lv・星）
 *   ・育て切ったライバル3人（2組）との対戦 各2戦
 * 勝率・本人の与ダメ・勝ったときの残りHP を出す。
 */
const PARTNERS: TankId[] = ['guardian', 'vulcan'];
const STORY_IDS = ['5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '6-1', '6-2', '6-3', '6-4', '6-5', '6-6'];
const RIVALS: TankId[][] = [
  ['dragonblood', 'frost_witch', 'twilight_priest'],
  ['seraph_knight', 'moon_witch', 'storm_dragoon'],
];
const PVP_STAGES = ['canyon', 'highland', 'bridge', 'sky'];
/** 敵専用（手に入らない） */
const NOT_PLAYABLE = new Set(['shadow_guard', 'abyss_summoner']);

function maxed(id: TankId, team: number, name: string, extra: Partial<UnitSetup> = {}): UnitSetup {
  const def = TANKS[id];
  const skillLevels = Object.fromEntries(def.weapons.map((w) => [w, PROGRESSION.skillMax]));
  return { tankId: id, team, controller: 'ai', difficulty: 'hard', name, level: maxLevelFor(STAR_MAX), stars: STAR_MAX, tankLimitBreak: STAR_MAX - initialStars(id), skillLevels, ...extra };
}

function play(units: UnitSetup[], seed: number, stageId: string) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true });
  const ai = new AiController(b);
  let mine = 0;
  let turns = 0;
  let guard = 0;
  while (b.phase !== 'over' && guard++ < 400_000 && turns < 200) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        turns++;
        ai.begin(e.unitId);
      }
      if (e.type === 'damage' && e.sourceId === 0) {
        const dst = b.tanks[e.unitId];
        if (dst && dst.team !== 0) mine += e.amount;
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const alive = new Set(b.tanks.filter((t) => t.alive).map((t) => t.team));
  const win = b.phase === 'over' && alive.size === 1 && alive.has(0);
  const team = b.tanks.filter((t) => t.team === 0);
  const hp = team.reduce((a, t) => a + Math.max(0, t.alive ? t.hp : 0), 0) / team.reduce((a, t) => a + t.maxHp, 0);
  return { win, mine, hp };
}

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('tier (fully raised)', () => {
  it('simulate', () => {
    const [si, sn] = (process.env.BALANCE_SHARD ?? '0/1').split('/').map(Number);
    const only = process.env.BALANCE_ONLY?.split(',');
    const chars = Object.values(TANKS)
      .filter((t) => !t.monster && !t.retired && !t.boss && !NOT_PLAYABLE.has(t.id) && (!only || only.includes(t.id)))
      .filter((_, i) => i % sn === si);
    const lines: string[] = [];
    for (const c of chars) {
      let sw = 0, sn2 = 0, pw = 0, pn = 0, dmg = 0, hpw = 0, wins = 0;
      // 終盤のストーリー
      STORY_IDS.forEach((sid, k) => {
        const st = storyStage(sid)!;
        const units: UnitSetup[] = [maxed(c.id, 0, 'P0'), ...PARTNERS.map((p, i) => maxed(p, 0, `P${i + 1}`))];
        st.enemies.forEach((e, i) => {
          const def = TANKS[e.id];
          const stars = def.monster ? undefined : (e.stars ?? initialStars(e.id));
          units.push({ tankId: e.id, team: 1, controller: 'ai', difficulty: st.difficulty, firepowerMult: ENEMY_DAMAGE[st.difficulty], name: `E${i}`, ...(stars !== undefined ? { level: e.level ?? 1, stars, tankLimitBreak: Math.max(0, stars - initialStars(e.id)) } : {}) });
        });
        const r = play(units, 7000 + k, st.stageId);
        sn2++; dmg += r.mine;
        if (r.win) { sw++; wins++; hpw += r.hp; }
      });
      // 育て切ったライバルとの対戦
      RIVALS.forEach((rv, ri) => {
        for (let k = 0; k < 2; k++) {
          const units: UnitSetup[] = [maxed(c.id, 0, 'P0'), ...PARTNERS.map((p, i) => maxed(p, 0, `P${i + 1}`)), ...rv.map((id, i) => maxed(id, 1, `R${i}`))];
          const r = play(units, 9000 + ri * 10 + k, PVP_STAGES[(ri * 2 + k) % PVP_STAGES.length]);
          pn++; dmg += r.mine;
          if (r.win) { pw++; wins++; hpw += r.hp; }
        }
      });
      const n = sn2 + pn;
      const line = [c.id, c.rarity, c.name, c.base ?? c.id, sw, sn2, pw, pn, Math.round(dmg / n), wins ? (hpw / wins).toFixed(3) : '0'].join('\t');
      lines.push(line);
      console.log(line);
    }
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, lines.join('\n') + '\n');
  }, 14_400_000);
});
