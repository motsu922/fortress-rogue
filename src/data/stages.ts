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
  /** 岩柱：top（上端y）から地面まで。直射を防ぐ遮蔽物。地形破壊弾でないと壊しにくい */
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
    description: '中央の裂け目に木の橋。左の高台には岩の屋根、右には岩柱の遮蔽。',
    width: 1200,
    height: 440,
    terrainSeed: 1201,
    surfaceBase: 270,
    profile: [
      [0, 238],
      [200, 232],
      [330, 256],
      [470, 276],
      [575, 290],
      [631, 290],
      [720, 268],
      [830, 250],
      [960, 250],
      [1090, 232],
      [1200, 236],
    ],
    surfaceAmp: 12,
    surfaceScale: 90,
    thicknessMin: 60,
    thicknessMax: 120,
    edgeTaper: 70,
    gaps: [{ x: 575, w: 56 }],
    islands: [{ x: 583, y: 176, w: 40, h: 14 }],
    slabs: [
      { x: 548, y: 287, w: 110, h: 5, material: 'wood' },
      { x: 268, y: 206, w: 74, h: 7, material: 'rock' },
    ],
    pillars: [
      { x: 268, w: 7, top: 206 },
      { x: 858, w: 9, top: 214 },
    ],
    rockDensity: 0.3,
    spawns: [150, 1040, 920],
  },
  {
    id: 'sky',
    name: '浮遊島の遺跡',
    nameEn: 'SKY RUINS',
    theme: 'skyRuins',
    description: '3つの浮島。中央の神殿は屋根の上が高台、下が避難所。島の間は細い橋。',
    width: 1200,
    height: 440,
    terrainSeed: 777,
    surfaceBase: 260,
    profile: [
      [0, 272],
      [330, 266],
      [400, 262],
      [500, 236],
      [600, 222],
      [700, 236],
      [800, 262],
      [870, 286],
      [1200, 290],
    ],
    surfaceAmp: 14,
    surfaceScale: 110,
    thicknessMin: 36,
    thicknessMax: 80,
    edgeTaper: 80,
    gaps: [
      { x: 0, w: 36 },
      { x: 330, w: 70 },
      { x: 800, w: 70 },
      { x: 1164, w: 36 },
    ],
    islands: [
      { x: 343, y: 168, w: 46, h: 14 },
      { x: 812, y: 160, w: 46, h: 14 },
    ],
    slabs: [
      { x: 524, y: 172, w: 156, h: 7, material: 'rock' },
      { x: 318, y: 272, w: 94, h: 4, material: 'wood' },
      { x: 788, y: 276, w: 94, h: 4, material: 'wood' },
    ],
    pillars: [
      { x: 526, w: 8, top: 172 },
      { x: 670, w: 8, top: 172 },
    ],
    rockDensity: 0.2,
    spawns: [180, 1010, 600],
  },
  {
    id: 'highland',
    name: '黄昏の高原',
    nameEn: 'TWILIGHT HIGHLAND',
    theme: 'twilightHighland',
    description: '起伏の激しい丘陵。谷の塹壕と斜面のえぐれに身を隠し、山頂の石碑を挟んで撃ち合う。',
    width: 1200,
    height: 440,
    terrainSeed: 4242,
    surfaceBase: 250,
    profile: [
      [0, 250],
      [150, 240],
      [270, 282],
      [360, 304],
      [460, 254],
      [600, 208],
      [740, 254],
      [840, 304],
      [940, 280],
      [1050, 240],
      [1200, 250],
    ],
    surfaceAmp: 14,
    surfaceScale: 120,
    thicknessMin: 80,
    thicknessMax: 150,
    edgeTaper: 60,
    gaps: [
      { x: 0, w: 24 },
      { x: 1176, w: 24 },
    ],
    islands: [],
    pillars: [{ x: 595, w: 12, top: 176 }],
    // 丘の両斜面に、谷側へ口を開けたえぐれ（上からの弾を防ぐ張り出し）
    caves: [
      { x: 505, y: 256, rx: 34, ry: 14 },
      { x: 695, y: 256, rx: 34, ry: 14 },
    ],
    rockDensity: 0.45,
    spawns: [170, 1030, 600],
  },
  {
    id: 'fortress',
    name: '断崖の要塞',
    nameEn: 'CLIFF FORTRESS',
    theme: 'sunsetCanyon',
    description: '低地から断崖上の要塞を攻める段差の戦場。胸壁・砲座の屋根・崖下のトンネル・奈落の堀。',
    width: 1200,
    height: 440,
    terrainSeed: 9090,
    surfaceBase: 260,
    profile: [
      [0, 300],
      [230, 298],
      [300, 286],
      [420, 288],
      [470, 284],
      [534, 262],
      [600, 250],
      [640, 206],
      [760, 200],
      [1200, 198],
    ],
    surfaceAmp: 6,
    surfaceScale: 80,
    thicknessMin: 80,
    thicknessMax: 140,
    edgeTaper: 50,
    gaps: [
      { x: 0, w: 20 },
      { x: 476, w: 30 },
      { x: 1180, w: 20 },
    ],
    islands: [{ x: 300, y: 176, w: 64, h: 14 }],
    slabs: [
      { x: 930, y: 152, w: 96, h: 7, material: 'rock' },
      { x: 466, y: 282, w: 50, h: 5, material: 'wood' },
    ],
    pillars: [
      { x: 720, w: 9, top: 176 },
      { x: 1019, w: 7, top: 152 },
    ],
    caves: [{ x: 616, y: 240, rx: 34, ry: 11 }],
    rockDensity: 0.4,
    spawns: [140, 1060, 840],
  },
];

export function getStage(id: string): StageDef {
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
