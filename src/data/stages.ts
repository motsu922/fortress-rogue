export type BaseThemeId =
  | 'sunsetCanyon'
  | 'skyRuins'
  | 'twilightHighland'
  // 召喚の演出用（DECISIONS 156）：明るい昼の3種・夕焼け・満天の星
  | 'dayMeadow'
  | 'dayCanyon'
  | 'dayPeaks'
  | 'goldenSunset'
  | 'starryNight'
  // 魔物の巣（生成した絵。DECISIONS 199）
  | 'monsterLair';
/**
 * 背景の種類（DECISIONS 479）：今の絵の色変え＋天気（夜の草原・雨の渓谷・雪の高原・朝焼けの遺跡・霧の巣・夕暮れの草原）と、
 * 新しい絵の4種（雪原・火山・墓地・砂漠の遺跡。絵が届くまでは色変えで代わりに出す）
 */
export type BackgroundThemeId = BaseThemeId | 'nightMeadow' | 'rainCanyon' | 'snowHighland' | 'dawnRuins' | 'mistLair' | 'duskMeadow' | 'snowField' | 'volcano' | 'graveyard' | 'desertRuins';
/** プログラムで描く背景・3Dの背景で、代わりに使う元の種類 */
export const THEME_BASE: Record<Exclude<BackgroundThemeId, BaseThemeId>, BaseThemeId> = {
  nightMeadow: 'starryNight',
  rainCanyon: 'sunsetCanyon',
  snowHighland: 'twilightHighland',
  dawnRuins: 'skyRuins',
  mistLair: 'monsterLair',
  duskMeadow: 'goldenSunset',
  snowField: 'dayPeaks',
  volcano: 'monsterLair',
  graveyard: 'twilightHighland',
  desertRuins: 'dayCanyon',
};
export const baseTheme = (id: BackgroundThemeId): BaseThemeId => (id in THEME_BASE ? THEME_BASE[id as keyof typeof THEME_BASE] : (id as BaseThemeId));

export type SlabMaterial = 'rock' | 'dirt' | 'wood';

export interface StageDef {
  id: string;
  name: string;
  nameEn: string;
  theme: BackgroundThemeId;
  description: string;
  width: number;
  height: number;
  terrainSeed: number;
  surfaceBase: number; // 地表の基準y（profile 未指定時）
  /** 地表の形（x, y の折れ線）。高台・谷・段丘などを設計する。ノイズはこの上に重なる */
  profile?: [number, number][];
  surfaceAmp: number; // ノイズの振幅
  surfaceScale: number; // ノイズの横スケール(px)
  thicknessMin: number;
  thicknessMax: number;
  edgeTaper: number; // 陸地端の下面のすぼまり幅
  /** 空白（谷・裂け目）。ここに落ちるとステージ外 */
  gaps: { x: number; w: number }[];
  /** 浮遊足場 */
  islands: { x: number; y: number; w: number; h: number }[];
  /** 板状の構造物：木の橋（壊すと落とせる）・岩の屋根（高い弾道を防ぐ）・土の張り出し */
  slabs?: { x: number; y: number; w: number; h: number; material: SlabMaterial }[];
  /** 岩柱：top（上端y）から地面まで。直射を防ぐ遮蔽物。破壊力弾でないと壊しにくい */
  pillars?: { x: number; w: number; top: number }[];
  /** 洞窟・えぐれ（楕円で掘る）。斜面に作ると上からの弾を防ぐ張り出しになる */
  caves?: { x: number; y: number; rx: number; ry: number }[];
  rockDensity: number; // 0〜1
  /** 出撃位置x: [プレイヤー, 敵1, 敵2, ...] */
  spawns: number[];
  /** 'easy'＝高低差の少ない、はじめ向けの単純なステージ（遠征の序盤に出る）。省略は通常 */
  tier?: 'easy' | 'normal';
  /** 左右反転しない（攻める側・守る側が決まっているステージ） */
  fixedSide?: boolean;
  /** 戦闘ごとの配置の変化をしない（ボス戦の舞台など） */
  fixedLayout?: boolean;
}

