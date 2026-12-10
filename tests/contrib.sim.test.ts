import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { CONTRIB_KINDS } from '../src/core/contrib';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { storyStage } from '../src/data/story';
import { storySwarmEnemies } from '../src/data/swarm';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { maxLevelFor } from '../src/meta/progression';
import { AiController } from '../src/ui/aiController';

/**
 * 貢献度シミュレーション（DECISIONS 361）。CONTRIB=1 のときだけ動く。
 *   CONTRIB=1 CONTRIB_SHARD=0/4 CONTRIB_OUT=out.tsv [CONTRIB_ONLY=a,b] [CONTRIB_GROWTH=A,B,C] npx vitest run tests/contrib.sim.test.ts
 * 1戦ごとに、測るキャラ（P0）の貢献度（HP 換算。src/core/contrib.ts）を1行で出す。まとめ（R＝100 の指数・信頼区間など）は別の集計で行う。
 * 育成の段階（装備なし）：
 *   A 入手時の星・Lv30・わざ Lv1
 *   B 星+2・その星の最大レベル・わざ Lv3
 *   C ★12・最大レベル・わざ Lv5
 * 仲間（同じ育成の段階）：役割で3通り。試行ごとに順に回す。
 * 場面：単体ボス・群れ・長期戦（敵 HP ×2）・短期戦（序盤）は各4ステージ × 6シード（章は育成の段階に合わせる）、対戦 3v3 は3組 × 4ステージ × 2シード。
 * 列: id rarity growth scenario stage combo seed win turns total dealt healed prevented denied buff granted
 */
/**
 * 仲間の組み合わせ。CONTRIB_COMBOS=frost_witch+smoke_alchemist,shadow_hunter+frost_witch で差し替えられる
 * （組み合わせで活きるキャラの補足の測定。比べる R も同じ仲間で測る）
 */
const COMBOS: [TankId, TankId][] = process.env.CONTRIB_COMBOS
  ? (process.env.CONTRIB_COMBOS.split(',').map((c) => c.split('+')) as [TankId, TankId][])
  : [
      ['guardian', 'medic'],
      ['vulcan', 'guardian'],
      ['storm', 'medic'],
    ];
/**
 * 場面ごとのステージ。育成の段階に見合う章を使う（A＝1〜2章、B＝3〜4章、C＝5〜6章。短期戦はどれも序盤）。
 * ボスは章のボス2つを2回ずつ（シードは別）。
 */
const CH: Record<string, [number, number]> = { A: [1, 2], B: [3, 4], C: [5, 6] };
function scenarios(g: string): { key: string; stages: string[]; swarm?: boolean; hpMult?: number }[] {
  const [a, b] = CH[g];
  return [
    { key: 'boss', stages: [`${a}-6`, `${b}-6`, `${a}-6`, `${b}-6`] },
    { key: 'swarm', stages: [`${a}-3`, `${a}-4`, `${b}-2`, `${b}-3`], swarm: true },
    { key: 'long', stages: [`${a}-2`, `${a}-5`, `${b}-1`, `${b}-4`], hpMult: 2 },
    { key: 'short', stages: ['1-2', '1-3', '2-1', '2-2'] },
  ];
}
const SEEDS = 6;
/** 対戦の相手（練り直し中のキャラも相手としては使う） */
const RIVALS: TankId[][] = [
  ['dragonblood', 'frost_witch', 'twilight_priest'],
  ['seraph_knight', 'moon_witch', 'storm_dragoon'],
  ['shadow_assassin', 'saint', 'gold_alchemist'],
];
const PVP_STAGES = ['canyon', 'highland', 'bridge', 'sky'];
const PVP_SEEDS = 2;

/**
 * AI の思考の強さ。'hard' は1戦30秒ほどかかり、全員分が数十時間になるので、敵味方とも 'normal' にそろえる（DECISIONS 361）。
 * 指数は同じ条件の R の平均との比なので、比べ方は変わらない。敵の与ダメージの倍率はステージの難しさのまま。
 */
const AI_LEVEL = 'normal' as const;

type Growth = 'A' | 'B' | 'C';
function grown(id: TankId, team: number, name: string, g: Growth): UnitSetup {
  const def = TANKS[id];
  const s0 = initialStars(id);
  const stars = g === 'A' ? s0 : g === 'B' ? Math.min(STAR_MAX, s0 + 2) : STAR_MAX;
  const lv = g === 'A' ? 30 : maxLevelFor(stars);
  const sl = g === 'A' ? 1 : g === 'B' ? 3 : 5;
  const skillLevels = Object.fromEntries(def.weapons.map((w) => [w, sl]));
  return { tankId: id, team, controller: 'ai', difficulty: AI_LEVEL, name, level: lv, stars, tankLimitBreak: stars - s0, skillLevels };
}

