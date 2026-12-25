import type { BOSS_ARTS } from './bossArts';
import type { GearFx } from './pilots';
import type { TankId } from './tanks';

export type BasicKind = 'slash' | 'arrow' | 'orb';
export type ValleySkill = 'cut' | 'fan' | 'meteor' | 'shield' | 'heal' | 'frost' | 'burst' | 'rally' | 'drain';
export interface ValleyHero {
  kit?: import('./valleyKit').ValleyKit;
  id: TankId; base?: TankId; name: string; hp: number; power: number; reach: number; interval: number;
  skill: string; cd: number; color: string; basic: BasicKind; art: ValleySkill;
  level?: number; speed?: number; gear?: GearFx; armor?: number; skillScale?: number; icon?: string;
}
export interface FoeStats { hp: number; power: number; speed: number; reach: number; radius: number; exp: number }
export type ValleyLand = 'meadow' | 'autumn' | 'ruins' | 'ice' | 'ash';
export type ValleyBackdrop = 'dayMeadow' | 'sunsetCanyon' | 'skyRuins' | 'snowField' | 'graveyard'
  | 'twilightHighland' | 'desertRuins' | 'monsterLair' | 'volcano';
export interface ValleyStage {
  land: ValleyLand; backdrop: ValleyBackdrop; panorama: string;
  name: string; party: ValleyHero[]; foes: Spawn[]; seed: number; goal: number; end: number;
  bossName?: string; warning?: string; pattern?: (typeof BOSS_ARTS)[string]['pattern']; tint: string;
}
// 単体版とホームの試遊用。ストーリーでは編成から作る。
export const PARTY = [
  { id: 'shino', basic: 'slash', art: 'cut', name: 'シノ', hp: 830, power: 43, reach: 124, interval: .42, skill: '紅月一閃', cd: 6, color: '#ff6485' },
  { id: 'storm', basic: 'arrow', art: 'fan', name: 'ミント', hp: 560, power: 39, reach: 475, interval: .55, skill: '疾風連矢', cd: 7, color: '#60efbc' },
  { id: 'vulcan', basic: 'orb', art: 'meteor', name: 'ルミナ', hp: 510, power: 46, reach: 406, interval: .85, skill: '隕石落とし', cd: 8, color: '#c998ff' },
] as const;

export const FOES = {
  slime:          { hp: 88, power: 12, speed: 80, reach: 48, radius: 21, exp: 8 },
  wolf:           { hp: 118, power: 18, speed: 185, reach: 59, radius: 29, exp: 11 },
  goblin_archer:  { hp: 98, power: 15, speed: 94, reach: 380, radius: 27, exp: 12 },
  goblin_bomber:  { hp: 124, power: 24, speed: 76, reach: 330, radius: 28, exp: 15 },
  orc_warrior:    { hp: 193, power: 30, speed: 98, reach: 67, radius: 35, exp: 19 },
  // フィールドごとの雑魚（DECISIONS 711。数値は仮）。キノコ坊は速くて脆い、ダンゴムシ騎士は遅くて硬い
  mob_kinoko:     { hp: 76, power: 12, speed: 138, reach: 50, radius: 22, exp: 8 },
  mob_dango:      { hp: 168, power: 15, speed: 66, reach: 54, radius: 27, exp: 11 },
  // 残り9か所の雑魚（DECISIONS 714。数値は仮）。reach 300 以上は遠くから撃つ
  mob_crab:       { hp: 150, power: 16, speed: 84, reach: 56, radius: 27, exp: 11 },
  mob_frog:       { hp: 90, power: 13, speed: 92, reach: 340, radius: 24, exp: 10 },
  mob_ram:        { hp: 140, power: 20, speed: 170, reach: 58, radius: 30, exp: 12 },
  mob_mole:       { hp: 160, power: 18, speed: 88, reach: 52, radius: 26, exp: 12 },
  mob_cactus:     { hp: 190, power: 17, speed: 60, reach: 54, radius: 30, exp: 13 },
  mob_vulture:    { hp: 96, power: 16, speed: 175, reach: 56, radius: 30, exp: 11 },
  mob_mummy:      { hp: 170, power: 16, speed: 72, reach: 56, radius: 25, exp: 12 },
  mob_scarab:     { hp: 180, power: 18, speed: 96, reach: 56, radius: 27, exp: 13 },
  mob_cannon:     { hp: 150, power: 24, speed: 58, reach: 340, radius: 32, exp: 15 },
  mob_hermit:     { hp: 230, power: 18, speed: 62, reach: 54, radius: 28, exp: 14 },
  mob_frost:      { hp: 240, power: 24, speed: 64, reach: 64, radius: 34, exp: 16 },
  mob_penguin:    { hp: 120, power: 19, speed: 150, reach: 66, radius: 28, exp: 13 },
  mob_lantern:    { hp: 110, power: 18, speed: 96, reach: 360, radius: 28, exp: 13 },
  mob_tanuki:     { hp: 140, power: 18, speed: 140, reach: 56, radius: 26, exp: 13 },
  mob_magma:      { hp: 170, power: 22, speed: 84, reach: 54, radius: 28, exp: 14 },
  mob_salamander: { hp: 130, power: 22, speed: 160, reach: 58, radius: 28, exp: 14 },
  mob_cloud:      { hp: 130, power: 22, speed: 88, reach: 380, radius: 32, exp: 15 },
  mob_harpy:      { hp: 120, power: 20, speed: 170, reach: 60, radius: 30, exp: 14 },
  chapter_boss_1: { hp: 3200, power: 48, speed: 53, reach: 128, radius: 78, exp: 120 },
  dragon:         { hp: 5800, power: 63, speed: 48, reach: 143, radius: 91, exp: 240 },
} as const;
export type Foe = keyof typeof FOES;
/** 見下ろしの本編で、その場所に出る取り巻き（DECISIONS 711・714） */
export const FIELD_FOES: Partial<Record<string, Foe[]>> = {
  meadow: ['mob_kinoko', 'mob_dango', 'mob_kinoko'],
  riverside: ['mob_crab', 'mob_frog', 'mob_crab'],
  hills: ['mob_ram', 'mob_mole', 'mob_ram'],
  canyon: ['mob_cactus', 'mob_vulture', 'mob_cactus'],
  bridge: ['mob_mummy', 'mob_scarab', 'mob_mummy'],
  fortress: ['mob_hermit', 'mob_cannon', 'mob_hermit'],
  highland: ['mob_penguin', 'mob_frost', 'mob_penguin'],
  terraces: ['mob_tanuki', 'mob_lantern', 'mob_tanuki'],
  lair: ['mob_salamander', 'mob_magma', 'mob_salamander'],
  sky: ['mob_harpy', 'mob_cloud', 'mob_harpy'],
};
export const GATES = [
  { x: 3570, id: 'chapter_boss_1', name: '断崖の族長', warning: '大薙ぎをジャンプでかわそう' },
  { x: 7950, id: 'dragon', name: '紫晶竜', warning: '赤い帯の外へ逃げよう' },
] as const;
export const PERKS = [
  { name: '剣の紋章', info: '通常攻撃 ＋40%' },
  { name: '星の紋章', info: '大技の待ち時間 −40%' },
  { name: '盾の紋章', info: '受けるダメージ −40%' },
] as const;
export interface Shelf { x: number; end: number; z: number }
export interface Spawn {
  x: number; z: number; id: Foe; sprite?: string; stats?: FoeStats; boss?: boolean;
  /** 本編で報酬を持つ敵の出現順。道中の取り巻きには付けない。 */
  rewardIndex?: number;
}