export const STAGES: StageDef[] = [
  {
    id: 'canyon',
    name: '夕焼けの渓谷',
    nameEn: 'SUNSET CANYON',
    theme: 'sunsetCanyon',
    description: '左右の高台に挟まれた深い谷。谷底の裂け目に木の橋、高台には岩の屋根と岩柱。',
    width: 1200,
    height: 600,
    terrainSeed: 1201,
    surfaceBase: 300,
    profile: [
      [0, 200],
      [170, 196],
      [250, 246],
      [330, 326],
      [430, 360],
      [520, 418],
      [575, 440],
      [631, 440],
      [700, 400],
      [780, 330],
      [870, 296],
      [960, 236],
      [1060, 182],
      [1200, 190],
    ],
    surfaceAmp: 12,
    surfaceScale: 90,
    thicknessMin: 70,
    thicknessMax: 140,
    edgeTaper: 70,
    gaps: [{ x: 575, w: 56 }],
    islands: [
      { x: 583, y: 300, w: 40, h: 14 },
      { x: 372, y: 236, w: 54, h: 12 },
      { x: 726, y: 240, w: 54, h: 12 },
      { x: 470, y: 146, w: 46, h: 10 },
      { x: 662, y: 140, w: 46, h: 10 },
    ],
    slabs: [
      { x: 548, y: 437, w: 110, h: 5, material: 'wood' },
      { x: 118, y: 150, w: 74, h: 7, material: 'rock' },
    ],
    pillars: [
      { x: 118, w: 7, top: 150 },
      { x: 902, w: 9, top: 230 },
    ],
    rockDensity: 0.3,
    spawns: [150, 1080, 900],
  },
  {
    id: 'sky',
    name: '浮遊島の遺跡',
    nameEn: 'SKY RUINS',
    theme: 'skyRuins',
    description: '高さの違う3つの浮島。中央の少し高い島の神殿は、屋根の上が最高地点、下が避難所。島の間には足場の小島。',
    width: 1200,
    height: 600,
    terrainSeed: 777,
    surfaceBase: 300,
    profile: [
      [0, 386],
      [330, 372],
      [400, 300],
      [500, 284],
      [600, 276],
      [700, 284],
      [800, 300],
      [870, 314],
      [1200, 304],
    ],
    surfaceAmp: 14,
    surfaceScale: 110,
    thicknessMin: 40,
    thicknessMax: 90,
    edgeTaper: 80,
    gaps: [
      { x: 0, w: 36 },
      { x: 330, w: 70 },
      { x: 800, w: 70 },
      { x: 1164, w: 36 },
    ],
    islands: [
      { x: 341, y: 310, w: 48, h: 12 },
      { x: 811, y: 282, w: 48, h: 12 },
      { x: 560, y: 150, w: 84, h: 14 },
      { x: 222, y: 262, w: 46, h: 12 },
      { x: 930, y: 222, w: 46, h: 12 },
      { x: 120, y: 150, w: 42, h: 10 },
      { x: 1040, y: 130, w: 42, h: 10 },
    ],
    slabs: [{ x: 524, y: 214, w: 156, h: 7, material: 'rock' }],
    pillars: [
      { x: 526, w: 8, top: 214 },
      { x: 670, w: 8, top: 214 },
    ],
    rockDensity: 0.2,
    spawns: [180, 1010, 600],
  },
  {
    id: 'highland',
    name: '黄昏の高原',
    nameEn: 'TWILIGHT HIGHLAND',
    theme: 'twilightHighland',
    description: '中央のなだらかな丘と両側の台地、深い谷の上に浮かぶ小島。山腹のえぐれに隠れ、山頂の石碑を奪い合う。',
    width: 1200,
    height: 600,
    terrainSeed: 4242,
    surfaceBase: 400,
    profile: [
      [0, 356],
      [150, 350],
      [205, 356],
      [250, 430],
      [270, 440],
      [360, 452],
      [460, 392],
      [540, 344],
      [600, 322],
      [660, 344],
      [740, 392],
      [840, 452],
      [940, 440],
      [995, 356],
      [1050, 350],
      [1200, 356],
    ],
    surfaceAmp: 12,
    surfaceScale: 120,
    thicknessMin: 90,
    thicknessMax: 160,
    edgeTaper: 60,
    gaps: [
      { x: 0, w: 24 },
      { x: 1176, w: 24 },
    ],
    islands: [
      { x: 298, y: 336, w: 56, h: 12 },
      { x: 846, y: 336, w: 56, h: 12 },
      { x: 418, y: 262, w: 44, h: 10 },
      { x: 738, y: 262, w: 44, h: 10 },
    ],
    pillars: [{ x: 595, w: 12, top: 290 }],
    // 山の両斜面に、谷側へ口を開けたえぐれ（上からの弾を防ぐ張り出し）
    caves: [
      { x: 505, y: 374, rx: 34, ry: 12 },
      { x: 695, y: 374, rx: 34, ry: 12 },
    ],
    rockDensity: 0.45,
    spawns: [170, 1030, 600],
  },
  {
    id: 'fortress',
    fixedSide: true,
    name: '断崖の要塞',
    nameEn: 'CLIFF FORTRESS',
    theme: 'sunsetCanyon',
    description: '低地から高さ190の断崖上の要塞を攻める。胸壁・見張り台の屋根・崖下のトンネル・奈落の堀。',
    width: 1200,
    height: 600,
    terrainSeed: 9090,
    surfaceBase: 400,
    profile: [
      [0, 470],
      [230, 468],
      [300, 452],
      [420, 452],
      [470, 446],
      [534, 404],
      [600, 384],
      [640, 312],
      [700, 286],
      [1200, 282],
    ],
    surfaceAmp: 6,
    surfaceScale: 80,
    thicknessMin: 90,
    thicknessMax: 170,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 20 },
      { x: 476, w: 30 },
      { x: 1180, w: 20 },
    ],
    islands: [
      { x: 300, y: 330, w: 64, h: 14 },
      { x: 196, y: 372, w: 50, h: 12 },
      { x: 512, y: 272, w: 46, h: 12 },
      { x: 760, y: 192, w: 40, h: 10 },
    ],
    slabs: [
      { x: 930, y: 232, w: 96, h: 7, material: 'rock' },
      { x: 466, y: 444, w: 50, h: 5, material: 'wood' },
    ],
    pillars: [
      { x: 720, w: 9, top: 258 },
      { x: 1019, w: 7, top: 232 },
    ],
    caves: [{ x: 624, y: 368, rx: 34, ry: 12 }],
    rockDensity: 0.4,
    spawns: [140, 1060, 840],
  },

  // ---- はじめ向け：高低差の少ない単純なステージ（遠征の序盤）----
  {
    id: 'meadow',
    name: 'はじまりの草原',
    nameEn: 'FIRST MEADOW',
    theme: 'dayMeadow',
    description: 'ほとんど平らな草原。真ん中に低い丘がひとつだけ。狙いの練習にちょうどいい。',
    tier: 'easy',
    width: 1200,
    height: 600,
    terrainSeed: 2101,
    surfaceBase: 400,
    profile: [
      [0, 404],
      [380, 402],
      [520, 386],
      [600, 378],
      [680, 386],
      [820, 402],
      [1200, 404],
    ],
    surfaceAmp: 3,
    surfaceScale: 120,
    thicknessMin: 110,
    thicknessMax: 150,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 16 },
      { x: 1184, w: 16 },
    ],
    islands: [{ x: 570, y: 292, w: 60, h: 12 }],
    rockDensity: 0.15,
    spawns: [160, 1040, 860],
  },
  {
    id: 'riverside',
    name: 'せせらぎの土手',
    nameEn: 'RIVERSIDE BANK',
    theme: 'dayMeadow',
    description: '小川に向かってゆるく下がる土手。川べりの低い所と、両岸の少し高い所。身を隠す岩がひとつずつ。',
    tier: 'easy',
    width: 1200,
    height: 600,
    terrainSeed: 2202,
    surfaceBase: 400,
    profile: [
      [0, 392],
      [300, 396],
      [480, 414],
      [560, 426],
      [640, 426],
      [720, 414],
      [900, 396],
      [1200, 392],
    ],
    surfaceAmp: 3,
    surfaceScale: 100,
    thicknessMin: 110,
    thicknessMax: 150,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 16 },
      { x: 1184, w: 16 },
    ],
    islands: [],
    pillars: [
      { x: 330, w: 8, top: 362 },
      { x: 870, w: 8, top: 362 },
    ],
    rockDensity: 0.2,
    spawns: [150, 1050, 880],
  },
  {
    id: 'hills',
    name: 'ゆるやかな丘',
    nameEn: 'ROLLING HILLS',
    theme: 'dayMeadow',
    description: '低い丘がふたつ並ぶ。丘の上は見晴らしがよく、間のくぼみは弾を避けやすい。',
    tier: 'easy',
    width: 1200,
    height: 600,
    terrainSeed: 2303,
    surfaceBase: 400,
    profile: [
      [0, 410],
      [200, 404],
      [340, 372],
      [460, 402],
      [600, 414],
      [740, 402],
      [860, 372],
      [1000, 404],
      [1200, 410],
    ],
    surfaceAmp: 4,
    surfaceScale: 110,
    thicknessMin: 100,
    thicknessMax: 150,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 16 },
      { x: 1184, w: 16 },
    ],
    islands: [],
    rockDensity: 0.2,
    spawns: [170, 1030, 850],
  },
  // ---- 新しい通常ステージ ----
  {
    id: 'bridge',
    name: 'つり橋の峡谷',
    nameEn: 'ROPE BRIDGE GORGE',
    theme: 'sunsetCanyon',
    description: '同じ高さの左右の崖を、木のつり橋が結ぶ。橋を壊せば上の者は奈落へ。橋の下には足場の小島。',
    width: 1200,
    height: 600,
    terrainSeed: 3404,
    surfaceBase: 330,
    profile: [
      [0, 326],
      [300, 320],
      [470, 330],
      [520, 336],
      [680, 336],
      [730, 330],
      [900, 320],
      [1200, 326],
    ],
    surfaceAmp: 6,
    surfaceScale: 90,
    thicknessMin: 120,
    thicknessMax: 200,
    edgeTaper: 60,
    gaps: [
      { x: 0, w: 16 },
      { x: 520, w: 160 },
      { x: 1184, w: 16 },
    ],
    islands: [
      { x: 572, y: 452, w: 56, h: 12 },
      { x: 250, y: 226, w: 48, h: 10 },
      { x: 902, y: 226, w: 48, h: 10 },
    ],
    slabs: [{ x: 512, y: 332, w: 176, h: 5, material: 'wood' }],
    pillars: [
      { x: 470, w: 8, top: 286 },
      { x: 726, w: 8, top: 286 },
    ],
    rockDensity: 0.35,
    spawns: [160, 1040, 860],
  },
  {
    id: 'terraces',
    fixedSide: true,
    name: '段々の砦跡',
    nameEn: 'TERRACED RUINS',
    theme: 'twilightHighland',
    description: '左の低地から右の高台へ、4段の段々が続く。段ごとに崩れた石の屋根があり、上の段ほど有利。',
    width: 1200,
    height: 600,
    terrainSeed: 3505,
    surfaceBase: 400,
    profile: [
      [0, 466],
      [260, 462],
      [300, 420],
      [500, 416],
      [540, 372],
      [740, 368],
      [780, 322],
      [960, 318],
      [1000, 276],
      [1200, 272],
    ],
    surfaceAmp: 4,
    surfaceScale: 80,
    thicknessMin: 100,
    thicknessMax: 170,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 18 },
      { x: 1182, w: 18 },
    ],
    islands: [
      { x: 150, y: 352, w: 54, h: 12 },
      { x: 640, y: 256, w: 48, h: 10 },
    ],
    slabs: [
      { x: 380, y: 352, w: 90, h: 7, material: 'rock' },
      { x: 860, y: 258, w: 80, h: 7, material: 'rock' },
    ],
    caves: [{ x: 300, y: 432, rx: 26, ry: 10 }],
    rockDensity: 0.4,
    spawns: [130, 1080, 880],
  },
];

