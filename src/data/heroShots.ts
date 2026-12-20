import type { TankId } from './tanks';

/**
 * 英雄ごとの投擲物の見た目と、飛んでいる間・着弾の演出（DECISIONS 480）。
 * 演出はレアリティではなく、キャラの特性で選ぶ（有輝さん 12/19）。
 *
 *  art：manifest.json の projectiles に `hero_<id>` で絵があればそれを使う。無ければ職業の弾の絵のまま。
 *  len：絵を出すときの長さ（世界座標 px、横向きの長さ）。ジークの槍は体の約1.5倍。
 *  spin：fast＝くるくる回る（手裏剣・ねじ）、slow＝ゆっくり回る（瓶・石・糸巻き）、無し＝進む向きに傾く。
 *        絵に尾が描いてある物（火の玉・カード・剣気など）は回さない。
 *  ghost：飛んでいる間に、弾の絵の残像を残す。
 *  colors：演出の色 [主, 副]。
 */
export type ShotFx =
  | 'thunder' // 雷光
  | 'flame' // 炎の尾
  | 'ice' // 氷の欠片
  | 'petal' // 花びら
  | 'stardust' // 星くず
  | 'shadow' // 影の残像
  | 'holy' // 聖なる光
  | 'leaf' // 木の葉と風
  | 'gunfire' // 硝煙と火花
  | 'poison' // 毒の泡
  | 'note' // 音符
  | 'gear' // 歯車と糸
  | 'rock'; // 岩の破片

export const SHOT_FX_NAMES: Record<ShotFx, string> = {
  thunder: '雷光',
  flame: '炎の尾',
  ice: '氷の欠片',
  petal: '花びら',
  stardust: '星くず',
  shadow: '影の残像',
  holy: '聖なる光',
  leaf: '木の葉と風',
  gunfire: '硝煙と火花',
  poison: '毒の泡',
  note: '音符',
  gear: '歯車と糸',
  rock: '岩の破片',
};

export interface HeroShot {
  /** 投げる物（説明用） */
  thing: string;
  fx: ShotFx;
  len: number;
  spin?: 'fast' | 'slow';
  ghost?: boolean;
  colors: [number, number];
}

