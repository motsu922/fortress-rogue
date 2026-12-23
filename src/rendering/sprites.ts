import { chapterSheet } from './chapterBoss';
import Phaser from 'phaser';
import { PILOT_LIST } from '../data/pilots';
import type { ItemIconDef } from '../data/pilots';
import { TANKS, UNIT_LIST, UNIT_SIZE } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';
import { drawDowned, drawProjectile, drawRaider, drawUnit, drawWeapon, RES, weaponOriginX } from './characters';
import { animStart, frameAt, pendingSheet, sheetFor } from './spriteSheets';
import { requestSheets } from './sheetLoader';
import { OUTLINE, TEAM_PALETTES } from './palette';
import type { TeamPalette } from './palette';

/** キャラクター画像の表示倍率（高解像度で描いたものを戦闘座標に合わせる） */
export const UNIT_SCALE = 1 / RES;
/** 一覧・ガチャ演出での表示倍率（キャラクターの拡大分を打ち消し、従来の大きさで見せる） */
export const PORTRAIT_SCALE = UNIT_SCALE / UNIT_SIZE;
/**
 * 一覧・HUD用のキャラクター画像。画像素材（スプライトシート）があれば待機の1コマ目、無ければコード描画の絵。
 * procScale はコード描画の絵に使う倍率（素材のときは同じ高さに見えるよう換算する）。
 */
export function unitImage(scene: Phaser.Scene, x: number, y: number, id: TankId, team: number, procScale: number, stage?: string): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, sheetFor(id)?.key ?? tankTextureKey(id, team, 0)).setOrigin(0.5, 1).setScale(procScale);
  setUnitTexture(img, id, team, procScale, stage);
  return img;
}
/** ホームと編成用。攻撃は一度だけ、その後は本人の待機モーションを繰り返す。 */
export function menuHero(scene: Phaser.Scene, x: number, y: number, id: TankId, size: number, attack: boolean | (() => void) = false) {
  const img = unitImage(scene, x, y, id, 0, size * PORTRAIT_SCALE);
  const play = () => {
    const sheet = sheetFor(id);
    if (!img.active || !sheet || img.texture.key !== sheet.key) return;
    const shot = sheet.anims.attack;
    const intro = attack && shot.frames > 1 ? shot.frames / shot.fps : 0;
    const start = scene.time.now;
    let frame = -1, cycle = -1;
    const update = () => {
      const elapsed = (scene.time.now - start) / 1000;
      const drill = typeof attack === 'function';
      const period = intro + 2.4;
      const phase = elapsed + x / 600;
      const time = drill ? phase % period : elapsed;
      if (drill && time >= intro * .55 && cycle !== Math.floor(phase / period)) {
        cycle = Math.floor(phase / period);
        attack();
      }
      const { index } = time < intro ? frameAt(sheet, 'attack', time) : frameAt(sheet, 'idle', time - intro);
      if (frame !== index) {
        frame = index;
        img.setFrame(index);
      }
    };
    scene.events.on(Phaser.Scenes.Events.UPDATE, update);
    img.once('destroy', () => scene.events.off(Phaser.Scenes.Events.UPDATE, update));
  };
  if (pendingSheet(id)) requestSheets(scene, [id], play);
  else play();
  return img;
}

