/**
 * フィールドごとの中ボス（DECISIONS 730・733、数値はすべて仮）。
 * 予告の形を見て、よける・崩す・受けるを選ばせる。技ごとに答えが違う。
 */
/** 当たった後に残る床。色は床とその縁、間隔ごとに攻撃力×power */
export interface MidFloor { stay: number; tick: number; power: number; color: string; edge: string }
/** 技の届く形 */
export type MidShape =
  /** 狙った所へ移って、着いたら当たる。bury は地中を進む（姿が消える） */
  | { kind: 'leap'; radius: number; time: number; height: number; bury?: boolean }
  /** 狙った相手を越えて走り抜ける。daze は誰にも当たらなかったときに目を回す秒数 */
  | { kind: 'dash'; over: number; radius: number; time: number; daze?: number }
  /** 仲間全員の足もとと、狙った相手のまわり（far 離れた所に count 個）に落ちる */
  | { kind: 'rain'; radius: number; count: number; far: number }
  /** 自分から伸びる帯。step ごとに角度の組を替える */
  | { kind: 'fan'; length: number; radius: number; turns: readonly (readonly number[])[] }
  /** 自分のまわり。hole より内側は安全。pull は構えの間に引き寄せる速さ */
  | { kind: 'around'; radius: number; hole?: number; pull?: number }
  /** 狙った相手を中心に、step ごとに ＋ と × */
  | { kind: 'cross'; length: number; radius: number }
  /** 手下を呼ぶ。呼んだ手下が max 体以上残っていれば使わない */
  | { kind: 'call'; max: number };
