/**
 * 外部の画像素材（スプライトシート）の定義と登録。
 * `public/sprites/manifest.json` に書かれた PNG を起動時に読み込み、あればコード描画のドット絵の代わりに使う。
 * 書式は docs/SPRITE_SPEC.md を参照。素材が無い職業・モンスターは従来どおりコードで描いた絵で動く。
 */
import { UNIT_SCALE_NORM } from './unitHeights';

/**
 * アニメーションの種類（参考シートの並び：待機・移動・照準/構え・射撃/発動・被弾・撃破）と、
 * アクション用の動き（DECISIONS 718：回避・溜め・被弾ののけぞり・決めポーズ）。
 */
export type BaseAnimName = 'idle' | 'walk' | 'aim' | 'attack' | 'hit' | 'death' | 'cast';
export type ActionAnimName = 'dodge' | 'charge' | 'flinch' | 'pose' | 'skill1' | 'skill2';
export type AnimName = BaseAnimName | ActionAnimName;
export const ANIM_NAMES: BaseAnimName[] = ['idle', 'walk', 'aim', 'attack', 'hit', 'death', 'cast'];
export const ACTION_ANIM_NAMES: ActionAnimName[] = ['dodge', 'charge', 'flinch', 'pose', 'skill1', 'skill2'];
/**
 * アクション用の動きが無いキャラ（魔物・まだ作っていない英雄）は、近い動きで代用する。
 * 技ごとの動き（skill1・skill2。DECISIONS 721）→大技。回避→移動、溜め→構え、のけぞり→被弾、決めポーズ→待機。どれも繰り返さず最後のコマで止める（決めポーズの代わりの待機は繰り返す）。
 */
export const ACTION_FALLBACK: Record<ActionAnimName, BaseAnimName> = { dodge: 'walk', charge: 'aim', flinch: 'hit', pose: 'idle', skill1: 'cast', skill2: 'cast' };

export interface AnimDef {
  /** シートの何行目か（0始まり）。start が無いときは row × 横のマス数 が1コマ目 */
  row: number;
  /**
   * 1コマ目のシート内の通し番号（任意）。空きマスを詰めたシート（tools/sprites/repack_sheets.py。DECISIONS 682）は
   * 動作が行の途中から始まるので、こちらを書く。あれば row より優先する。
   */
  start?: number;
  /** コマ数 */
  frames: number;
  /** 1秒あたりのコマ数 */
  fps: number;
  /** 繰り返すか（false なら最後のコマで止まる） */
  loop?: boolean;
}

/** 既定の行構成：待機4（ループ）・移動4・構え4・発動8・被弾3・撃破4 */
export const DEFAULT_ANIMS: Record<BaseAnimName, AnimDef> = {
  idle: { row: 0, frames: 4, fps: 6, loop: true },
  walk: { row: 1, frames: 4, fps: 10, loop: true },
  aim: { row: 2, frames: 4, fps: 10, loop: false },
  attack: { row: 3, frames: 8, fps: 18, loop: false },
  hit: { row: 4, frames: 3, fps: 12, loop: false },
  death: { row: 5, frames: 4, fps: 8, loop: false },
  /** 特殊（任意）：基本攻撃以外のわざを使うときの動作。manifest に書いたときだけ使う */
  cast: { row: 6, frames: 0, fps: 14, loop: false },
};
/** アクション用の動きの既定（manifest に書いたキャラだけが持つ。無ければ ACTION_FALLBACK の動きを使う） */
export const ACTION_ANIM_DEFAULTS: Record<ActionAnimName, Omit<AnimDef, 'row'>> = {
  dodge: { frames: 0, fps: 18, loop: false },
  charge: { frames: 0, fps: 12, loop: false },
  flinch: { frames: 0, fps: 14, loop: false },
  pose: { frames: 0, fps: 12, loop: false },
  skill1: { frames: 0, fps: 14, loop: false },
  skill2: { frames: 0, fps: 14, loop: false },
};

/**
 * manifest の animations から、ある動きの定義を返す。アクション用の動きが無いときは代わりの動きの定義
 * （見下ろし戦闘など、LoadedSheet を通さずに manifest を直接読む所から使う）。
 */
