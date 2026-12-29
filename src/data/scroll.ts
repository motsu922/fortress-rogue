import type { BOSS_ARTS } from './bossArts';
import type { GearFx } from './pilots';
import type { TankId } from './tanks';
import { MID_BOSS, type MidId } from './midBosses';

/** slash＝近接、arrow・orb＝山なり（アーチ系、壁を越える）、bullet＝直進（弾丸系、壁で止まる）。DECISIONS 717 */
export type BasicKind = 'slash' | 'arrow' | 'orb' | 'bullet';
export type ValleySkill = 'cut' | 'fan' | 'meteor' | 'shield' | 'heal' | 'frost' | 'burst' | 'rally' | 'drain';
export interface ValleyHero {
  kit?: import('./valleyKit').ValleyKit;
  id: TankId; base?: TankId; name: string; hp: number; power: number; reach: number; interval: number;
  skill: string; cd: number; color: string; basic: BasicKind; art: ValleySkill;
  level?: number; speed?: number; gear?: GearFx; armor?: number; skillScale?: number; icon?: string;
  /** 遠征で持ち越した残りHP（最大HPに対する割合。DECISIONS 716） */
  startHp?: number;
  /** 対戦だけで掛かる、与えるダメージの倍率（data/pvp.ts。DECISIONS 751） */
  duel?: number;
  /** 遠征の秘宝・祝福のうち、見下ろし戦闘で別に効かせるもの（DECISIONS 716）。英雄の元の特性とは分ける */
  run?: ValleyRunMods;
}
export interface ValleyRunMods {
  killHeal?: number; killHaste?: boolean; berserk?: number; regen?: number; giant?: number; afflicted?: number;
}
/** 見下ろしの敵の動き（DECISIONS 717）。charger＝予告線のあと突進、archer＝距離をとって山なりに撃つ、
 * bomber＝着弾円つきの投げ弾、shield＝正面の直進攻撃を防ぐ、flier＝空を飛ぶ（山なりの爆発が届かない） */
export type FoeAi = 'melee' | 'charger' | 'archer' | 'bomber' | 'shield' | 'flier';
import type { Armor } from './foeArmor';
export interface FoeStats { hp: number; power: number; speed: number; reach: number; radius: number; exp: number; ai?: FoeAi; armor?: Armor }
export type ValleyLand = 'meadow' | 'autumn' | 'ruins' | 'ice' | 'ash';
export type ValleyBackdrop = 'dayMeadow' | 'sunsetCanyon' | 'skyRuins' | 'snowField' | 'graveyard'
  | 'twilightHighland' | 'desertRuins' | 'monsterLair' | 'volcano';
export interface ValleyStage {
  land: ValleyLand; backdrop: ValleyBackdrop; panorama: string;
  name: string; party: ValleyHero[]; foes: Spawn[]; seed: number; goal: number; end: number;
  /** 対戦の相手チーム。あれば foes は使わず、両チームが自分の判断で戦う（DECISIONS 751） */
  rivals?: ValleyHero[];
  /** ストーリーの出陣時に所持している仲間。実効性能は交代時に枠の装備を反映して記録。 */
  roster?: TankId[];
  bossName?: string; warning?: string; pattern?: (typeof BOSS_ARTS)[string]['pattern']; tint: string;
  /** 連続した地形の断面（DECISIONS 720）。未指定なら平地 */
  terrain?: ValleyTerrain;
  /** 貴重なエネルギーと敵の大技を試すステージ（DECISIONS 724）。古い記録には無い */
  tactics?: boolean;
  /** 一掃ごとに回復する割合。無ければ AREA.rest（DECISIONS 763） */
  rest?: number;
}
/** 円の岩・壁。h は上端の高さ。直進の弾は上端より低いと止まる。 */
export interface Wall { x: number; depth: number; r: number; h: number; kind: 'rock' | 'wall' | 'pillar' }
/** 高台。中心から r*HILL_TOP までは高さ h、そこから縁まで坂。 */
export interface Hill { x: number; depth: number; r: number; h: number }
export interface ValleyTerrain {
  walls: Wall[]; hills: Hill[];
  slope?: {span:number; heights:readonly (readonly [number,number])[]; offset:number};
}
// 単体版とホームの試遊用。ストーリーでは編成から作る。
export const PARTY = [
  { id: 'shino', basic: 'slash', art: 'cut', name: 'シノ', hp: 830, power: 43, reach: 124, interval: .42, skill: '紅月一閃', cd: 6, color: '#ff6485' },
  { id: 'storm', basic: 'arrow', art: 'fan', name: 'ミント', hp: 560, power: 39, reach: 475, interval: .55, skill: '疾風連矢', cd: 7, color: '#60efbc' },
  { id: 'vulcan', basic: 'orb', art: 'meteor', name: 'ルミナ', hp: 510, power: 46, reach: 406, interval: .85, skill: '隕石落とし', cd: 8, color: '#c998ff' },
] as const;