export const HERO_SHOTS: Partial<Record<TankId, HeroShot>> = {
  // 雷光
  storm_dragoon: { thing: '雷をまとった長い蒼い槍', fx: 'thunder', len: 44, ghost: true, colors: [0x6fd8ff, 0xffe27a] },
  // 炎の尾
  vulcan: { thing: '魔法陣つきの火の玉', fx: 'flame', len: 24, colors: [0xff8a2a, 0xffd860] },
  crimson_sword: { thing: '紅蓮の三日月刃', fx: 'flame', len: 22, colors: [0xff3a2a, 0xffa040] },
  powder_alchemist: { thing: '導火線つきの火薬瓶', fx: 'flame', len: 14, spin: 'slow', colors: [0xff7a20, 0xffe070] },
  // 氷の欠片
  frost_witch: { thing: 'つらら', fx: 'ice', len: 22, colors: [0xa8e8ff, 0xffffff] },
  // 花びら
  sakura_miko: { thing: '桜のお札', fx: 'petal', len: 20, colors: [0xffa8c8, 0xffffff] },
  flower_fairy: { thing: '花のつぼみ', fx: 'petal', len: 20, colors: [0xff8ac0, 0x9cf07a] },
  // 星くず
  star_princess: { thing: '尾を引く星', fx: 'stardust', len: 22, colors: [0xffe060, 0xb8a0ff] },
  gambler: { thing: 'トランプのカード', fx: 'stardust', len: 20, colors: [0xffd24d, 0xff5a6a] },
  // 影の残像
  shadow_hunter: { thing: '影の矢', fx: 'shadow', len: 24, ghost: true, colors: [0x9a5aff, 0x2a1a40] },
  abyss_knight: { thing: '黒い魔剣の刃', fx: 'shadow', len: 22, ghost: true, colors: [0xb040ff, 0x200a30] },
  glen: { thing: '竜の火球', fx: 'flame', len: 16, ghost: true, colors: [0xff4b1c, 0xffd861] },
  setsuna: { thing: '白狼の氷牙', fx: 'ice', len: 15, ghost: true, colors: [0x66d9ff, 0xdffcff] },
  shino: { thing: '煙玉', fx: 'shadow', len: 14, ghost: true, colors: [0xa980ff, 0x433359] },
  phantom: { thing: 'クナイ', fx: 'shadow', len: 16, ghost: true, colors: [0xff4a5a, 0x2a1a30] },
  cat_blades: { thing: '肉球の手裏剣', fx: 'shadow', len: 13, spin: 'fast', ghost: true, colors: [0xff9ad0, 0x40203a] },
  // 聖なる光
  medic: { thing: '光の十字', fx: 'holy', len: 20, colors: [0xfff4c0, 0xffd060] },
  seraph_knight: { thing: '天使の羽根の刃', fx: 'holy', len: 22, colors: [0xffffff, 0xffd860] },
  twilight_priest: { thing: '夕焼け色の光の羽根', fx: 'holy', len: 20, colors: [0xffa860, 0xc080ff] },
  guardian: { thing: '白い剣気の刃', fx: 'holy', len: 22, colors: [0xe8f4ff, 0x9ac8ff] },
  // 木の葉と風
  storm: { thing: '緑の羽根の矢', fx: 'leaf', len: 20, colors: [0x7ae06a, 0xe8ffd0] },
  elf_archer: { thing: 'つるが巻いた矢', fx: 'leaf', len: 22, colors: [0x4ac85a, 0xc8ff8a] },
  // 硝煙と火花
  phantom_mirage: { thing: '金飾りの銃弾', fx: 'gunfire', len: 12, colors: [0xffd24d, 0xffffff] },
  iron_gunner: { thing: 'ドリル弾', fx: 'gunfire', len: 16, colors: [0xffb040, 0xc8d0e0] },
  quick_gunner: { thing: '細い光の弾', fx: 'gunfire', len: 18, ghost: true, colors: [0xff5ab0, 0xffffff] },
  // 毒の泡
  smoke_alchemist: { thing: 'どくろの小瓶', fx: 'poison', len: 13, spin: 'slow', colors: [0x7aff5a, 0x2a8a3a] },
  vulcan_titan: { thing: '青く光る薬瓶', fx: 'poison', len: 14, spin: 'slow', colors: [0x5ac8ff, 0xb0f0ff] },
  // 音符
  harmonia: { thing: '音符', fx: 'note', len: 20, colors: [0xffd860, 0xff8ad8] },
  // 歯車と糸
  clock_tinker: { thing: 'ねじ', fx: 'gear', len: 12, spin: 'fast', colors: [0xd8a840, 0xfff0b0] },
  anemone: { thing: '糸巻き', fx: 'gear', len: 13, spin: 'slow', colors: [0xff5a5a, 0xd8a840] },
  marionetta: { thing: '金の糸がついた小さな人形', fx: 'gear', len: 22, colors: [0xffd860, 0xff4a6a] },
  // 岩の破片
  dragonblood: { thing: '竜の爪の刃', fx: 'rock', len: 22, colors: [0xffb030, 0x8a6a4a] },
  porter: { thing: '本物の石ころ', fx: 'rock', len: 11, spin: 'slow', colors: [0xb0a090, 0x6a5a4a] },
  // ストーリーの専用キャラ・組み合わせの新キャラ（DECISIONS 479・480）：演出だけ。専用の投げる物の絵はまだ無く、各自の弾の絵のまま
  zakar: { thing: '冥府の紫の魔弾', fx: 'shadow', len: 20, ghost: true, colors: [0xb040ff, 0x200a30] },
  drax_hunter: { thing: '竜狩りの銛', fx: 'rock', len: 26, colors: [0xb070ff, 0x6a5a4a] },
  baldo: { thing: '投げた剣', fx: 'holy', len: 22, spin: 'fast', colors: [0xffd070, 0xe8f4ff] },
  olga: { thing: '紫の水晶の魔弾', fx: 'thunder', len: 20, colors: [0xc090ff, 0xffe27a] },
  life_mage: { thing: '命の炎の玉', fx: 'flame', len: 22, colors: [0xff5a2a, 0xffd860] },
  magnet_tinker: { thing: '磁石の弾', fx: 'gear', len: 14, spin: 'slow', colors: [0xff5070, 0xc8d0e0] },
  firework_maker: { thing: '花火玉', fx: 'stardust', len: 14, spin: 'slow', colors: [0xffb040, 0xff5ab0] },
  flag_captain: { thing: '隊長の旗槍', fx: 'holy', len: 26, colors: [0xffd040, 0xffffff] },
};

export function heroShot(defId: TankId | string): HeroShot | undefined {
  return (HERO_SHOTS as Record<string, HeroShot | undefined>)[defId];
}

/** 絵のキー（manifest の projectiles の名前） */
export const heroShotArtKey = (defId: string) => `hero_${defId}`;