export function animDefOf(animations: Partial<Record<AnimName, AnimDef>> | undefined, anim: AnimName): AnimDef | undefined {
  const a = animations?.[anim];
  if (a && a.frames > 0) return a;
  if (anim in ACTION_FALLBACK) return animations?.[ACTION_FALLBACK[anim as ActionAnimName]];
  return a;
}
/** そのキャラがアクション用の動きの絵を持っているか */
export function hasActionAnim(animations: Partial<Record<AnimName, AnimDef>> | undefined, anim: ActionAnimName): boolean {
  return (animations?.[anim]?.frames ?? 0) > 0;
}

export interface SheetDef {
  /** sprites/ からの相対パス */
  file: string;
  frameWidth: number;
  frameHeight: number;
  /** 1コマの何割の高さに足元があるか（上端0〜下端1、既定1） */
  anchorY?: number;
  /** 表示倍率（戦闘座標）。省略時は当たり判定の高さの1.6倍に合わせる */
  scale?: number;
  /** アニメーションの行構成（省略した動作は既定値） */
  animations?: Partial<Record<AnimName, AnimDef>>;
  /** 色の掛け合わせ（別の職業の絵を流用するときの色違い。既定は白＝そのまま） */
  tint?: number;
  /** 手持ち武器を別レイヤーで重ねて照準の角度に回すか（既定 false：武器は絵に含める） */
  weaponLayer?: boolean;
}

export interface SpriteManifest {
  /** 職業・モンスターID → シート */
  units?: Record<string, SheetDef>;
  /** 装備ごとの見た目違い：職業ID → 装備ID → シート */
  skins?: Record<string, Record<string, SheetDef>>;
  /** 着弾エフェクト：fire / dirt / magic / ice / poison / holy → 横一列のシート */
  effects?: Record<string, EffectDef>;
  /** 弾の画像：弾の種類（arrow, bullet, potion, orb …）→ 画像 */
  projectiles?: Record<string, { file: string; scale?: number }>;
  /** 使い魔（からくり）のシート：種類（cannon・soldier・knight）→ 6行（出る・待機・構える・撃つ・やられ・壊れる。DECISIONS 265） */
  familiars?: Record<string, FamiliarDef>;
  /** 使い魔の弾（横一列、回るコマ） */
  familiarShot?: { file: string; frameWidth: number; frameHeight: number; frames: number; fps: number; scale: number };
}

export type FamiliarAnim = 'appear' | 'idle' | 'aim' | 'shoot' | 'hit' | 'break';
export interface FamiliarDef {
  file: string;
  frameWidth: number;
  frameHeight: number;
  scale: number;
  animations: Record<FamiliarAnim, { row: number; frames: number; fps: number }>;
}

/** 読み込んだ使い魔のシート（テクスチャキーと、1行のコマ数） */
const familiars = new Map<string, { key: string; def: FamiliarDef; cols: number }>();
export function registerFamiliar(kind: string, key: string, def: FamiliarDef, textureWidth: number) {
  familiars.set(kind, { key, def, cols: Math.max(1, Math.floor(textureWidth / def.frameWidth)) });
}
/** 使い魔の絵。無ければ null（コード描画） */
export function familiarSheet(kind: string) {
  return familiars.get(kind) ?? null;
}
/**
 * 使い魔のシートも起動時には読まず、使い魔を呼べる者がいる戦闘で読む（DECISIONS 682）。
 * manifest の定義だけ覚えておき、読み込み・捨てるのは sheetLoader.ts（requestFamiliars / releaseFamiliars）。
 */
const deferredFamiliars = new Map<string, FamiliarDef>();
export function deferFamiliar(kind: string, def: FamiliarDef) {
  deferredFamiliars.set(kind, def);
}
/** まだ読み込んでいない使い魔のシートの定義。読み込み済み・知らない種類は null */
export function pendingFamiliar(kind: string): FamiliarDef | null {
  return familiars.has(kind) ? null : (deferredFamiliars.get(kind) ?? null);
}
/** いま読み込まれている使い魔の種類 */
export function loadedFamiliarKinds(): string[] {
  return [...familiars.keys()];
}
export function unregisterFamiliar(kind: string) {
  familiars.delete(kind);
}
/** 使い魔の動きのアニメーションキー */
export const familiarAnimKey = (kind: string, a: FamiliarAnim) => `fam_${kind}_${a}`;

export interface EffectDef {
  file: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  fps: number;
  /** 着弾点の縦位置（0=上端, 1=下端）。地面から立ち上がるものは絵の下端 */
  anchorY: number;
  /** いちばん大きいコマの絵の幅（爆発の大きさに合わせる基準） */
  contentWidth: number;
  ground?: boolean;
}

