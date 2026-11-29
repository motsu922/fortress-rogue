export type BackgroundThemeId = 'sunsetCanyon' | 'skyRuins' | 'twilightHighland';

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
    description: '高さの違う3つの浮島。中央の高い島の神殿は、屋根の上が最高地点、下が避難所。島の間には足場の小島。',
    width: 1200,
    height: 600,
    terrainSeed: 777,
    surfaceBase: 300,
    profile: [
      [0, 386],
      [330, 372],
      [400, 252],
      [500, 222],
      [600, 206],
      [700, 222],
      [800, 252],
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
      { x: 560, y: 92, w: 84, h: 14 },
      { x: 222, y: 262, w: 46, h: 12 },
      { x: 930, y: 222, w: 46, h: 12 },
      { x: 120, y: 150, w: 42, h: 10 },
      { x: 1040, y: 130, w: 42, h: 10 },
    ],
    slabs: [{ x: 524, y: 156, w: 156, h: 7, material: 'rock' }],
    pillars: [
      { x: 526, w: 8, top: 156 },
      { x: 670, w: 8, top: 156 },
    ],
    rockDensity: 0.2,
    spawns: [180, 1010, 600],
  },
  {
    id: 'highland',
    name: '黄昏の高原',
    nameEn: 'TWILIGHT HIGHLAND',
    theme: 'twilightHighland',
    description: '中央にそびえる大きな山と両側の台地、深い谷の上に浮かぶ小島。山腹のえぐれに隠れ、山頂の石碑を奪い合う。',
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
      [360, 462],
      [460, 360],
      [540, 262],
      [600, 202],
      [660, 262],
      [740, 360],
      [840, 462],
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
      { x: 418, y: 206, w: 44, h: 10 },
      { x: 738, y: 206, w: 44, h: 10 },
    ],
    pillars: [{ x: 595, w: 12, top: 170 }],
    // 山の両斜面に、谷側へ口を開けたえぐれ（上からの弾を防ぐ張り出し）
    caves: [
      { x: 505, y: 318, rx: 34, ry: 14 },
      { x: 695, y: 318, rx: 34, ry: 14 },
    ],
    rockDensity: 0.45,
    spawns: [170, 1030, 600],
  },
  {
    id: 'fortress',
    name: '断崖の要塞',
    nameEn: 'CLIFF FORTRESS',
    theme: 'sunsetCanyon',
    description: '低地から高さ250の断崖上の要塞を攻める。胸壁・見張り台の屋根・崖下のトンネル・奈落の堀。',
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
      [640, 252],
      [700, 226],
      [1200, 222],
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
      { x: 760, y: 132, w: 40, h: 10 },
    ],
    slabs: [
      { x: 930, y: 172, w: 96, h: 7, material: 'rock' },
      { x: 466, y: 444, w: 50, h: 5, material: 'wood' },
    ],
    pillars: [
      { x: 720, w: 9, top: 198 },
      { x: 1019, w: 7, top: 172 },
    ],
    caves: [{ x: 624, y: 368, rx: 34, ry: 12 }],
    rockDensity: 0.4,
    spawns: [140, 1060, 840],
  },
];

/** ボス戦の舞台：魔物の巣（ボスの立つ右側は分厚い岩盤の台地。ランダム選択には含めない） */
export const BOSS_STAGE: StageDef = {
  id: 'lair',
  name: '魔物の巣',
  nameEn: 'MONSTER LAIR',
  theme: 'sunsetCanyon',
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

export function getStage(id: string): StageDef {
  if (id === BOSS_STAGE.id) return BOSS_STAGE;
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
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