export interface MidMoveDef {
  name: string; hint: string; color: string;
  /** 構え、続けて出すときの構え、回数、当たる直前に狙いが決まる秒数 */
  windup: number; again: number; steps: number; lock: number;
  /** 敵の攻撃力に掛ける倍率と、使う動き */
  power: number; anim: 'attack' | 'cast';
  /** 狙う相手：一番近い・一番遠い・回ごとに順番 */
  aim: 'near' | 'far' | 'turn';
  shape: MidShape; floor?: MidFloor;
}
const poison = { stay: 5.5, tick: .8, power: .35, color: '#7a2fc0', edge: '#c98bff' };
const venom = { ...poison, stay: 4.5, color: '#4d8a1e', edge: '#b6ff5c' };
const ice = { stay: 4.5, tick: .8, power: .3, color: '#2f7fc0', edge: '#a8ecff' };
const blaze = { stay: 4, tick: .7, power: .35, color: '#c0431e', edge: '#ffb04a' };
const ghost = { ...blaze, color: '#1e58c0', edge: '#6cc4ff' };
export const MID_MOVE = {
  leap: { name: '大跳び', hint: '円から離れよう', color: '#ff8a3c', windup: 1.3, again: .8, steps: 1, lock: .5, power: 2.4, anim: 'attack', aim: 'far',
    shape: { kind: 'leap', radius: 122, time: .42, height: 150 } },
  spores: { name: '毒胞子', hint: '紫の床から出よう', color: '#c06bff', windup: 1.25, again: .8, steps: 1, lock: .7, power: 1.3, anim: 'cast', aim: 'near',
    shape: { kind: 'rain', radius: 80, count: 2, far: 161 }, floor: poison },
  blades: { name: '鎌風', hint: '刃のすき間へよけよう', color: '#7dffb8', windup: 1.15, again: .7, steps: 2, lock: .75, power: 1.8, anim: 'cast', aim: 'near',
    shape: { kind: 'fan', length: 470, radius: 34, turns: [[-.44, 0, .44], [-.66, -.22, .22, .66]] } },
  dashes: { name: '三連斬り', hint: '線から横へよけよう', color: '#ff5f52', windup: .95, again: .55, steps: 3, lock: .4, power: 1.7, anim: 'attack', aim: 'turn',
    shape: { kind: 'dash', over: 90, radius: 46, time: .2 } },
  // 川辺：引き寄せる渦と、ふところが安全な波
  whirl: { name: '渦潮', hint: '引き寄せられる前に離れるか、崩そう', color: '#4fb8ff', windup: 1.8, again: .8, steps: 1, lock: .5, power: 2.3, anim: 'attack', aim: 'near',
    shape: { kind: 'around', radius: 165, pull: 52 } },
  tide: { name: '大津波', hint: 'ふところへ飛びこもう', color: '#5fe0ff', windup: 1.6, again: .8, steps: 1, lock: .6, power: 2, anim: 'cast', aim: 'near',
    shape: { kind: 'around', radius: 340, hole: 125 } },
  // 丘：よけると岩にぶつかって目を回す
  rush: { name: '猪突猛進', hint: '横へよけると目を回す', color: '#ff6a3c', windup: 1.25, again: .8, steps: 1, lock: .55, power: 2.4, anim: 'attack', aim: 'far',
    shape: { kind: 'dash', over: 210, radius: 62, time: .42, daze: 1.6 } },
  rocks: { name: '岩落とし', hint: '岩の落ちる円から出よう', color: '#d9b36a', windup: 1.1, again: .75, steps: 2, lock: .6, power: 1.6, anim: 'cast', aim: 'near',
    shape: { kind: 'rain', radius: 74, count: 3, far: 150 } },
  // 峡谷：地中から襲い、毒を残す
  burrow: { name: '砂もぐり', hint: '足もとの円から離れよう', color: '#ffb04a', windup: 1.05, again: .8, steps: 2, lock: .45, power: 1.8, anim: 'attack', aim: 'far',
    shape: { kind: 'leap', radius: 96, time: .5, height: 0, bury: true } },
  venom: { name: '毒しぶき', hint: 'すき間へよけて、毒の床から出よう', color: '#a8f04a', windup: 1.2, again: .8, steps: 1, lock: .7, power: 1.5, anim: 'cast', aim: 'near',
    shape: { kind: 'fan', length: 330, radius: 36, turns: [[-.5, 0, .5]] }, floor: venom },
  // 石橋：太い光線と、近づけば当たらない地鳴り
  ray: { name: '裁きの光', hint: '光の帯から横へ出よう', color: '#7ff0ff', windup: 1.45, again: .8, steps: 1, lock: .65, power: 2.6, anim: 'cast', aim: 'far',
    shape: { kind: 'fan', length: 640, radius: 62, turns: [[0]] } },
  quake: { name: '石の地鳴り', hint: '足もとが安全。近づこう', color: '#9fd0ff', windup: 1.5, again: .8, steps: 1, lock: .6, power: 2, anim: 'attack', aim: 'near',
    shape: { kind: 'around', radius: 300, hole: 115 } },
  // 城跡：続けて落ちる砲弾と、近くにいられない回転
  barrage: { name: '曲射砲', hint: '動き続けて砲弾をよけよう', color: '#ff8a3c', windup: 1.15, again: .7, steps: 3, lock: .5, power: 1.4, anim: 'cast', aim: 'turn',
    shape: { kind: 'rain', radius: 70, count: 1, far: 130 } },
  spin: { name: '鉄の大回転', hint: '近くの仲間を下げよう', color: '#ffc04a', windup: 1.15, again: .6, steps: 2, lock: .5, power: 1.7, anim: 'attack', aim: 'near',
    shape: { kind: 'around', radius: 172 } },
  // 高地：跳びかかりと、凍る床
  crush: { name: '雪崩落とし', hint: '大きな円から離れよう', color: '#8fdcff', windup: 1.45, again: .8, steps: 1, lock: .5, power: 2.5, anim: 'attack', aim: 'far',
    shape: { kind: 'leap', radius: 140, time: .5, height: 190 } },
  icefall: { name: '氷柱落とし', hint: '凍った床から出よう', color: '#a8ecff', windup: 1.2, again: .8, steps: 1, lock: .65, power: 1.4, anim: 'cast', aim: 'near',
    shape: { kind: 'rain', radius: 72, count: 4, far: 170 }, floor: ice },
  // 棚田：後ろの仲間へ化けて出る
  blink: { name: '狐の影渡り', hint: '後ろの仲間を円から出そう', color: '#ff6f8a', windup: .95, again: .7, steps: 2, lock: .4, power: 1.7, anim: 'attack', aim: 'far',
    shape: { kind: 'leap', radius: 88, time: .14, height: 0, bury: true } },
  foxfire: { name: '九つの狐火', hint: '青い火の床から出よう', color: '#6cc4ff', windup: 1.25, again: .8, steps: 1, lock: .65, power: 1.2, anim: 'cast', aim: 'near',
    shape: { kind: 'rain', radius: 58, count: 6, far: 165 }, floor: ghost },
  // 竜の巣：炎の道と飛びかかり
  breath: { name: '双頭の炎', hint: '2本の炎のあいだへ', color: '#ff7a3c', windup: 1.25, again: .8, steps: 1, lock: .7, power: 1.8, anim: 'cast', aim: 'near',
    shape: { kind: 'fan', length: 380, radius: 42, turns: [[-.36, .36]] }, floor: blaze },
  pounce: { name: '噛みつき走り', hint: '線から横へよけよう', color: '#ff5f3c', windup: 1, again: .6, steps: 2, lock: .4, power: 1.9, anim: 'attack', aim: 'turn',
    shape: { kind: 'dash', over: 130, radius: 52, time: .26 } },
  // 空の島：次々に落ちる雷と急降下
  bolts: { name: '雷の雨', hint: '光る円から離れ続けよう', color: '#ffe15c', windup: 1.1, again: .65, steps: 3, lock: .5, power: 1.4, anim: 'cast', aim: 'near',
    shape: { kind: 'rain', radius: 60, count: 3, far: 150 } },
  dives: { name: '急降下', hint: '線から横へよけよう', color: '#c39bff', windup: 1, again: .6, steps: 2, lock: .4, power: 1.9, anim: 'attack', aim: 'far',
    shape: { kind: 'dash', over: 160, radius: 50, time: .24 } },
  // どこにでも出る2体
  cleave: { name: '亡霊の円斬', hint: '近くの仲間を下げよう', color: '#a86bff', windup: 1.35, again: .8, steps: 1, lock: .5, power: 2.4, anim: 'cast', aim: 'near',
    shape: { kind: 'around', radius: 185 } },
  lunge: { name: '踏みこみ斬り', hint: '線から横へよけよう', color: '#c58bff', windup: 1.05, again: .65, steps: 2, lock: .4, power: 1.9, anim: 'attack', aim: 'near',
    shape: { kind: 'dash', over: 70, radius: 54, time: .24 } },
  runes: { name: '十字の呪文', hint: '十字の次は斜め。すき間へ', color: '#7fd0ff', windup: 1.25, again: .85, steps: 2, lock: .7, power: 1.8, anim: 'attack', aim: 'near',
    shape: { kind: 'cross', length: 250, radius: 36 } },
  call: { name: '召喚のページ', hint: '呼ばれる前に崩そう', color: '#ffe08a', windup: 2, again: .8, steps: 1, lock: .2, power: 0, anim: 'cast', aim: 'near',
    shape: { kind: 'call', max: 3 } },
} as const satisfies Record<string, MidMoveDef>;
export type MidMove = keyof typeof MID_MOVE;
export const midMove = (id: MidMove): MidMoveDef => MID_MOVE[id];
export const MID_BOSS = {
  mid_morgu: { name: '胞子の大傘 モルグ', intro: '跳んでくる円と、残る毒の床に注意', moves: ['leap', 'spores'], hp: 3000, power: 36, speed: 62, reach: 92, radius: 46 },
  mid_hayate: { name: '鎌風のハヤテ', intro: '刃のすき間を見つけ、突進は横へよける', moves: ['blades', 'dashes'], hp: 2700, power: 34, speed: 118, reach: 96, radius: 42 },
  mid_namazu: { name: '淵の主 オオナマズ', intro: '渦からは離れ、津波はふところへ', moves: ['tide', 'whirl'], hp: 3000, power: 34, speed: 58, reach: 96, radius: 48 },
  mid_boar: { name: '岩背のガンテツ', intro: '突進をよけると目を回す。そこが攻めどき', moves: ['rush', 'rocks'], hp: 3000, power: 36, speed: 90, reach: 94, radius: 48 },
  mid_scorpion: { name: '砂毒のザラ', intro: '地中から足もとをねらってくる', moves: ['burrow', 'venom'], hp: 2900, power: 34, speed: 80, reach: 96, radius: 46 },
  mid_sphinx: { name: '橋守りのスフィンクス', intro: '光線は横へ、地鳴りは足もとへ', moves: ['ray', 'quake'], hp: 3200, power: 36, speed: 50, reach: 94, radius: 46 },
  mid_clockwork: { name: 'からくり重騎士 ガルム', intro: '砲弾は動いてよけ、回転からは離れる', moves: ['barrage', 'spin'], hp: 3200, power: 36, speed: 52, reach: 96, radius: 46 },
  mid_yeti: { name: '雪崩のドルガ', intro: '大きな円と、凍った床に注意', moves: ['crush', 'icefall'], hp: 3200, power: 36, speed: 64, reach: 94, radius: 46 },
  mid_fox: { name: '九尾のタマモ', intro: '影を渡り、後ろの仲間をねらう', moves: ['blink', 'foxfire'], hp: 2700, power: 34, speed: 116, reach: 92, radius: 44 },
  mid_hellhound: { name: '双頭のオルガ', intro: '2本の炎のあいだと、突進の横が安全', moves: ['breath', 'pounce'], hp: 3000, power: 36, speed: 108, reach: 96, radius: 46 },
  mid_thunderbird: { name: '雷鳥ラグナ', intro: '雷は3回続く。止まらず動こう', moves: ['bolts', 'dives'], hp: 2800, power: 36, speed: 100, reach: 92, radius: 46 },
  mid_armor: { name: 'さまよう大鎧', intro: '大きく円に斬る。構えたら離れよう', moves: ['cleave', 'lunge'], hp: 3100, power: 36, speed: 66, reach: 100, radius: 44 },
  mid_grimoire: { name: '人食い魔導書', intro: '十字の呪文と手下の召喚。召喚は崩して止める', moves: ['runes', 'call'], hp: 2700, power: 34, speed: 70, reach: 92, radius: 44 },
} as const satisfies Record<string, { name: string; intro: string; moves: readonly MidMove[]; hp: number; power: number; speed: number; reach: number; radius: number }>;
export type MidId = keyof typeof MID_BOSS;
/** その場所の中ボス。1種類の場所では、来るたびに MID_ANY と交代で出る */
export const FIELD_MIDS: Partial<Record<string, readonly MidId[]>> = {
  meadow: ['mid_morgu', 'mid_hayate'], riverside: ['mid_namazu'], hills: ['mid_boar'], canyon: ['mid_scorpion'], bridge: ['mid_sphinx'],
  fortress: ['mid_clockwork'], highland: ['mid_yeti'], terraces: ['mid_fox'], lair: ['mid_hellhound'], sky: ['mid_thunderbird'],
};
/** どの場所にも出る中ボス */
export const MID_ANY = ['mid_armor', 'mid_grimoire'] as const satisfies readonly MidId[];
export const MID_RULE = {
  /** 出会ってから最初の技まで、技と技の間、HPが半分を切ってからの間 */
  first: 1.6, gap: 3.2, angry: 2,
  /** 構えを崩すのに要る技のダメージ（最大HPの割合）と、足止めの技1回で崩せる割合 */
  need: .14, bind: .5, stun: 2.4, reward: 3,
  /** 最初の面（1-1）だけの強さの割合 */
  debut: .7,
  /** 2体出る面（7章から）の、1体あたりのHPの割合 */
  pair: .6,
  /** 中ボス1体につき★の目標時間に足す秒数 */
  goal: 25,
} as const;
