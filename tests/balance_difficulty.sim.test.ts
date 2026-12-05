import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { AiController } from '../src/ui/aiController';
import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import type { Difficulty } from '../src/core/types';
import { BOSS_STAGE, battleStageScale } from '../src/data/stages';
import { STORY } from '../src/data/story';
import { BOSSES, ENEMY_ATTACKERS, ENEMY_SUPPORTS, TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { STARTER_TEAM, initialStars } from '../src/meta/collection';
import { RealtimeAi } from '../src/ui/realtimeAi';

/**
 * 難しさの検証（DECISIONS 227）。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_N=12 BALANCE_OUT=out.txt npx vitest run tests/balance_difficulty.sim.test.ts
 * 1) 自由戦闘：はじめの3人（弓使い・魔法使い・聖職者、Lv1）vs 魔物3体を、敵の難しさ（易しい・普通・難しい）ごとに。
 *    リアルタイムとターン制。プレイヤー側も AI（普通）が動かす（人の腕の代わり）。
 * 2) ストーリー：各ステージを、はじめの3人（その章で想定するレベル）で。
 * 3) ボス戦：はじめの3人（Lv20）vs 大型ボス＋手下2体。
 * BALANCE_MODES=atb でセミリアルタイム（DECISIONS 256）。
 * 勝率・決着までの時間・勝ったときに残った味方の HP の割合を出す。BALANCE_PART=free,story,boss・BALANCE_STORY_CH=1,2・BALANCE_MODES=rt,turn で絞れる。
 */
const LIMIT_SEC = 240;
const MAX_TURNS = 120;

interface Res {
  win: boolean;
  time: number;
  hpLeft: number;
}

function playOne(units: UnitSetup[], seed: number, stageId: string, realtime: boolean, atb = false): Res {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, realtime, atb, stageScale: battleStageScale(units.length, realtime) });
  if (realtime) {
    const ai = new RealtimeAi(b);
    let steps = 0;
    const max = Math.round(LIMIT_SEC / FIXED_DT);
    while (b.phase !== 'over' && steps++ < max) {
      ai.update(FIXED_DT, -1);
      b.step();
      b.drainEvents();
    }
    return { win: b.result === 'victory', time: steps * FIXED_DT, hpLeft: hpLeft(b) };
  }
  const ai = new AiController(b);
  let guard = 0;
  let turns = 0;
  while (b.phase !== 'over' && turns < MAX_TURNS && guard++ < 400_000) {
    for (const e of b.drainEvents()) {
      if (e.type === 'turnStart') {
        turns++;
        ai.begin(e.unitId);
      }
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  return { win: b.result === 'victory', time: turns, hpLeft: hpLeft(b) };
}

function hpLeft(b: Battle): number {
  const mine = b.tanks.filter((t) => t.team === 0);
  return mine.reduce((s, t) => s + (t.alive ? t.hp : 0), 0) / mine.reduce((s, t) => s + t.maxHp, 0);
}

function team(level: number): UnitSetup[] {
  return STARTER_TEAM.map((id, i) => ({ tankId: id, team: 0, controller: 'ai' as const, difficulty: 'normal' as const, name: `P${i}`, level, stars: initialStars(id) }));
}

function foe(id: TankId, i: number, d: Difficulty, extra: Partial<UnitSetup> = {}): UnitSetup {
  return { tankId: id, team: 1, controller: 'ai', difficulty: d, firepowerMult: ENEMY_DAMAGE[d], name: `E${i}`, ...extra };
}

function summary(label: string, rs: Res[], realtime: boolean): string {
  const n = rs.length;
  const w = rs.filter((r) => r.win);
  const t = rs.reduce((s, r) => s + r.time, 0) / n;
  const hp = w.length ? w.reduce((s, r) => s + r.hpLeft, 0) / w.length : 0;
  return `${label.padEnd(28)} 勝率 ${((w.length / n) * 100).toFixed(0).padStart(3)}% (${w.length}/${n})  決着 ${t.toFixed(0).padStart(4)}${realtime ? '秒' : '手'}  勝った時の残りHP ${(hp * 100).toFixed(0).padStart(3)}%`;
}

const STAGES_FREE = ['meadow', 'riverside', 'hills', 'canyon', 'sky', 'highland', 'fortress', 'bridge', 'terraces'];

const run = process.env.BALANCE === '1' ? describe : describe.skip;
run('difficulty balance', () => {
  it('simulate', () => {
    const N = Number(process.env.BALANCE_N ?? 12);
    const parts = (process.env.BALANCE_PART ?? 'free,story,boss').split(',');
    const modes = (process.env.BALANCE_MODES ?? 'rt,turn').split(',');
    const lines: string[] = [];
    const log = (s: string) => {
      lines.push(s);
      console.log(s);
    };
    for (const mode of modes) {
      const realtime = mode === 'rt';
      // BALANCE_MODES=atb：セミリアルタイム（ターン制の AI で、手番を行動ゲージで回す）
      const atb = mode === 'atb';
      const play = (u: UnitSetup[], sd: number, st: string, rt: boolean) => playOne(u, sd, st, rt, atb);
      log(`\n==== ${realtime ? 'リアルタイム' : atb ? 'セミリアルタイム' : 'ターン制'} ====`);
      if (parts.includes('free')) {
        log('-- 自由戦闘：はじめの3人 Lv1 vs 魔物3体 --');
        for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) {
          const rs: Res[] = [];
          for (let s = 0; s < N; s++) {
            const sd = 9100 + s;
            const foes: TankId[] = [ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_ATTACKERS[(sd * 7 + 3) % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
            rs.push(play([...team(1), ...foes.map((f, i) => foe(f, i, d))], sd, STAGES_FREE[s % STAGES_FREE.length], realtime));
          }
          log(summary(`敵の難しさ ${d}`, rs, realtime));
        }
      }
      if (parts.includes('story')) {
        log('-- ストーリー：はじめの3人（想定レベル） --');
        const chOnly = process.env.BALANCE_STORY_CH?.split(',').map(Number);
        STORY.filter((ch) => !chOnly || chOnly.includes(ch.id)).forEach((ch) => {
          for (const st of ch.stages) {
            const heroLv = st.enemies.map((e) => e.level ?? 0).filter((l) => l > 0);
            // 想定レベル：1章は 1〜5、それより後は敵の英雄のいちばん高いレベル（いなければ前のステージ）
            const lv = ch.id === 1 ? st.no : heroLv.length ? Math.max(...heroLv) : 10 * (ch.id - 1);
            const rs: Res[] = [];
            for (let s = 0; s < Math.max(2, Math.round(N / 3)); s++) {
              const units = [
                ...team(lv),
                ...st.enemies.map((e, i) => {
                  const def = TANKS[e.id];
                  const hs = def.monster ? undefined : (e.stars ?? initialStars(e.id));
                  return foe(e.id, i, st.difficulty, hs !== undefined ? { level: e.level ?? 1, stars: hs, tankLimitBreak: Math.max(0, hs - initialStars(e.id)) } : {});
                }),
              ];
              rs.push(play(units, 5300 + s, st.stageId, realtime));
            }
            log(summary(`${st.id} ${st.name}（Lv${lv}・${st.difficulty}）`, rs, realtime));
          }
        });
      }
      if (parts.includes('boss')) {
        log('-- ボス戦：はじめの3人 Lv20 vs ボス＋手下2体（普通） --');
        for (const boss of BOSSES) {
          const rs: Res[] = [];
          for (let s = 0; s < Math.max(2, Math.round(N / 3)); s++) {
            const sd = 6100 + s;
            const foes: TankId[] = [boss.id, ENEMY_ATTACKERS[sd % ENEMY_ATTACKERS.length].id, ENEMY_SUPPORTS[sd % ENEMY_SUPPORTS.length].id];
            rs.push(play([...team(20), ...foes.map((f, i) => foe(f, i, 'normal'))], sd, BOSS_STAGE.id, realtime));
          }
          log(summary(`${boss.name}`, rs, realtime));
        }
      }
    }
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, lines.join('\n'));
  }, 7_200_000);
});
