/**
 * 遠征とイベントの見下ろし戦闘（DECISIONS 716）。
 * ストーリーの見下ろし戦闘（makeValleyStage）を土台に、強さの近いステージの並び・数値をそのまま借り、
 * 味方（遠征の残りHP・祝福・秘宝）と敵の見た目（強敵のライバル・イベントの敵）だけを差し替える。
 * ストーリー側の数値を直せば、遠征とイベントにも同じように効く。数値の対応（深度・段 → 何章くらいか）は仮。
 */
import { applyBlessings, STRIDE_SPEED } from '../data/blessings';
import { MOBS } from '../data/swarm';
import { applyRelics, RELIC } from '../data/relics';
import type { Spawn, ValleyHero, ValleyRunMods, ValleyStage } from '../data/scroll';
import { STORY_STAGES } from '../data/story';
import { TANKS, type TankId } from '../data/tanks';
import type { Difficulty } from '../core/types';
import type { ScrollBattle } from '../core/scrollBattle';
import { dropLevel, legendChance, rollDrop, type DropContext, type GearDrop } from './drops';
import { aliveMembers, battleFor, kindLabel, type RunState } from './expedition';
import type { SaveData } from './collection';
import { makeValleyStage, valleyHero } from './valleyStory';

/** 何番目のステージ（0 = 1-1、71 = 12-6）を土台にするか */
export function storyIdForRank(rank: number, boss = false): string {
  const r = Math.max(0, Math.min(STORY_STAGES.length - 1, Math.round(rank)));
  const chapter = Math.floor(r / 6) + 1;
  const no = boss ? 6 : Math.min(5, (r % 6) + 1);
  return `${chapter}-${no}`;
}

/** 遠征の強さ → 土台のステージ（仮）。遠征は 3-6 の後に開くので、深度1の1階は第3章くらいから */
export const EXPEDITION_RANK = { base: 12, perFloor: 2, perDepth: 18, elite: 3, bossChapter: 5, bossPerDepth: 3 };
export function expeditionStoryId(run: Pick<RunState, 'depth' | 'nodes'>, nodeId: number): string {
  const n = run.nodes[nodeId];
  const R = EXPEDITION_RANK;
  if (n.kind === 'boss') return storyIdForRank((Math.min(12, R.bossChapter + (run.depth - 1) * R.bossPerDepth) - 1) * 6 + 5, true);
  return storyIdForRank(R.base + n.floor * R.perFloor + (run.depth - 1) * R.perDepth + (n.kind === 'elite' ? R.elite : 0));
}

/** 秘宝・祝福のうち、見下ろし戦闘で別に効かせる物 */
export function runMods(relics: readonly string[], blessings: readonly string[]): ValleyRunMods | undefined {
  const m: ValleyRunMods = {};
  if (relics.includes('vampire_fang')) m.killHeal = RELIC.killHeal;
  if (relics.includes('gale_boots')) m.killHaste = true;
  if (relics.includes('berserk_band')) m.berserk = RELIC.berserk;
  if (relics.includes('rock_hammer')) m.giant = RELIC.giant;
  if (relics.includes('alchemy_tome')) m.afflicted = RELIC.afflicted;
  const regen = blessings.filter((b) => b === 'regen').length;
  if (regen) m.regen = 0.04 * regen;
  return Object.keys(m).length ? m : undefined;
}

/** 遠征の仲間（パーティ内の番号）を見下ろしの英雄にする：残りHP・祝福・秘宝つき */
export function expeditionHero(save: SaveData, run: RunState, member: number): ValleyHero {
  const m = run.party[member];
  const relics = m.relics ?? [];
  const stride = run.blessings.filter((b) => b === 'stride').length;
  const hero = valleyHero(save, { tank: m.tankId, pilot: m.pilotId, unit: m.unitUid }, {
    def: (d) => applyRelics(applyBlessings(d, run.blessings), relics),
    speed: STRIDE_SPEED ** stride,
  });
  return { ...hero, startHp: m.hp, run: runMods(relics, run.blessings) };
}