// 見下ろし版は地面の手前が負、奥が正。z はジャンプの高さにだけ使う。
export const VALLEY = { front: -171, back: 190, sweep: 375, flame: 93, formation: [0, 123, -99] };

// 見下ろし版の引いて撃つ通常攻撃。各区間は弱〜強の仮の値。
export const BASIC_DRAW = {
  damage: [.68, 2.15], recovery: [.58, 1.55],
  slash: { reach: [60, 324], radius: 39 },
  arrow: { reach: [130, 670], speed: [620, 1080] },
  orb: { reach: [50, 600], radius: [53, 125], flight: [.18, .46] },
} as const;

// 高さは地面から。上段から下段へ飛び降りられる、片側通行の床。
export function meadowRoute() {
  const ledges: Shelf[] = [], foes: Spawn[] = [];
  const packs: Foe[][] = [
    ['slime', 'slime', 'wolf', 'slime', 'slime', 'goblin_archer'],
    ['wolf', 'wolf', 'slime', 'orc_warrior', 'slime', 'goblin_archer'],
    ['slime', 'orc_warrior', 'wolf', 'goblin_bomber', 'orc_warrior', 'goblin_archer'],
  ];
  for (const [i, x] of [575, 1370, 2220, 4100, 4910, 5730, 6570].entries()) {
    const floor = i % 2 ? x - 95 : x + 70;
    ledges.push({ x: floor, end: floor + 335, z: 139 }, { x: floor + 388, end: floor + 653, z: 244 });
    const pack = packs[Math.min(i, 2)];
    for (let j = 0; j < (i < 3 ? 7 : 9); j++) {
      foes.push({ x: x + j * 79, z: 0, id: pack[j % pack.length] });
    }
    for (let j = 0; j < 3; j++) foes.push({ x: floor + 64 + j * 102, z: 139, id: j === 1 ? 'goblin_archer' : 'slime' });
    foes.push({ x: floor + 450, z: 244, id: 'goblin_archer' }, { x: floor + 570, z: 244, id: i > 1 ? 'goblin_bomber' : 'slime' });
  }
  ledges.push({ x: 2890, end: 3170, z: 139 }, { x: 7280, end: 7520, z: 139 });
  for (const gate of GATES) foes.push({ x: gate.x, z: 0, id: gate.id });
  return { ledges, foes: foes.sort((a, b) => a.x - b.x) };
}