/** 既存の画像の見た目をそのユニットに差し替える */
export function setUnitTexture(img: Phaser.GameObjects.Image, id: TankId, team: number, procScale = UNIT_SCALE, stage?: string) {
  void team;
  const sh = chapterSheet(id, stage) ?? sheetFor(id);
  if (sh) {
    // 画像素材は陣営の色違いを持たない（必要なら別シートを用意する）
    img.setTexture(sh.key, animStart(sh, 'idle')).setOrigin(0.5, sh.def.anchorY ?? 1);
    // 戦闘と同じ比率（コード描画の倍率 UNIT_SCALE に対する、シートの表示倍率）で表示する
    img.setScale((procScale * (sh.def.scale ?? UNIT_SCALE)) / UNIT_SCALE);
    if (sh.def.tint !== undefined) img.setTint(sh.def.tint);
  } else {
    img.setTexture(tankTextureKey(id, team, 0)).setOrigin(0.5, 1).setScale(procScale);
    // 後から読む魔物のシート（DECISIONS 493）：読み終わったら、まだ画面にあれば差し替える
    // 呼んだ側が付けた色（図鑑の未発見の黒など）は残す
    if (pendingSheet(id) && img.scene)
      requestSheets(img.scene, [id], () => {
        if (!img.active || !sheetFor(id)) return;
        const tint = img.isTinted ? img.tintTopLeft : null;
        setUnitTexture(img, id, team, procScale);
        if (tint !== null) img.setTint(tint);
      });
  }
  return img;
}
const visibleBoxes = new Map<string, { l: number; r: number; t: number } | null>();
/** 今のコマの絵のある範囲（コマの左上からのドット数）。読めなければ null */
function visibleBox(img: Phaser.GameObjects.Image) {
  const fr = img.frame;
  const id = `${img.texture.key}#${fr.name}`;
  if (visibleBoxes.has(id)) return visibleBoxes.get(id)!;
  let box: { l: number; r: number; t: number } | null = null;
  const src = fr.source.image as CanvasImageSource | undefined;
  const w = fr.cutWidth, h = fr.cutHeight;
  if (src && w > 0 && h > 0 && typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(src, fr.cutX, fr.cutY, w, h, 0, 0, w, h);
      const a = ctx.getImageData(0, 0, w, h).data;
      let l = w, r = -1, t = h;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (a[(y * w + x) * 4 + 3] > 0) {
            if (x < l) l = x;
            if (x > r) r = x;
            if (y < t) t = y;
          }
      if (r >= 0) box = { l, r: r + 1, t };
    }
  }
  visibleBoxes.set(id, box);
  return box;
}
/**
 * カードの絵の枠（left〜right、上は top まで）に体が収まるようにする。
 * 体の見えている範囲を台座の中心にそろえ（足元のずれは maxShift まで）、それでもはみ出す分は横にずらし、入らなければ縮める。
 * 待機の1コマ目で測る（マントや翼で左右に広い絵がカードの端や装備欄にはみ出さないように）。
 */
export function fitHeroInBox(img: Phaser.GameObjects.Image, left: number, right: number, top: number, maxShift = 28) {
  const box = visibleBox(img);
  if (!box) return img;
  const fw = img.frame.width, fh = img.frame.height;
  const ox = img.originX * fw, oy = img.originY * fh;
  const span = (box.r - box.l), height = oy - box.t;
  const k = Math.min(1, (right - left) / (span * img.scaleX), (img.y - top) / (height * img.scaleY));
  if (k < 1) img.setScale(img.scaleX * k, img.scaleY * k);
  // 体の見えている範囲の真ん中を台座の中心（元の x）にそろえる。足元のずれは台座の半径の半分まで
  const shift = (ox - (box.l + box.r) / 2) * img.scaleX;
  img.x += Math.max(-maxShift, Math.min(maxShift, shift));
  const l = img.x + (box.l - ox) * img.scaleX, r = img.x + (box.r - ox) * img.scaleX;
  if (l < left) img.x += left - l;
  else if (r > right) img.x -= r - right;
  return img;
}
/** キャラクター画像を枠（maxW×maxH）に収まる倍率で表示する（キャンバスの余白分を見込んで少し大きめ） */
export function fitIcon(img: { frame: { width: number; height: number }; setScale(s: number): unknown }, maxW: number, maxH: number) {
  img.setScale(Math.min(UNIT_SCALE, (maxW * 1.35) / img.frame.width, (maxH * 1.2) / img.frame.height));
}
/** 手持ち武器の回転中心（手の位置）の X 原点 */
export function weaponOrigin(def: TankDef) {
  return weaponOriginX(def);
}

/** 小さなドット描画ヘルパー（アンチエイリアス無し） */
class PixelCanvas {
  readonly w: number;
  readonly h: number;
  readonly px: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string | null) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
  }
  /** 角を1px落とした矩形 */
  round(x: number, y: number, w: number, h: number, c: string) {
    this.rect(x + 1, y, w - 2, h, c);
    this.rect(x, y + 1, w, h - 2, c);
  }
  hline(x0: number, x1: number, y: number, c: string) {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  /** 透明ピクセルのうち不透明に隣接するものを輪郭色で塗る */
  outline(c = OUTLINE) {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
      }
    for (const i of add) this.px[i] = c;
  }
  map(fn: (c: string) => string) {
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) this.px[i] = fn(this.px[i]!);
  }
  toCanvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    return cv;
  }
}