const effects = new Map<string, { key: string; def: EffectDef }>();

export function effectLoads(m: SpriteManifest | null | undefined): { key: string; name: string; def: EffectDef }[] {
  return Object.entries(m?.effects ?? {})
    .filter(([, d]) => d && typeof d.file === 'string' && d.frameWidth > 0 && d.frameHeight > 0 && d.frames > 0)
    .map(([name, def]) => ({ key: `fx_sheet_${name}`, name, def }));
}
export function registerEffect(name: string, key: string, def: EffectDef) {
  effects.set(name, { key, def });
}
/** 着弾エフェクトの画像素材。無ければ null（コード描画のエフェクトだけ） */
export function effectSheet(name: string) {
  return effects.get(name) ?? null;
}

export interface LoadedSheet {
  key: string;
  def: SheetDef;
  anims: Record<AnimName, AnimDef>;
  /** シートの横のコマ数（テクスチャの幅 / frameWidth） */
  cols: number;
}

const sheets = new Map<string, LoadedSheet>();
const projectiles = new Map<string, { key: string; scale: number }>();

/** 読み込み対象の一覧（ローダーに渡す）。不正な項目は捨てる */
export function sheetLoads(m: SpriteManifest | null | undefined): { key: string; file: string; frameWidth: number; frameHeight: number; lookup: string; def: SheetDef }[] {
  const out: { key: string; file: string; frameWidth: number; frameHeight: number; lookup: string; def: SheetDef }[] = [];
  if (!m || typeof m !== 'object') return out;
  const ok = (d: SheetDef | undefined): d is SheetDef => !!d && typeof d.file === 'string' && d.frameWidth > 0 && d.frameHeight > 0;
  for (const [unit, d] of Object.entries(m.units ?? {})) if (ok(d)) out.push({ key: `sheet_${unit}`, file: d.file, frameWidth: d.frameWidth, frameHeight: d.frameHeight, lookup: unit, def: d });
  for (const [unit, bySkin] of Object.entries(m.skins ?? {}))
    for (const [skin, d] of Object.entries(bySkin ?? {})) if (ok(d)) out.push({ key: `sheet_${unit}@${skin}`, file: d.file, frameWidth: d.frameWidth, frameHeight: d.frameHeight, lookup: `${unit}@${skin}`, def: d });
  return out;
}

export function projectileLoads(m: SpriteManifest | null | undefined): { key: string; file: string; style: string; scale: number }[] {
  if (!m?.projectiles) return [];
  return Object.entries(m.projectiles)
    .filter(([, p]) => p && typeof p.file === 'string')
    .map(([style, p]) => ({ key: `ext_proj_${style}`, file: p.file, style, scale: p.scale ?? 0.5 }));
}

/**
 * 英雄ごとの表示倍率の補正。顔の大きさ（両目の間隔）を全員でそろえる（DECISIONS 281。
 * 以前は身長でそろえていた：277）。表に無い者（魔物など）は 1。
 */
export function heightNorm(lookup: string): number {
  return UNIT_SCALE_NORM[lookup.split('@')[0]] ?? 1;
}

/**
 * 狙っている間に止めるコマ（構えの行の何コマ目まで再生するか）。
 * 構えの行の最後のコマが、もう斬っている・撃っている絵になっている者だけ、その手前の構えで止める
 * （有輝さん「狙ってる時に、もう剣を振りかざしてるアニメーションになってて、なんかちょっとおかしい」DECISIONS 663）。
 * 素材を取り込み直すと manifest の値は戻るので、manifest ではなくここで上書きする。
 */
export const AIM_HOLD_FRAMES: Record<string, number> = {
  guardian: 2, // アルト：最後のコマが剣の振り抜き（斬撃の弧つき）
  gambler: 2, // 斬撃の白い筋
  acrobat: 2, // 宙返りで飛びかかっている
  hood_sword: 2, // 突きの姿勢
  crimson_sword: 2, // 剣を頭の後ろへ振りかざす
  baldo: 2, // 剣を高く振りかざす
  olga: 2, // 雷を放っている
  vulcan: 2, // 魔法の弾を放っている
  dusk_mage: 2, // 杖の先で炸裂
  moon_witch: 2, // 杖の先で炸裂
  star_princess: 2, // 大きな星の炸裂
  life_mage: 2, // 火の玉が杖を離れている
  dragonblood_shaman: 2, // 火の玉が杖を離れている
  gold_alchemist: 2, // 光の粒を投げている
  firework_maker: 2, // 発射の火花
  quick_gunner: 2, // 銃口の火花
  dragon: 2, // 火を吐いている
  orc_warrior: 2, // 斧を振りかぶる
  cyclops: 2, // 棍棒を振りかぶる
};

