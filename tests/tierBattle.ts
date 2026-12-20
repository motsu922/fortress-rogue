import { Battle } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';
import { FIXED_DT } from '../src/data/balance';
import { ENEMY_DAMAGE } from '../src/data/difficulty';
import { storyStage } from '../src/data/story';
import { DUOS } from '../src/data/duos';
import { TEAM_EXAMPLES } from '../src/data/synergies';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { STAR_MAX, initialStars } from '../src/meta/collection';
import { PROGRESSION, maxLevelFor } from '../src/meta/progression';
import { AiController } from '../src/ui/aiController';

const PARTNERS: TankId[][] = [
  ['guardian', 'vulcan'],
  ['storm', 'twilight_priest'],
  ['crimson_sword', 'elf_archer'],
];

/** 各ペアで物語4戦・対戦3戦。本人がペアに含まれるときはボルカに交代する。 */
function partnersFor(id: TankId, k: number) {
  return PARTNERS[k % PARTNERS.length].map((p, i) => maxed(p === id ? 'powder_alchemist' : p, 0, `P${i + 1}`));
}
const STORY_IDS = ['5-1', '5-2', '5-3', '5-4', '5-5', '5-6', '6-1', '6-2', '6-3', '6-4', '6-5', '6-6'];
const RIVALS: TankId[][] = [
  ['dragonblood', 'frost_witch', 'twilight_priest'],
  ['seraph_knight', 'star_princess', 'storm_dragoon'],
  ['phantom', 'sakura_miko', 'phantom_mirage'],
];
/** 1組あたりの対戦数 */
const PVP_GAMES = 3;
const PVP_STAGES = ['canyon', 'highland', 'bridge', 'sky'];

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
  // 5-4のオルガ編成は220手番で決着。地形を挟んだ長期戦にも余裕を持たせる。
  while (b.phase !== 'over' && guard++ < 2_500_000 && turns < 1000) {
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
  // 大ボス戦は取り巻きが残っても勝ち。未決着を負けに混ぜない。
  if (b.phase !== 'over') throw new Error(`未決着 ${stageId} seed=${seed} ${units[0].tankId}`);
  const win = b.result === 'victory';
  const mates = b.tanks.filter((t) => t.team === 0);
  const hp = mates.reduce((a, t) => a + Math.max(0, t.alive ? t.hp : 0), 0) / mates.reduce((a, t) => a + t.maxHp, 0);
  const ledger = b.contrib.totals();
  const personal = ledger.get(0)?.total ?? 0;
  const total = mates.reduce((sum, t) => sum + (ledger.get(t.id)?.total ?? 0), 0);
  const share = total > 0 ? personal / total : 0;
  const duos = b.eventLog.flatMap(e => e.type === 'duo' && b.tanks[e.sourceId]?.team === 0 ? [e.title] : []);
  return { win, mine, hp, team, taken, healed, debuffs, links, turns, skills, share, duos };
}

/** 比較の7戦はすべて共通編成の一組目。味方2人が同じ例は飛ばす。 */
export function tierMates(id: TankId): TankId[] {
  const control = new Set(partnersFor(id, 0).map(u => u.tankId));
  for (const { members } of TEAM_EXAMPLES) {
    if (!members.includes(id)) continue;
    const pair = members.filter(p => p !== id);
    if (pair.length === 2 && pair[0] !== pair[1] && pair.some(p => !control.has(p))) return pair;
  }
  throw Error('比較できる編成例がありません ' + id);
}

// 固有連携の別測定。順位用の編成・試合数を変えず、AI対戦の各相手と1回ずつ戦う。
// 自分が技を使う全組を優先。空きは自分が受ける組を定義順で採用（勝敗は参照しない）。
export const DUO_GAMES = RIVALS.map((_, i) => STORY_IDS.length + i * PVP_GAMES);
export function duoMates(id: TankId): TankId[] {
  const outgoing = DUOS.filter(d => d.from === id).map(d => d.to);
  const incoming = DUOS.filter(d => d.to === id).map(d => d.from);
  const pair = [...outgoing, ...incoming].slice(0, 2);
  if (outgoing.length > 2 || new Set(pair).size !== 2) throw Error('固有連携の測定編成を確認してください ' + id);
  return pair;
}

// 0〜11は物語、12〜20はAI対戦。味方だけ替えてもシード・地形は同じ。
export const TIER_GAMES = STORY_IDS.length + RIVALS.length * PVP_GAMES;
export function tierSetup(id: TankId, k: number, pair?: readonly TankId[]) {
  const mates = pair ? pair.map((p, i) => maxed(p, 0, 'P' + (i + 1))) : partnersFor(id, k);
  const units: UnitSetup[] = [maxed(id, 0, 'P0'), ...mates];
  if (k < STORY_IDS.length) {
    const st = storyStage(STORY_IDS[k])!;
    st.enemies.forEach((e, i) => {
      const def = TANKS[e.id];
      const stars = def.monster ? undefined : (e.stars ?? initialStars(e.id));
      units.push({ tankId: e.id, team: 1, controller: 'ai', difficulty: st.difficulty, firepowerMult: ENEMY_DAMAGE[st.difficulty], name: `E${i}`, ...(stars !== undefined ? { level: e.level ?? 1, stars, tankLimitBreak: Math.max(0, stars - initialStars(e.id)) } : {}) });
    });
    return { units, seed: 7000 + k, stage: st.stageId };
  }
  const n = k - STORY_IDS.length;
  const ri = Math.floor(n / PVP_GAMES);
  units.push(...RIVALS[ri].map((op, i) => maxed(op, 1, 'R' + i)));
  return { units, seed: 9000 + ri * 10 + n % PVP_GAMES, stage: PVP_STAGES[n % PVP_STAGES.length] };
}

export function tierBattle(id: TankId, k: number, pair?: readonly TankId[]) {
  const { units, seed, stage } = tierSetup(id, k, pair);
  return play(units, seed, stage);
}