export function tankTextureKey(id: TankId, team: number, frame: number | 'wreck') {
  const key = `tank_${id}_${team}_${frame}`;
  const tm = lazyTextures;
  if (tm && !tm.exists(key) && TANKS[id]) {
    const pal = team === 0 && TANKS[id].palette ? TANKS[id].palette : TEAM_PALETTES[team];
    const art = frame === 'wreck' ? drawDowned(id, pal) : drawUnit(id, pal, frame === 1 ? 1 : 0);
    tm.addCanvas(key, art.toCanvas());
  }
  return key;
}
export function barrelTextureKey(id: TankId, team: number) {
  const key = `barrel_${id}_${team}`;
  const tm = lazyTextures;
  if (tm && !tm.exists(key) && TANKS[id]) {
    const pal = team === 0 && TANKS[id].palette ? TANKS[id].palette : TEAM_PALETTES[team];
    tm.addCanvas(key, drawWeapon(TANKS[id], pal).toCanvas());
  }
  return key;
}

/** 素材のないときだけ、必要な陣営の1コマを作る（DECISIONS 493・523）。 */
let lazyTextures: Phaser.Textures.TextureManager | null = null;
export function installLazyUnitTextures(tm: Phaser.Textures.TextureManager): void {
  lazyTextures = tm;
}
function unitTextures(def: TankDef): GeneratedTexture[] {
  const out: GeneratedTexture[] = [];
  const id = def.id;
  const palettes: TeamPalette[] = def.palette ? [def.palette, TEAM_PALETTES[1], TEAM_PALETTES[2]] : TEAM_PALETTES;
  palettes.forEach((pal, team) => {
    for (const frame of [0, 1] as const) out.push({ key: `tank_${id}_${team}_${frame}`, canvas: drawUnit(id, pal, frame).toCanvas() });
    out.push({ key: `tank_${id}_${team}_wreck`, canvas: drawDowned(id, pal).toCanvas() });
    out.push({ key: `barrel_${id}_${team}`, canvas: drawWeapon(def, pal).toCanvas() });
  });
  return out;
}

export interface GeneratedTexture {
  key: string;
  canvas: HTMLCanvasElement;
}

/** キャラクター・モンスター（チーム色 × 歩行2フレーム＋戦闘不能）と手持ち武器のテクスチャ（RES倍の解像度）。全員分（テスト・道具用。ゲームでは必要なコマだけ） */
export function generateTankTextures(): GeneratedTexture[] {
  return UNIT_LIST.flatMap((def) => unitTextures(def));
}