export const FOES = {
  slime:          { hp: 88, power: 12, speed: 80, reach: 48, radius: 21, exp: 8 },
  wolf:           { hp: 118, power: 18, speed: 185, reach: 59, radius: 29, exp: 11, ai: 'charger' },
  goblin_archer:  { hp: 98, power: 15, speed: 94, reach: 380, radius: 27, exp: 12, ai: 'archer' },
  goblin_bomber:  { hp: 124, power: 24, speed: 76, reach: 330, radius: 28, exp: 15, ai: 'bomber' },
  orc_warrior:    { hp: 193, power: 30, speed: 98, reach: 67, radius: 35, exp: 19 },
  // フィールドごとの雑魚（DECISIONS 711。数値は仮）。キノコ坊は速くて脆い、ダンゴムシ騎士は遅くて硬い
  mob_kinoko:     { hp: 76, power: 12, speed: 138, reach: 50, radius: 22, exp: 8, ai: 'charger' },
  mob_dango:      { hp: 168, power: 15, speed: 66, reach: 54, radius: 27, exp: 11, ai: 'shield' },
  // 残り9か所の雑魚（DECISIONS 714。数値は仮）。reach 300 以上は遠くから撃つ。ai は DECISIONS 717
  mob_crab:       { hp: 150, power: 16, speed: 84, reach: 56, radius: 27, exp: 11, ai: 'shield' },
  mob_frog:       { hp: 90, power: 13, speed: 92, reach: 340, radius: 24, exp: 10, ai: 'archer' },
  mob_ram:        { hp: 140, power: 20, speed: 170, reach: 58, radius: 30, exp: 12, ai: 'charger' },
  mob_mole:       { hp: 160, power: 18, speed: 88, reach: 52, radius: 26, exp: 12, ai: 'melee' },
  mob_cactus:     { hp: 190, power: 17, speed: 60, reach: 54, radius: 30, exp: 13, ai: 'shield' },
  mob_vulture:    { hp: 96, power: 16, speed: 175, reach: 56, radius: 30, exp: 11, ai: 'flier' },
  mob_mummy:      { hp: 170, power: 16, speed: 72, reach: 56, radius: 25, exp: 12, ai: 'melee' },
  mob_scarab:     { hp: 180, power: 18, speed: 96, reach: 56, radius: 27, exp: 13, ai: 'shield' },
  mob_cannon:     { hp: 150, power: 24, speed: 58, reach: 340, radius: 32, exp: 15, ai: 'bomber' },
  mob_hermit:     { hp: 230, power: 18, speed: 62, reach: 54, radius: 28, exp: 14, ai: 'shield' },
  mob_frost:      { hp: 240, power: 24, speed: 64, reach: 64, radius: 34, exp: 16, ai: 'melee' },
  mob_penguin:    { hp: 120, power: 19, speed: 150, reach: 66, radius: 28, exp: 13, ai: 'charger' },
  mob_lantern:    { hp: 110, power: 18, speed: 96, reach: 360, radius: 28, exp: 13, ai: 'archer' },
  mob_tanuki:     { hp: 140, power: 18, speed: 140, reach: 56, radius: 26, exp: 13, ai: 'charger' },
  mob_magma:      { hp: 170, power: 22, speed: 84, reach: 54, radius: 28, exp: 14, ai: 'melee' },
  mob_salamander: { hp: 130, power: 22, speed: 160, reach: 58, radius: 28, exp: 14, ai: 'charger' },
  mob_cloud:      { hp: 130, power: 22, speed: 88, reach: 380, radius: 32, exp: 15, ai: 'bomber' },
  mob_harpy:      { hp: 120, power: 20, speed: 170, reach: 60, radius: 30, exp: 14, ai: 'flier' },
  goblin_shield:  { hp: 160, power: 22, speed: 80, reach: 64, radius: 31, exp: 16, ai: 'shield' },
  mid_morgu:      { ...MID_BOSS.mid_morgu, exp: 60 },
  mid_hayate:     { ...MID_BOSS.mid_hayate, exp: 60 },
  mid_namazu:     { ...MID_BOSS.mid_namazu, exp: 60 },
  mid_boar:       { ...MID_BOSS.mid_boar, exp: 60 },
  mid_scorpion:   { ...MID_BOSS.mid_scorpion, exp: 60 },
  mid_sphinx:     { ...MID_BOSS.mid_sphinx, exp: 60 },
  mid_clockwork:  { ...MID_BOSS.mid_clockwork, exp: 60 },
  mid_yeti:       { ...MID_BOSS.mid_yeti, exp: 60 },
  mid_fox:        { ...MID_BOSS.mid_fox, exp: 60 },
  mid_hellhound:  { ...MID_BOSS.mid_hellhound, exp: 60 },
  mid_thunderbird:{ ...MID_BOSS.mid_thunderbird, exp: 60 },
  mid_armor:      { ...MID_BOSS.mid_armor, exp: 60 },
  mid_grimoire:   { ...MID_BOSS.mid_grimoire, exp: 60 },
  chapter_boss_1: { hp: 3200, power: 48, speed: 53, reach: 128, radius: 78, exp: 120 },
  dragon:         { hp: 5800, power: 63, speed: 48, reach: 143, radius: 91, exp: 240 },
} as const;
export type Foe = keyof typeof FOES;
/** 絵が敵の名前と違うもの（今は無し） */
export const FOE_SPRITE: Partial<Record<Foe, string>> = {};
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
  /** 中ボス（DECISIONS 730） */
  mid?: MidId;
  /** 何番目の地点の敵か（DECISIONS 742） */
  area?: number;
  /** 本編で報酬を持つ敵の出現順。道中の取り巻きには付けない。 */
  rewardIndex?: number;
}

