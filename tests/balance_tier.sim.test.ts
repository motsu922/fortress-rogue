import { appendFileSync, writeFileSync } from 'node:fs';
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
import { tierScore } from './tierScore';

/**
 * 育て切った前提のキャラ評価（tier 表の元）。BALANCE=1 のときのみ実行。
 *   BALANCE=1 BALANCE_SHARD=0/4 BALANCE_OUT=out.txt npx vitest run tests/balance_tier.sim.test.ts
 * 各キャラを 赤★6（★12）・最大レベル・わざ全部 Lv5（装備なし）にし、同じく育て切った騎士・魔法使いと組む。セミリアルタイム。
 *   ・終盤のストーリー（5章・6章の 12 ステージ。敵は決められた Lv・星）
 *   ・育て切ったライバル3人（2組）との対戦 各2戦
 * 勝率・本人の与ダメ・勝ったときの残りHP に加えて、チーム全体の与ダメ・被ダメ・回復、
 * 本人がかけた状態異常の数、本人の連鎖を味方が使った数、勝つまでの手数を出す（デバフ・連鎖・強化の効き目を含めて比べるため）。
 * 列: id rarity name base 物語勝 物語数 対戦勝 対戦数 本人与ダメ 勝時残HP チーム与ダメ 被ダメ 回復 状態異常 連鎖 勝ちまでの手数 総合
 * 総合（tierScore。DECISIONS 291）が tier の点：勝率・勝ったときの残りHP・決着の速さ。チーム与ダメは早く勝つほど低く出るので参考
 */