export const PORTRAIT_SIZE = 32;
export function pilotTextureKey(id: string) {
  return `pilot_${id}`;
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${((1 << 24) | (cl((n >> 16) & 255) << 16) | (cl((n >> 8) & 255) << 8) | cl(n & 255)).toString(16).slice(1)}`;
}

/** 装備品アイコン（32x32のドット絵） */
function drawItem(d: ItemIconDef): PixelCanvas {
  const p = new PixelCanvas(32, 32);
  const m = d.main;
  const mD = shade(m, 0.65);
  const mH = shade(m, 1.3);
  switch (d.kind) {
    case 'boots':
      p.rect(9, 6, 7, 16, m);
      p.rect(9, 20, 15, 6, m);
      p.hline(9, 23, 25, mD);
      p.rect(9, 6, 7, 2, d.gem);
      p.rect(10, 8, 2, 12, mH);
      break;
    case 'ring':
      p.round(8, 12, 16, 14, m);
      for (let y = 15; y < 23; y++) for (let x = 11; x < 21; x++) p.set(x, y, null);
      p.hline(9, 22, 12, mH);
      p.round(12, 5, 8, 8, d.gem);
      p.set(14, 7, '#ffffff');
      break;
    case 'bracelet':
      p.round(6, 10, 20, 14, m);
      for (let y = 13; y < 21; y++) for (let x = 9; x < 23; x++) p.set(x, y, null);
      p.hline(7, 24, 10, mH);
      for (const x of [9, 15, 21]) p.rect(x, 10, 2, 3, d.gem);
      break;
    case 'feather':
      for (let i = 0; i < 18; i++) {
        p.set(22 - i, 5 + i, mD);
        p.hline(Math.max(4, 19 - i), 24 - i, 5 + i, i % 3 ? m : mH);
      }
      p.set(5, 24, d.gem);
      p.set(4, 25, d.gem);
      break;
    case 'circlet':
      p.hline(5, 26, 18, m);
      p.hline(6, 25, 19, mD);
      p.hline(6, 25, 17, mH);
      p.round(13, 12, 6, 6, m);
      p.round(14, 13, 4, 4, d.gem);
      break;
    case 'orb':
      p.round(8, 8, 16, 16, m);
      p.round(10, 10, 12, 12, d.gem);
      p.rect(12, 11, 3, 3, '#ffffff');
      p.rect(10, 24, 12, 3, '#5a3a20');
      break;
    case 'cloak':
      p.rect(10, 5, 12, 3, mD);
      for (let i = 0; i < 20; i++) p.hline(10 - Math.floor(i / 3), 21 + Math.floor(i / 3), 8 + i, i % 4 ? m : mH);
      p.rect(15, 5, 2, 3, d.gem);
      break;
    case 'necklace':
      for (let i = 0; i < 12; i++) {
        p.set(6 + i, 6 + Math.floor(i * 0.9), m);
        p.set(25 - i, 6 + Math.floor(i * 0.9), m);
      }
      p.round(12, 17, 8, 10, mH);
      p.round(13, 18, 6, 8, d.gem);
      break;
    case 'amulet':
      p.hline(10, 21, 5, mD);
      p.round(8, 8, 16, 18, m);
      p.round(11, 11, 10, 12, mH);
      p.round(13, 13, 6, 8, d.gem);
      break;
    // ---------- 武器・防具（DECISIONS 306） ----------
    case 'sword':
    case 'dagger': {
      const len = d.kind === 'sword' ? 15 : 10;
      const x0 = 25;
      const y0 = d.kind === 'sword' ? 4 : 9;
      for (let i = 0; i < len; i++) {
        p.set(x0 - 1 - i, y0 + i, mH);
        p.set(x0 - i, y0 + i, m);
        p.set(x0 - i, y0 + 1 + i, mD);
      }
      const gx = x0 - len;
      const gy = y0 + len;
      for (let i = -4; i <= 4; i++) p.rect(gx + i, gy + i, 2, 2, '#d0a040');
      for (let i = 1; i < 5; i++) p.rect(gx - i, gy + i, 2, 2, '#6a4020');
      p.rect(gx - 6, gy + 5, 3, 3, d.gem);
      break;
    }
    case 'axe':
      for (let i = 0; i < 20; i++) p.rect(Math.round(7 + i * 0.75), 27 - i, 2, 2, '#7a4a24');
      p.round(16, 3, 13, 14, m);
      p.round(18, 5, 8, 10, mH);
      for (let y = 4; y < 16; y++) p.set(Math.round(28 - Math.abs(y - 10) * 0.3), y, d.gem);
      break;
    case 'bow':
      for (let i = 0; i <= 22; i++) {
        const x = 9 + Math.round(9 * Math.sin((Math.PI * i) / 22));
        p.rect(x, 5 + i, 2, 1, i % 6 < 3 ? m : mH);
      }
      for (let y = 5; y <= 27; y++) p.set(9, y, '#e8e8e8');
      p.hline(6, 26, 16, '#c8b090');
      p.rect(26, 15, 3, 3, d.gem);
      p.rect(5, 14, 2, 5, '#e0e0e0');
      break;
    case 'staff':
      for (let i = 0; i < 18; i++) p.rect(Math.round(7 + i * 0.6), 28 - i, 2, 2, m);
      p.round(15, 3, 12, 12, d.gem);
      p.round(17, 5, 5, 5, '#ffffff');
      p.hline(14, 26, 14, mH);
      break;
    case 'leather':
    case 'plate':
    case 'scale':
      p.rect(7, 6, 18, 6, m);
      p.rect(9, 10, 14, 17, m);
      for (let y = 6; y < 9; y++) for (let x = 13; x <= 18; x++) p.set(x, y, null);
      if (d.kind === 'plate') {
        p.round(4, 5, 8, 7, mH);
        p.round(20, 5, 8, 7, mH);
        p.rect(15, 10, 2, 15, mH);
        p.round(13, 13, 6, 6, d.gem);
      } else if (d.kind === 'scale') {
        for (let y = 11; y < 26; y += 3) for (let x = 10 + (Math.floor(y / 3) % 2); x < 22; x += 3) p.set(x, y, mD);
        p.round(4, 5, 8, 7, mH);
        p.round(20, 5, 8, 7, mH);
        p.round(13, 12, 6, 6, d.gem);
      } else {
        p.hline(9, 22, 20, mD);
        p.rect(14, 19, 4, 3, d.gem);
        for (let y = 10; y < 18; y += 2) p.set(16, y, mD);
      }
      break;
    case 'robe':
      p.rect(12, 4, 8, 4, mD);
      for (let i = 0; i < 23; i++) p.hline(12 - Math.floor(i / 3), 19 + Math.floor(i / 3), 6 + i, i % 5 ? m : mH);
      p.rect(15, 6, 2, 22, d.gem);
      break;
  }
  p.outline();
  return p;
}

/** 演出用ドット絵：空爆で急襲する飛竜・グリフィン（RES倍の解像度） */
export function generateMiscTextures(): GeneratedTexture[] {
  return [
    { key: 'jet', canvas: drawRaider('wyvern').toCanvas() },
  ];
}

/** 投射物のドット絵（RES倍の解像度。キー proj_<style>） */
export const PIXEL_PROJECTILES = ['arrow', 'blade', 'axe', 'rock', 'bomb', 'feather', 'bullet', 'potion'] as const;
export function generateProjectileTextures(): GeneratedTexture[] {
  return PIXEL_PROJECTILES.map((k) => ({ key: `proj_${k}`, canvas: drawProjectile(k).toCanvas() }));
}

export function generatePilotTextures(): GeneratedTexture[] {
  return PILOT_LIST.map((pl) => ({ key: pilotTextureKey(pl.id), canvas: drawItem(pl.icon).toCanvas() }));
}



/** エフェクト用アトラスのテクスチャキー（各エフェクトはフレーム名 fx_glow 等で参照） */
export const FX_ATLAS = 'fx';

/** エフェクト用テクスチャ（こちらはドット制約なし、滑らかに補間する） */
export function generateFxTextures(): GeneratedTexture[] {
  const out: GeneratedTexture[] = [];
  const mk = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d')!);
    out.push({ key, canvas: cv });
  };
  mk('fx_glow', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  mk('fx_core', 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  mk('fx_ring', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 40, 64, 64, 63);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.85, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  mk('fx_smoke', 32, 32, (ctx) => {
    for (let i = 0; i < 6; i++) {
      const x = 10 + Math.random() * 12;
      const y = 10 + Math.random() * 12;
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }
  });
  mk('fx_spark', 16, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 16, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 1, 16, 2);
  });
  // レア敵のきらめき（DECISIONS 478）：細い十字の光
  mk('fx_star', 24, 24, (ctx) => {
    const g = ctx.createRadialGradient(12, 12, 0, 12, 12, 5);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 24);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(13.4, 10.6);
    ctx.lineTo(24, 12);
    ctx.lineTo(13.4, 13.4);
    ctx.lineTo(12, 24);
    ctx.lineTo(10.6, 13.4);
    ctx.lineTo(0, 12);
    ctx.lineTo(10.6, 10.6);
    ctx.closePath();
    ctx.fill();
  });
  mk('fx_px', 2, 2, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 2, 2);
  });
  mk('fx_shell', 6, 6, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(1, 0, 4, 6);
    ctx.fillRect(0, 1, 6, 4);
  });
  return out;
}