/** 遠征のマスの見下ろし戦闘。members は出撃する仲間（戦闘の味方の順） */
export function expeditionValleyStage(save: SaveData, run: RunState, nodeId: number, seed?: number): { stage: ValleyStage; members: number[]; difficulty: Difficulty } {
  const n = run.nodes[nodeId];
  const b = battleFor(run, nodeId);
  const members = aliveMembers(run).slice(0, 3);
  if (!members.length) throw new Error('戦える仲間がいません');
  const base = makeValleyStage(save, expeditionStoryId(run, nodeId), seed ?? b.seed);
  const party = members.map((i) => expeditionHero(save, run, i));
  let foes = base.foes;
  // 強敵：先頭の敵からライバルの冒険者（英雄）に入れ替える。少し硬い
  if (b.rivals.length) {
    let k = 0;
    foes = foes.map((f) => {
      if (f.rewardIndex === undefined || f.boss || k >= b.rivals.length) return f;
      const r = b.rivals[k++];
      return reskin(f, r.tankId, 1.3);
    });
  }
  return {
    stage: { ...base, party, foes, name: `遠征 ${n.floor + 1}階　${kindLabel(n.kind)}`, goal: base.goal },
    members, difficulty: b.difficulty,
  };
}

function reskin(f: Spawn, id: TankId, hp = 1): Spawn {
  const def = TANKS[id];
  const type = !def ? f.id : def.roleClass === 'support' || /mage|shaman|bomber|wisp|witch|summoner|alchemist|princess/.test(id)
    ? 'goblin_bomber' : /archer|gunner|sniper|hunt|harpy|marksman/.test(id) ? 'goblin_archer' : 'orc_warrior';
  return { ...f, id: f.boss ? f.id : type, sprite: f.boss ? f.sprite : id, stats: f.stats && { ...f.stats, hp: Math.round(f.stats.hp * hp) } };
}

/** イベントの段 → 土台のステージ（仮）。初級は第2章、中級は第5章、上級は第9章くらい */
export const EVENT_RANK = [8, 26, 50] as const;

/**
 * イベントの見下ろし戦闘。報酬つきの敵（rewardIndex）をイベントの敵の見た目に差し替える（数は土台のステージのまま）。
 * 日替わりの宝箱（ミミックなど）は差し替えに使わない
 */
export function eventValleyStage(save: SaveData, tier: number, enemies: readonly { tankId: TankId; mob?: string; splitFrom?: number }[], seed: number, name: string): ValleyStage {
  const t = Math.max(0, Math.min(EVENT_RANK.length - 1, tier));
  const boss = enemies.length > 0 && !!TANKS[enemies[0].tankId]?.boss;
  const base = makeValleyStage(save, storyIdForRank(EVENT_RANK[t], boss), seed);
  const looks = enemies.filter((e) => e.splitFrom === undefined && !(e.mob && MOBS[e.mob as keyof typeof MOBS]?.treasure)).map((e) => e.tankId);
  let k = 0;
  const foes = looks.length ? base.foes.map((f) => (f.rewardIndex === undefined || f.boss ? f : reskin(f, looks[k++ % looks.length]))) : base.foes;
  return { ...base, foes, name };
}

/** 遠征・イベントの見下ろし戦闘で落ちる装備（報酬つきの敵1体につき1回） */
export function valleyModeDrops(g: ScrollBattle, ctx: DropContext, rate = 1): GearDrop[] {
  const drops: GearDrop[] = [];
  if (!g.stage || g.state === 'play') return drops;
  for (const e of g.enemies) {
    if (e.hp > 0 || e.rewardIndex === undefined) continue;
    const d = rollDrop(g.stage.seed, g.heroes.length + e.rewardIndex, ctx.difficulty, e.boss, e.x, e.z,
      dropLevel(ctx, e.boss), legendChance(ctx, e.boss), undefined, rate);
    if (d) drops.push(d);
  }
  return drops;
}

/** 報酬つきの敵の数と倒した数（日替わりイベントの報酬の割合に使う） */
export function valleyKills(g: ScrollBattle): { killed: number; total: number } {
  const counted = g.enemies.filter((e) => e.rewardIndex !== undefined);
  return { killed: counted.filter((e) => e.hp <= 0).length, total: counted.length };
}
