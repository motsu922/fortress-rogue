import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { GEAR_MAIN, GEAR_MAX_LV } from '../src/data/gear';
import { GEAR_SLOTS, PILOT_LIST, gearKindsOf } from '../src/data/pilots';
import type { PilotId } from '../src/data/pilots';
import { TANKS } from '../src/data/tanks';
import type { Rarity, TankId } from '../src/data/tanks';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { gearSetMods, rollGear } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';
import { PROGRESSION, maxLevelFor } from '../src/meta/progression';
import { AiController } from '../src/ui/aiController';


/**
 * 装備込みの検証（DECISIONS 313）。BALANCE=1 のときのみ実行。セミリアルタイム（ATB）。
 *   BALANCE=1 BALANCE_N=4 BALANCE_OUT=out.txt npx vitest run tests/balance_gear.sim.test.ts
 * 育て切った同じ3人どうしの鏡合わせの対戦で、片方（交互）だけに装備を付ける。装備側の勝率が 50% からどれだけ動くかを見る。
 *   ・段階：R（Lv1 +0）／SR（Lv3 +5）／SSR（Lv5 +10）を3部位とも。くじで作る
 *   ・主効果20種：その1つ（Lv5 +10・幅の真ん中・オプション無し）を3人全員に
 * BALANCE_PART=tier|main で片方だけ。BALANCE_SHARD=0/4 で分けて並列に回せる。
 * BALANCE_ONLY=none,SSR,w_sword のように、段階（none/R/SR/SSR）や装備の id で絞れる。
 */
const TEAMS: TankId[][] = [
  ['guardian', 'vulcan', 'elf_archer'],
  ['dragonblood', 'frost_witch', 'twilight_priest'],
  ['seraph_knight', 'moon_witch', 'storm_dragoon'],
  ['shadow_assassin', 'saint', 'gold_alchemist'],
];
const STAGES = ['canyon', 'highland', 'bridge', 'sky'];

function maxed(id: TankId, team: number, name: string, gear?: GearItem[]): UnitSetup {
  const def = TANKS[id];
  const skillLevels = Object.fromEntries(def.weapons.map((w) => [w, PROGRESSION.skillMax]));
  return {
    tankId: id, team, controller: 'ai', difficulty: 'hard', name, level: maxLevelFor(STAR_MAX), stars: STAR_MAX,
    tankLimitBreak: STAR_MAX - initialStars(id), skillLevels, gearMods: gear?.length ? gearSetMods(gear) : undefined,
  };
}

/** 勝ったチーム（0/1、引き分けは -1）と、終わったときの各チームの残りHPの割合（3人の平均） */
function play(units: UnitSetup[], seed: number, stageId: string): { win: number; hp: [number, number] } {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true });
  const ai = new AiController(b);
  let turns = 0;
  let guard = 0;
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
  const alive = new Set(b.tanks.filter((t) => t.alive).map((t) => t.team));
  const hp = [0, 1].map((tm) => b.tanks.filter((t) => t.team === tm).reduce((a, t) => a + (t.alive ? Math.max(0, t.hp) / t.maxHp : 0), 0) / 3) as [number, number];
  return { win: b.phase === 'over' && alive.size === 1 ? [...alive][0] : -1, hp };
}

/**
 * gearOf(unitIndex, game) が返す装備を、各試合で片方のチームに付けたときの装備側の勝率と、
 * 残りHPの差（装備側 − 相手。−100〜+100。勝ち負けより細かく差が出る）
 */
function measure(N: number, gearOf: (i: number, game: number) => GearItem[]): { rate: number; margin: number } {
  let pts = 0;
  let margin = 0;
  let games = 0;
  for (const [ti, trio] of TEAMS.entries()) {
    for (let s = 0; s < N; s++) {
      const game = ti * 100 + s;
      const geared = s % 2; // 装備を付ける側を交互に（位置の有利を打ち消す）
      const units: UnitSetup[] = [];
      for (const team of [0, 1]) {
        trio.forEach((id, i) => units.push(maxed(id, team, `T${team}${i}`, team === geared ? gearOf(i, game) : undefined)));
      }
      const r = play(units, 9100 + game, STAGES[(ti + s) % STAGES.length]);
      pts += r.win === geared ? 1 : r.win === -1 ? 0.5 : 0;
      margin += r.hp[geared] - r.hp[1 - geared];
      games++;
    }
  }
  return { rate: pts / games, margin: margin / games };
}

function tierSet(rarity: Rarity, lv: number, plus: number) {
  return (i: number, game: number): GearItem[] => {
    const rng = new Rng((0x5eed + game * 977 + i * 131) >>> 0);
    return GEAR_SLOTS.map((slot, k) => {
      const kinds = gearKindsOf(slot);
      const g = rollGear(kinds[rng.int(0, kinds.length - 1)].id, rng, `s${k}`, rarity, lv);
      return { ...g, plus };
    });
  };
}

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('gear balance', () => {
  it('simulate', () => {
    const N = Number(process.env.BALANCE_N ?? 4);
    const part = process.env.BALANCE_PART;
    const lines: string[] = [`== 装備側の勝率（育て切った同じ3人の鏡合わせ・${TEAMS.length}組×${N}戦・ATB） ==`];
    const log = (s: string) => {
      lines.push(s);
      console.log(s);
    };
    const only = process.env.BALANCE_ONLY?.split(',');
    const [shard, shards] = (process.env.BALANCE_SHARD ?? '0/1').split('/').map(Number);
    const jobs: [string, string, (i: number, game: number) => GearItem[]][] = [];
    if (part !== 'main') {
      jobs.push(['none', '装備なし同士      ', () => []]);
      jobs.push(['R', 'R   Lv1 +0  3部位 ', tierSet('R', 1, 0)]);
      jobs.push(['SR', 'SR  Lv3 +5  3部位 ', tierSet('SR', 3, 5)]);
      jobs.push(['SSR', 'SSR Lv5 +10 3部位 ', tierSet('SSR', GEAR_MAX_LV, 10)]);
    }
    if (part !== 'tier') {
      for (const p of PILOT_LIST) {
        const item: GearItem = { uid: 'm', id: p.id as PilotId, lv: GEAR_MAX_LV, q: 0.5, opts: [], plus: 10 };
        jobs.push([p.id, `主効果 ${p.id.padEnd(10)} ${GEAR_MAIN[p.id as PilotId].key.padEnd(10)}`, () => [item]]);
      }
    }
    jobs.filter(([key]) => !only || only.includes(key)).forEach(([, label, fn], j) => {
      if (j % shards !== shard) return;
      const r = measure(N, fn);
      log(`${label} 勝率 ${(r.rate * 100).toFixed(0).padStart(3)}%  残りHP差 ${(r.margin * 100).toFixed(0).padStart(4)}`);
    });
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, '\n' + lines.join('\n'));
  }, 7_200_000);
});