export function registerSheet(lookup: string, key: string, rawDef: SheetDef, textureWidth: number) {
  const k = heightNorm(lookup);
  const def = k === 1 ? rawDef : { ...rawDef, scale: (rawDef.scale ?? 0.5) * k };
  const base = { ...DEFAULT_ANIMS };
  for (const n of ANIM_NAMES) if (def.animations?.[n]) base[n] = { ...DEFAULT_ANIMS[n], ...def.animations[n] };
  const hold = AIM_HOLD_FRAMES[lookup.split('@')[0]];
  if (hold && base.aim.frames > hold) base.aim = { ...base.aim, frames: hold };
  const anims = { ...base } as Record<AnimName, AnimDef>;
  for (const n of ACTION_ANIM_NAMES) {
    const a = def.animations?.[n];
    // 絵が無い動きは代わりの動きをそのまま使う（決めポーズ→待機は繰り返し、ほかは最後のコマで止める）
    anims[n] = a && a.frames > 0 ? { ...ACTION_ANIM_DEFAULTS[n], ...a } : { ...base[ACTION_FALLBACK[n]], loop: n === 'pose' ? base.idle.loop : false };
  }
  sheets.set(lookup, { key, def, anims, cols: Math.max(1, Math.floor(textureWidth / def.frameWidth)) });
}

export function registerProjectile(style: string, key: string, scale: number) {
  projectiles.set(style, { key, scale });
}

/** そのユニット（装備込み）の画像素材。無ければ null（コード描画を使う） */
export function sheetFor(unitId: string, skinId?: string | null): LoadedSheet | null {
  return (skinId ? sheets.get(`${unitId}@${skinId}`) : undefined) ?? sheets.get(unitId) ?? null;
}

/** 弾の画像素材。無ければ null */
export function projectileImage(style: string): { key: string; scale: number } | null {
  return projectiles.get(style) ?? null;
}

/** その動作の1コマ目のシート内の通し番号（start があればそれ、無ければ row × 横のマス数。DECISIONS 682） */
export function animStart(sheet: LoadedSheet, anim: AnimName): number {
  const a = sheet.anims[anim];
  return a.start ?? a.row * sheet.cols;
}

/** アニメーションの経過時間 → コマ番号（シート内の通し番号） */
export function frameAt(sheet: LoadedSheet, anim: AnimName, t: number): { index: number; done: boolean } {
  const a = sheet.anims[anim];
  const n = Math.max(1, a.frames);
  const raw = Math.floor(t * a.fps);
  const done = !a.loop && raw >= n;
  const f = a.loop ? raw % n : Math.min(n - 1, raw);
  return { index: animStart(sheet, anim) + f, done };
}

/**
 * 必要になるまで読み込まないシート（魔物。DECISIONS 493）。起動時に全部読むと画像のメモリが重いので、
 * 戦闘の前・その魔物を表示する画面で読み、次の戦闘の前に要らない物を捨てる。
 */
export type SheetLoad = ReturnType<typeof sheetLoads>[number];
const deferred = new Map<string, SheetLoad>();
export function deferSheet(l: SheetLoad) {
  deferred.set(l.lookup, l);
}
/** まだ読み込んでいない、後から読むシート。読み込み済み・後回しでないものは null */
export function pendingSheet(lookup: string): SheetLoad | null {
  return sheets.has(lookup) ? null : (deferred.get(lookup) ?? null);
}
/** 後から読むシートのうち、いま読み込まれているもの */
export function loadedDeferredSheets(): SheetLoad[] {
  return [...deferred.values()].filter((l) => sheets.has(l.lookup));
}
export function unregisterSheet(lookup: string) {
  sheets.delete(lookup);
}

/** テスト用：登録を消す */
export function clearSheets() {
  deferred.clear();
  deferredFamiliars.clear();
  familiars.clear();
  sheets.clear();
  projectiles.clear();
  effects.clear();
}