/** ボス戦の舞台：魔物の巣（ボスの立つ右側は分厚い岩盤の台地。ランダム選択には含めない） */
export const BOSS_STAGE: StageDef = {
  id: 'lair',
  fixedLayout: true,
  name: '魔物の巣',
  nameEn: 'MONSTER LAIR',
  theme: 'monsterLair',
  description: '赤い渓谷の奥にある大型の魔物の巣。左の岩場から、右の台地に陣取る主を攻める。',
  width: 1200,
  height: 600,
  terrainSeed: 4242,
  surfaceBase: 400,
  profile: [
    [0, 380],
    [180, 372],
    [300, 392],
    [420, 420],
    [520, 430],
    [610, 410],
    [700, 380],
    [790, 360],
    [1200, 356],
  ],
  surfaceAmp: 7,
  surfaceScale: 70,
  thicknessMin: 200,
  thicknessMax: 240,
  edgeTaper: 40,
  gaps: [
    { x: 0, w: 16 },
    { x: 1184, w: 16 },
  ],
  islands: [
    { x: 470, y: 300, w: 70, h: 12 },
    { x: 290, y: 292, w: 50, h: 12 },
    { x: 618, y: 262, w: 46, h: 12 },
    { x: 380, y: 196, w: 44, h: 10 },
  ],
  pillars: [{ x: 640, w: 10, top: 330 }],
  caves: [{ x: 300, y: 386, rx: 30, ry: 10 }],
  rockDensity: 0.55,
  spawns: [150, 1000, 860],
};