const PARTNERS: TankId[] = ['guardian', 'vulcan'];
const STORY_IDS = ['5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '6-1', '6-2', '6-3', '6-4', '6-5', '6-6'];
const RIVALS: TankId[][] = [
  ['dragonblood', 'frost_witch', 'twilight_priest'],
  ['seraph_knight', 'moon_witch', 'storm_dragoon'],
  ['shadow_assassin', 'saint', 'gold_alchemist'],
];
/** 1組あたりの対戦数 */
const PVP_GAMES = 3;
const PVP_STAGES = ['canyon', 'highland', 'bridge', 'sky'];
/** 敵専用（手に入らない） */
const NOT_PLAYABLE = new Set(['shadow_guard', 'abyss_summoner', 'drax']);

function maxed(id: TankId, team: number, name: string, extra: Partial<UnitSetup> = {}): UnitSetup {
  const def = TANKS[id];
  const skillLevels = Object.fromEntries(def.weapons.map((w) => [w, PROGRESSION.skillMax]));
  return { tankId: id, team, controller: 'ai', difficulty: 'hard', name, level: maxLevelFor(STAR_MAX), stars: STAR_MAX, tankLimitBreak: STAR_MAX - initialStars(id), skillLevels, ...extra };
}

function play(units: UnitSetup[], seed: number, stageId: string) {
  const b = new Battle({ seed, stageId, mode: 'vsAi', units, atb: true });
  const ai = new AiController(b);
  let mine = 0;
  /** チーム全体の与ダメ・被ダメ・回復（デバフ・連鎖・強化の効き目はここに出る） */
  let team = 0;
  let taken = 0;
  let healed = 0;
  /** 本人がかけた敵への状態異常・味方への連鎖（本人の効果を味方の弾が得た回数） */
  let debuffs = 0;
  let links = 0;
  let turns = 0;
  let guard = 0;
  /** わざごとの成績（本人の手番に出た与ダメ・状態異常・回復を、その手番に使ったわざに付ける。使い魔の弾は「使い魔」） */
  const skills: Record<string, { uses: number; dmg: number; status: number; heal: number }> = {};
  const bucket = (k: string) => (skills[k] ??= { uses: 0, dmg: 0, status: 0, heal: 0 });
  let cur = -1;
  let turretShot = false;
  let buf = { dmg: 0, status: 0, heal: 0 };
  while (b.phase !== 'over' && guard++ < 400_000 && turns < 200) {
    for (const e of b.drainEvents()) {
      // 使い魔の弾：'shot' のあと、次の行動（手番の始め・終わり・撃つ・跳ぶ・斬る・場）までの与ダメは使い魔のもの
      if (e.type === 'turret') turretShot = e.state === 'shot' && e.ownerId === 0;
      else if (['turnStart', 'turnEnd', 'fire', 'projectileSpawn', 'leap', 'slash', 'field', 'zone', 'keg'].includes(e.type)) turretShot = false;
      if (e.type === 'turnEnd' && e.unitId === 0) {
        const k = e.fired ? b.tanks[0].weaponId : '(待機・移動)';
        const sk = bucket(k);
        if (e.fired) sk.uses++;
        sk.dmg += buf.dmg; sk.status += buf.status; sk.heal += buf.heal;
        buf = { dmg: 0, status: 0, heal: 0 };
      }
      if (e.type === 'turnStart') {
        cur = e.unitId;
        turns++;
        ai.begin(e.unitId);
      }
      if (e.type === 'damage') {
        const dst = b.tanks[e.unitId];
        const src = b.tanks[e.sourceId];
        if (dst && dst.team !== 0 && src?.team === 0) {
          team += e.amount;
          if (e.sourceId === 0) {
            mine += e.amount;
            if (turretShot) bucket('(使い魔)').dmg += e.amount;
            else if (cur === 0) buf.dmg += e.amount;
            else bucket('(手番外：継続・反撃など)').dmg += e.amount;
          }
        }
        if (dst && dst.team === 0) taken += e.amount;
      }
      if (e.type === 'heal' && b.tanks[e.unitId]?.team === 0) {
        healed += e.amount;
        if (e.sourceId === 0) (cur === 0 ? buf : bucket('(手番外：継続・反撃など)')).heal += e.amount;
      }
      if (e.type === 'status' && e.sourceId === 0 && b.tanks[e.unitId]?.team !== 0) {
        debuffs++;
        (cur === 0 ? buf : bucket('(手番外：継続・反撃など)')).status++;
      }
      if (e.type === 'link' && e.unitId === 0) links++;
    }
    if (b.phase === 'aiming') ai.update(FIXED_DT);
    b.step();
  }
  const alive = new Set(b.tanks.filter((t) => t.alive).map((t) => t.team));
  const win = b.phase === 'over' && alive.size === 1 && alive.has(0);
  const mates = b.tanks.filter((t) => t.team === 0);
  const hp = mates.reduce((a, t) => a + Math.max(0, t.alive ? t.hp : 0), 0) / mates.reduce((a, t) => a + t.maxHp, 0);
  return { win, mine, hp, team, taken, healed, debuffs, links, turns, skills };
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
    const skillLines: string[] = [];
    for (const c of chars) {
      const sk: Record<string, { uses: number; dmg: number; status: number; heal: number }> = {};
      let sw = 0, sn2 = 0, pw = 0, pn = 0, dmg = 0, hpw = 0, wins = 0;
      let team = 0, taken = 0, healed = 0, debuffs = 0, links = 0, winTurns = 0;
      const add = (r: ReturnType<typeof play>) => {
        for (const [k, v] of Object.entries(r.skills)) {
          const t = (sk[k] ??= { uses: 0, dmg: 0, status: 0, heal: 0 });
          t.uses += v.uses; t.dmg += v.dmg; t.status += v.status; t.heal += v.heal;
        }
        dmg += r.mine; team += r.team; taken += r.taken; healed += r.healed; debuffs += r.debuffs; links += r.links;
        if (r.win) { wins++; hpw += r.hp; winTurns += r.turns; }
      };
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
        sn2++; add(r);
        if (r.win) sw++;
      });
      // 育て切ったライバルとの対戦
      RIVALS.forEach((rv, ri) => {
        for (let k = 0; k < PVP_GAMES; k++) {
          const units: UnitSetup[] = [maxed(c.id, 0, 'P0'), ...PARTNERS.map((p, i) => maxed(p, 0, `P${i + 1}`)), ...rv.map((id, i) => maxed(id, 1, `R${i}`))];
          const r = play(units, 9000 + ri * 10 + k, PVP_STAGES[(ri * PVP_GAMES + k) % PVP_STAGES.length]);
          pn++; add(r);
          if (r.win) pw++;
        }
      });
      const n = sn2 + pn;
      const line = [c.id, c.rarity, c.name, c.base ?? c.id, sw, sn2, pw, pn, Math.round(dmg / n), wins ? (hpw / wins).toFixed(3) : '0',
        Math.round(team / n), Math.round(taken / n), Math.round(healed / n), (debuffs / n).toFixed(1), (links / n).toFixed(1), wins ? (winTurns / wins).toFixed(1) : '0',
        tierScore(wins / n, wins ? hpw / wins : 0, wins ? winTurns / wins : 0).toFixed(1)].join('\t');
      lines.push(line);
      console.log(line);
      // 1人ずつ書き足す（長い測定が途中で止まっても、そこまでの結果が残る）
      if (process.env.BALANCE_OUT) appendFileSync(process.env.BALANCE_OUT + '.partial', line + '\n');
      // わざごと：id わざ 使った回数(1戦あたり) 1回の与ダメ 1回の状態異常 1回の回復 本人の与ダメに占める割合
      for (const [k, v] of Object.entries(sk)) {
        const u = Math.max(1, v.uses);
        skillLines.push([c.id, k, (v.uses / n).toFixed(2), Math.round(v.dmg / u), (v.status / u).toFixed(2), Math.round(v.heal / u), dmg ? (v.dmg / dmg).toFixed(2) : '0'].join('\t'));
      }
    }
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, lines.join('\n') + '\n');
    if (process.env.BALANCE_SKILL_OUT) writeFileSync(process.env.BALANCE_SKILL_OUT, skillLines.join('\n') + '\n');
  }, 14_400_000);
});