function play(units: UnitSetup[], seed: number, stageId: string) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true });
  const ai = new AiController(b);
  let guard = 0;
  let turns = 0;
  while (b.phase !== 'over' && guard++ < 400_000 && turns < 200) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        turns++;
        ai.begin(e.unitId);
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const alive = new Set(b.tanks.filter((t) => t.alive && !t.dormant).map((t) => t.team));
  const win = b.phase === 'over' && alive.has(0) && alive.size === 1;
  return { win, turns, row: b.contrib.totals().get(0) };
}

function storyUnits(sid: string, swarm: boolean, hpMult: number): { units: UnitSetup[]; stageId: string } {
  const st = storyStage(sid)!;
  const list = swarm ? storySwarmEnemies(sid, st.enemies) : st.enemies.map((e) => ({ tankId: e.id, level: e.level, stars: e.stars }));
  const units: UnitSetup[] = list.map((e, i) => {
    const def = TANKS[e.tankId];
    const m = e as { mob?: UnitSetup['mob']; wave?: number; mobScale?: number; splitFrom?: number };
    if (m.mob) return { tankId: e.tankId, team: 1, controller: 'ai', name: `M${i}`, mob: m.mob, wave: m.wave, mobScale: m.mobScale, splitFrom: m.splitFrom, ...(hpMult !== 1 ? { hpMult } : {}) };
    const stars = def.monster ? undefined : (e.stars ?? initialStars(e.tankId));
    return {
      tankId: e.tankId, team: 1, controller: 'ai', difficulty: AI_LEVEL, firepowerMult: ENEMY_DAMAGE[st.difficulty], name: `E${i}`, noExecute: true,
      ...(hpMult !== 1 ? { hpMult } : {}),
      ...(stars !== undefined ? { level: e.level ?? 1, stars, tankLimitBreak: Math.max(0, stars - initialStars(e.tankId)) } : {}),
    };
  });
  return { units, stageId: st.stageId };
}

const run = process.env.CONTRIB === '1' ? describe : describe.skip;
run('contribution index', () => {
  it('simulate', () => {
    const [si, sn] = (process.env.CONTRIB_SHARD ?? '0/1').split('/').map(Number);
    const only = process.env.CONTRIB_ONLY?.split(',');
    const growths = (process.env.CONTRIB_GROWTH ?? 'A,B,C').split(',') as Growth[];
    // CONTRIB_ONLY なら練り直し中のキャラも測れる（戻す前の測定）
    const chars = only ? only.map((id) => TANKS[id as TankId]) : HERO_LIST;
    const jobs: { c: (typeof chars)[number]; g: Growth }[] = [];
    for (const c of chars) for (const g of growths) jobs.push({ c, g });
    const out = process.env.CONTRIB_OUT;
    const lines: string[] = [];
    jobs.forEach(({ c, g }, ji) => {
      if (ji % sn !== si) return;
      const rec = (scenario: string, stage: string, combo: number, seed: number, r: ReturnType<typeof play>) => {
        const row = r.row;
        const vals = [row?.total ?? 0, ...CONTRIB_KINDS.map((k) => row?.[k] ?? 0)].map((v) => Math.round(v));
        const line = [c.id, c.rarity, g, scenario, stage, combo, seed, r.win ? 1 : 0, r.turns, ...vals].join('\t');
        lines.push(line);
        if (out) appendFileSync(out + '.partial', line + '\n');
      };
      let trial = 0;
      for (const sc of scenarios(g)) {
        sc.stages.forEach((sid, k) => {
          for (let s = 0; s < SEEDS; s++) {
            const combo = trial++ % COMBOS.length;
            const { units, stageId } = storyUnits(sid, !!sc.swarm, sc.hpMult ?? 1);
            const team = [grown(c.id, 0, 'P0', g), ...COMBOS[combo].map((p, i) => grown(p, 0, `P${i + 1}`, g))];
            rec(sc.key, sid, combo, s, play([...team, ...units], 7000 + k * 31 + s * 7, stageId));
          }
        });
      }
      RIVALS.forEach((rv, ri) => {
        PVP_STAGES.forEach((stg, k) => {
          for (let s = 0; s < PVP_SEEDS; s++) {
            const combo = trial++ % COMBOS.length;
            const team = [grown(c.id, 0, 'P0', g), ...COMBOS[combo].map((p, i) => grown(p, 0, `P${i + 1}`, g))];
            rec('pvp', `${ri}:${stg}`, combo, s, play([...team, ...rv.map((id, i) => grown(id, 1, `R${i}`, g))], 9000 + ri * 10 + k * 3 + s, stg));
          }
        });
      });
    });
    if (out) writeFileSync(out, lines.join('\n') + '\n');
  }, 36_000_000);
});