/** はじめ向け（高低差の少ない）ステージと、それ以外 */
export const EASY_STAGES = STAGES.filter((s) => s.tier === 'easy');
export const NORMAL_STAGES = STAGES.filter((s) => s.tier !== 'easy');

export function getStage(id: string): StageDef {
  if (id === BOSS_STAGE.id) return BOSS_STAGE;
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

/**
 * 戦場の横幅の倍率。敵が遠いと狙うのがつらいので、どのモードも狭め（DECISIONS 240。前はターン制 1〜1.25 倍・リアルタイム 0.85〜1 倍）。
 * ターン制・セミリアルタイム：3体以下 0.85 倍・4体以上 1 倍。リアルタイム：全員が同時に動くのでさらに狭く 0.75 倍・0.85 倍（DECISIONS 214）
 */
export function battleStageScale(units: number, realtime: boolean): number {
  if (realtime) return units > 3 ? 0.85 : 0.75;
  return units > 3 ? 1 : 0.85;
}

/**
 * ステージを横方向に k 倍に引き伸ばす（チーム戦・混戦用の広いフィールド）。
 * 地形の設計（折れ線・谷・橋・屋根・岩柱・えぐれ）は相対位置を保ったまま広がる。
 */
export function scaleStage(stage: StageDef, k: number): StageDef {
  if (k === 1) return stage;
  const sx = (x: number) => Math.round(x * k);
  return {
    ...stage,
    width: sx(stage.width),
    profile: stage.profile?.map(([x, y]) => [sx(x), y] as [number, number]),
    surfaceScale: stage.surfaceScale * k,
    edgeTaper: stage.edgeTaper * k,
    gaps: stage.gaps.map((g) => ({ x: sx(g.x), w: g.w })),
    islands: stage.islands.map((i) => ({ ...i, x: sx(i.x + i.w / 2) - Math.round(i.w / 2) })),
    slabs: stage.slabs?.map((s) => (s.material === 'wood' ? { ...s, x: sx(s.x + s.w / 2) - Math.round(s.w / 2) } : { ...s, x: sx(s.x), w: Math.round(s.w * k) })),
    pillars: stage.pillars?.map((p) => ({ ...p, x: sx(p.x) })),
    caves: stage.caves?.map((c) => ({ ...c, x: sx(c.x) })),
    spawns: stage.spawns.map(sx),
  };
}