// 見下ろし版は地面の手前が負、奥が正。味方の足元を z=0 とし、坂の高さは描画時に足す。
export const VALLEY = { front: -171, back: 190, sweep: 375, flame: 93, formation: [0, 123, -99] };

// 見下ろし版の引いて撃つ通常攻撃。各区間は弱〜強の仮の値。
// 山なりは重力 gravity と打ち上げ角 angle（度）で飛ぶ。reach は平地での飛距離。高台からは遠くまで届く（DECISIONS 717）。
export const BASIC_DRAW = {
  damage: [1.15, 3.4], recovery: [.62, 1.15],
  slash: { reach: [60, 324], radius: 39 },
  arrow: { reach: [150, 780], radius: [30, 40], angle: 36, gravity: 1250 },
  orb: { reach: [60, 620], radius: [53, 125], angle: 56, gravity: 1700 },
  bullet: { reach: [220, 880], speed: [1150, 1600] },
} as const;

/**
 * 見下ろし戦闘の手応え（DECISIONS 717、すべて仮）。オートの味方と敵は人が狙うくらいの間隔で撃ち、
 * 引いて撃つ手動の一撃が主力。連鎖は手動の一撃だけに付き、1人通すごとに chainManual だけ上乗せ。
 */
export const PACE = {
  autoDamage: .8,
  foeHp: 3, bossHp: 2.4, foePower: 1.4, foeCooldown: [2.2, 3.4],
  chainManual: .35,
  aimSlow: .3,
  /** 大技の待ち時間（秒）にかける倍率 */
  skillCd: 2,
} as const;
/**
 * ストップとゴー（DECISIONS 742、数値は仮）。地点の敵を一掃するまで先へ進めず、画面も止める。
 * pitch：地点どうしの間隔、reach：地点の右端からこの距離まで来たら敵が動き出す、
 * run：次の地点へ走る速さの倍率、view：止めた画面の中央（地点の右端からの距離）、back：敵が右へ下がれる距離、
 * rest：一掃したとき、立っている仲間が回復する割合（地点の敵が一度に来る分）
 */
export const AREA = { first: 850, pitch: 900, reach: 640, run: 1.4, view: 250, back: 210, rest: .35 } as const;
/**
 * 物語の敵の強さ（DECISIONS 745、仮）。本物の育成で測って章ごとに決めた、敵の攻撃に掛ける倍率。
 * hp：攻撃を上げた分のうちHPにも足す割合（全部だと戦いが間延びする）、boss：章の決戦の面に掛ける割合、
 * cap：予告の無いふつうの攻撃が、1発で最大HPのどれだけまで削れるか
 */
export const TOUGH = { power: [1, 3.4, 4.8, 4.8, 4.4, 3.4, 3.5, 3.3, 3, 2.65, 2.2, 1.85], hp: .15,
  /** ストーリーの中ボス・章ボスの攻撃だけ。第1章と、すでに苦戦する第6・8章は据え置く（仮）。 */
  elitePower: [1, 1.06, 1.14, 1.1, 1.1, 1, 1.12, 1, 1.14, 1.12, 1.12, 1.12],
  /** 後半の敵のHPに掛ける倍率（章ごと。DECISIONS 766。仮） */
  body: [1, 1, 1, 1, 1, 1, 1.1, 1.12, 1.14, 1.16, 1.18, 1.2],
  boss: [.85, .85, .85, .85, .85, .85, .8, .8, .6, .85, .8, .85], cap: .15,
  /** 一掃ごとの回復（章ごと）。中盤からは減らし、回復役の出番を作る（DECISIONS 763。仮） */
  rest: [.35, .32, .3, .13, .13, .15, .13, .15, .13, .13, .13, .15] } as const;
/** 仲間をスワイプしたときの回避。オートの仲間にも出せる分、間をあける（DECISIONS 724。仮） */
export const SWIPE_COOLDOWN = 2.2;
/** 大技の着弾直前の手動回避。判定は戦闘内の秒数、スローの長さだけ実時間（仮）。 */
export const PERFECT_EVADE = { window: .26, energy: 2, slowSeconds: .75, speed: .32 } as const;
/** 回避（ダッシュ）。短い無敵つきで、すぐ次を出せる（DECISIONS 717。仮） */
export const DASH = { cooldown: .95, invuln: .32, duration: .22, speed: 810 } as const;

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
