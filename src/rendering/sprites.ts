import { PILOT_LIST } from '../data/pilots';
import type { ItemIconDef } from '../data/pilots';
import { TANK_LIST } from '../data/tanks';
import type { BarrelStyle, TankDef, TankId } from '../data/tanks';
import { METAL, METAL_DARK, METAL_HI, OUTLINE, TEAM_PALETTES } from './palette';
import type { TeamPalette } from './palette';

/** キャラクタースプライトのキャンバスサイズ。原点は下端中央（足元）。 */
export const TANK_W = 40;
export const TANK_H = 32;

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


/** 人間キャラクターの見た目（職業ごとのシルエットを作るパラメータ） */
interface HumanLook {
  hat: 'hood' | 'wizard' | 'headband' | 'helmet' | 'beret' | 'spiky' | 'tall' | 'cap' | 'crown' | 'veil' | 'hoodDark';
  skin: string;
  hair: string;
  robe?: boolean;
  cape?: boolean;
  shield?: boolean;
  quiver?: boolean;
  beard?: boolean;
  halo?: boolean;
  lute?: boolean;
  scarf?: boolean;
  bulky?: boolean;
  mount?: 'wyvern';
}

const SKIN = '#f2c8a0';
const LOOKS: Record<TankId, HumanLook> = {
  storm: { hat: 'hood', skin: SKIN, hair: '#6a4020', quiver: true, cape: true },
  vulcan: { hat: 'wizard', skin: SKIN, hair: '#c8c8d0', robe: true, beard: true },
  phantom: { hat: 'headband', skin: '#e8b890', hair: '#202028', scarf: true },
  storm_blaze: { hat: 'hood', skin: SKIN, hair: '#c04020', quiver: true, cape: true },
  vulcan_titan: { hat: 'wizard', skin: '#d8a880', hair: '#5a3a20', robe: true, bulky: true },
  phantom_mirage: { hat: 'cap', skin: SKIN, hair: '#e0d0a0', cape: true, quiver: true },
  storm_zenith: { hat: 'crown', skin: SKIN, hair: '#f0d060', cape: true },
  vulcan_meteor: { hat: 'tall', skin: SKIN, hair: '#e8e8f0', robe: true, beard: true },
  phantom_nocturne: { hat: 'hoodDark', skin: '#d8b090', hair: '#101018', scarf: true },
  guardian: { hat: 'helmet', skin: SKIN, hair: '#5a3a20', shield: true, bulky: true },
  medic: { hat: 'veil', skin: SKIN, hair: '#f0e0b0', robe: true, halo: true },
  commander: { hat: 'beret', skin: SKIN, hair: '#a05a30', lute: true, cape: true },
  striker: { hat: 'helmet', skin: SKIN, hair: '#5a3a20', mount: 'wyvern' },
};

function drawHuman(p: PixelCanvas, c: TeamPalette, frame: number, look: HumanLook, ox = 20, groundY = 32) {
  const x = ox - 4; // 胴体の左端
  const g = groundY;
  const b = look.bulky ? 1 : 0;
  // マント（背中側＝左）
  if (look.cape) {
    p.rect(x - 3, g - 15, 3, 12, c.dark);
    p.set(x - 4, g - 4 - (frame % 2), c.dark);
    p.rect(x - 2, g - 14, 1, 10, c.accent);
  }
  if (look.quiver) {
    p.rect(x - 2, g - 18, 2, 8, '#7a4a28');
    p.set(x - 2, g - 19, '#e8e8f0');
    p.set(x - 1, g - 20, '#e8e8f0');
  }
  if (look.lute) {
    p.round(x - 4, g - 16, 4, 6, '#b07a40');
    p.rect(x - 1, g - 21, 1, 6, '#7a4a28');
  }
  // 脚（歩行で開閉）
  if (!look.robe) {
    const spread = frame % 2 ? 0 : 1;
    p.rect(x + 1 - spread, g - 6, 2, 6, c.dark);
    p.rect(x + 5 + spread, g - 6, 2, 6, c.dark);
    p.rect(x + 1 - spread, g - 1, 3, 1, '#2a1a10');
    p.rect(x + 5 + spread, g - 1, 3, 1, '#2a1a10');
  } else {
    // ローブ（裾が広がる）
    p.rect(x - 1, g - 9, 10 + b, 8, c.mid);
    p.hline(x - 2, x + 9 + b, g - 2, c.dark);
    p.rect(x + 1 + (frame % 2), g - 1, 2, 1, '#2a1a10');
    p.rect(x + 5 - (frame % 2), g - 1, 2, 1, '#2a1a10');
  }
  // 胴体
  p.rect(x, g - 15, 8 + b, 9, c.mid);
  p.rect(x, g - 15, 2, 9, c.light);
  p.hline(x, x + 7 + b, g - 8, c.dark); // ベルト
  p.set(x + 4, g - 8, c.accent);
  if (look.bulky) {
    p.rect(x - 1, g - 15, 10 + b, 3, METAL); // 肩当て
    p.hline(x - 1, x + 9 + b, g - 15, METAL_HI);
  }
  // 前の腕（武器を持つ手）
  p.rect(x + 7 + b, g - 14, 2, 5, c.light);
  p.set(x + 8 + b, g - 10, look.skin);
  // 頭
  const hx = x + 1;
  const hy = g - 22;
  p.rect(hx, hy, 6, 7, look.skin);
  p.set(hx + 4, hy + 3, '#1a1a24'); // 目
  p.set(hx + 5, hy + 5, '#c08870');
  // 髪と帽子
  p.rect(hx, hy, 6, 2, look.hair);
  p.rect(hx, hy + 2, 2, 3, look.hair);
  switch (look.hat) {
    case 'hood':
      p.rect(hx - 1, hy - 1, 8, 3, c.dark);
      p.rect(hx - 1, hy + 2, 2, 5, c.dark);
      p.set(hx + 6, hy + 1, c.dark);
      break;
    case 'hoodDark':
      p.rect(hx - 1, hy - 1, 8, 3, '#1a1a28');
      p.rect(hx - 1, hy + 2, 3, 6, '#1a1a28');
      p.hline(hx + 3, hx + 5, hy + 3, '#ff3d5a'); // 赤い眼光
      break;
    case 'wizard':
      for (let i = 0; i < 7; i++) p.hline(hx - 2 + Math.floor(i / 2), hx + 7 - i, hy - i, i % 3 === 0 ? c.light : c.dark);
      p.hline(hx - 3, hx + 8, hy, c.dark);
      p.set(hx + 1, hy - 4, c.accent);
      break;
    case 'tall':
      for (let i = 0; i < 10; i++) p.hline(hx - 1 + Math.floor(i / 3), hx + 6 - Math.floor(i / 3), hy - i, c.dark);
      p.hline(hx - 3, hx + 8, hy, c.dark);
      p.set(hx + 2, hy - 3, '#ffe14d');
      p.set(hx + 3, hy - 7, '#ffe14d');
      break;
    case 'headband':
      p.hline(hx - 1, hx + 6, hy + 1, c.accent);
      p.set(hx - 2, hy + 2 + (frame % 2), c.accent);
      p.set(hx - 3, hy + 2, c.accent);
      break;
    case 'helmet':
      p.round(hx - 1, hy - 2, 8, 5, METAL);
      p.hline(hx, hx + 6, hy - 2, METAL_HI);
      p.rect(hx + 3, hy + 2, 3, 1, METAL_DARK); // バイザー
      p.rect(hx + 1, hy - 5, 2, 3, c.accent); // 羽飾り
      break;
    case 'beret':
      p.rect(hx - 1, hy - 1, 8, 2, c.accent);
      p.set(hx + 6, hy - 1, c.accent);
      p.set(hx, hy - 3, '#ffffff'); // 羽根
      p.set(hx - 1, hy - 4, '#ffffff');
      break;
    case 'cap':
      p.rect(hx - 1, hy - 1, 7, 2, '#3a6a3a');
      p.hline(hx + 4, hx + 8, hy + 1, '#3a6a3a');
      p.set(hx - 1, hy - 3, '#e8e8f0');
      p.set(hx - 2, hy - 4, '#e8e8f0');
      break;
    case 'crown':
      p.rect(hx - 1, hy - 1, 7, 2, '#f0c840');
      for (const cx of [hx - 1, hx + 2, hx + 5]) p.set(cx, hy - 2, '#ffe880');
      p.set(hx + 2, hy, '#ff4d6a');
      break;
    case 'veil':
      p.rect(hx - 1, hy - 1, 8, 2, '#f4f4ff');
      p.rect(hx - 1, hy + 1, 2, 7, '#f4f4ff');
      p.set(hx + 3, hy - 1, '#ffd24d');
      break;
    case 'spiky':
      for (let i = 0; i < 6; i += 2) p.set(hx + i, hy - 1, look.hair);
      break;
  }
  if (look.halo) p.hline(hx, hx + 5, hy - 4, '#ffe14d');
  if (look.beard) {
    p.rect(hx + 2, hy + 5, 4, 3, '#e8e8f0');
    p.set(hx + 3, hy + 8, '#e8e8f0');
  }
  if (look.scarf) {
    p.hline(hx - 1, hx + 5, hy + 7, '#c02a3a');
    p.hline(hx - 5, hx - 1, hy + 7 + (frame % 2), '#c02a3a');
    p.hline(hx - 7, hx - 5, hy + 8 - (frame % 2), '#c02a3a');
  }
  // 盾（前＝右）
  if (look.shield) {
    p.round(x + 9, g - 17, 6, 12, c.light);
    p.rect(x + 10, g - 16, 4, 10, c.hi);
    p.rect(x + 11, g - 14, 2, 6, c.accent);
    p.hline(x + 10, x + 13, g - 12, c.accent);
  }
}

/** 竜騎士：飛竜に乗った騎士 */
function drawWyvernRider(p: PixelCanvas, c: TeamPalette, frame: number) {
  const body = '#4a8a4a';
  const dark = '#2a5a3a';
  const belly = '#c8d890';
  // 翼（羽ばたき）
  const wy = frame % 2 ? 10 : 6;
  for (let i = 0; i < 8; i++) p.hline(12 + i, 22, wy + i, i < 2 ? '#6aaa5a' : dark);
  // 胴体・首・頭・尾
  p.round(9, 19, 20, 7, body);
  p.hline(11, 26, 25, belly);
  p.rect(27, 15, 4, 6, body);
  p.round(30, 13, 7, 5, body);
  p.set(35, 14, '#ffe14d');
  p.hline(33, 36, 17, '#ff5a3d');
  p.hline(3, 9, 22, body);
  p.hline(1, 4, 21, dark);
  p.rect(13, 26, 2, 3, dark);
  p.rect(22, 26, 2, 3, dark);
  // 騎乗する騎士（小さめ）
  drawHuman(p, c, 0, { hat: 'helmet', skin: SKIN, hair: '#5a3a20' }, 20, 22);
}

/** 職業ごとの手持ち武器（原点＝手の位置、右向きに描く） */
function drawWeapon(def: TankDef, pal: TeamPalette): PixelCanvas {
  const len = def.barrel.length;
  const style: BarrelStyle = def.barrelStyle;
  const wood = '#8a5a32';
  const p = new PixelCanvas(len + 4, 13);
  const mid = 6;
  switch (style) {
    case 'bow':
    case 'firebow': {
      const arrowTip = style === 'firebow' ? '#ff9a3d' : METAL_HI;
      p.hline(1, len, mid, '#d8c8a0'); // 矢
      p.rect(len, mid - 1, 2, 3, arrowTip);
      p.hline(1, 3, mid - 1, pal.accent);
      for (let i = -5; i <= 5; i++) p.set(4 + Math.round((1 - (i * i) / 25) * 3), mid + i, wood); // 弓
      for (let i = -5; i <= 5; i++) p.set(3, mid + i, i % 2 ? '#e8e8f0' : null);
      break;
    }
    case 'crossbow':
      p.rect(1, mid - 1, len, 2, wood);
      p.hline(len - 3, len, mid - 3, METAL);
      for (let i = -4; i <= 4; i++) p.set(len - 2, mid + i, METAL_HI);
      p.rect(len, mid - 1, 2, 2, METAL_HI);
      break;
    case 'staff':
      p.rect(1, mid, len - 2, 2, wood);
      p.round(len - 3, mid - 2, 5, 5, pal.accent);
      p.set(len - 1, mid - 1, '#ffffff');
      break;
    case 'holy':
      p.rect(1, mid, len - 2, 2, '#e8e0c8');
      p.rect(len - 2, mid - 3, 2, 8, '#ffd24d');
      p.rect(len - 4, mid - 1, 6, 2, '#ffd24d');
      break;
    case 'dagger':
      p.rect(1, mid, 3, 2, '#5a3a20');
      p.rect(4, mid - 1, 1, 4, METAL_DARK);
      p.rect(5, mid, len - 4, 2, METAL_HI);
      p.set(len + 1, mid, METAL_HI);
      break;
    case 'sword':
      p.rect(1, mid, 3, 2, '#5a3a20');
      p.rect(4, mid - 2, 1, 6, '#f0c840');
      p.rect(5, mid, len - 3, 2, '#e8f0ff');
      p.hline(5, len + 1, mid, '#ffffff');
      break;
    case 'lance':
      p.rect(1, mid, len - 4, 2, wood);
      p.rect(len - 4, mid - 1, 5, 4, METAL_HI);
      p.set(len + 1, mid, METAL_HI);
      p.rect(3, mid - 2, 2, 2, pal.accent); // 旗
      break;
    case 'lute':
      p.round(1, mid - 3, 6, 7, '#b07a40');
      p.set(3, mid, '#2a1a10');
      p.rect(7, mid, len - 6, 1, '#7a4a28');
      p.rect(len, mid - 1, 2, 3, '#5a3a20');
      break;
  }
  p.outline();
  return p;
}

export function tankTextureKey(id: TankId, team: number, frame: number | 'wreck') {
  return `tank_${id}_${team}_${frame}`;
}
export function barrelTextureKey(id: TankId, team: number) {
  return `barrel_${id}_${team}`;
}

export interface GeneratedTexture {
  key: string;
  canvas: HTMLCanvasElement;
}

/** キャラクター（13職業 × チーム色 × 歩行2フレーム＋戦闘不能）と手持ち武器のテクスチャ */
export function generateTankTextures(): GeneratedTexture[] {
  const out: GeneratedTexture[] = [];
  for (const def of TANK_LIST) {
    const id = def.id;
    const look = LOOKS[id];
    const palettes: TeamPalette[] = def.palette ? [def.palette, TEAM_PALETTES[1], TEAM_PALETTES[2]] : TEAM_PALETTES;
    const draw = (p: PixelCanvas, pal: TeamPalette, frame: number) => (look.mount === 'wyvern' ? drawWyvernRider(p, pal, frame) : drawHuman(p, pal, frame, look));
    palettes.forEach((pal, team) => {
      for (const frame of [0, 1] as const) {
        const p = new PixelCanvas(TANK_W, TANK_H);
        draw(p, pal, frame);
        p.outline();
        out.push({ key: tankTextureKey(id, team, frame), canvas: p.toCanvas() });
      }
      // 戦闘不能（倒れて暗くなる）
      const w = new PixelCanvas(TANK_W, TANK_H);
      draw(w, pal, 0);
      w.outline();
      w.map((col) => (col === OUTLINE ? col : darken(col, 0.4)));
      const down = new PixelCanvas(TANK_W, TANK_H);
      // 90度倒した姿（右に倒れる）
      for (let y = 0; y < TANK_H; y++)
        for (let x = 0; x < TANK_W; x++) {
          const col = w.get(x, y);
          if (!col) continue;
          const nx = 20 + (TANK_H - 1 - y) - 2;
          const ny = TANK_H - 1 - Math.floor((x - 12) / 2);
          if (look.mount) down.set(x, y + 4, col);
          else down.set(nx - 8, Math.min(TANK_H - 1, ny), col);
        }
      out.push({ key: tankTextureKey(id, team, 'wreck'), canvas: down.toCanvas() });
      out.push({ key: barrelTextureKey(id, team), canvas: drawWeapon(def, pal).toCanvas() });
    });
  }
  return out;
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
  }
  p.outline();
  return p;
}

/** 演出用ドット絵：空爆の竜（急襲する飛竜の群れの1頭） */
export function generateMiscTextures(): GeneratedTexture[] {
  const p = new PixelCanvas(44, 22);
  const body = '#8a2a2a';
  for (let i = 0; i < 7; i++) p.hline(14 + i, 28 - i, 3 + i, i < 2 ? '#c04a3a' : body); // 翼
  p.round(8, 10, 24, 6, body);
  p.hline(10, 30, 15, '#e0b080');
  p.round(31, 8, 8, 5, body);
  p.set(37, 9, '#ffe14d');
  p.hline(36, 40, 12, '#ffb030'); // 炎
  p.hline(1, 8, 12, body);
  p.outline();
  return [{ key: 'jet', canvas: p.toCanvas() }];
}

/** 投射物のドット絵（矢・手裏剣） */
export function generateProjectileTextures(): GeneratedTexture[] {
  const a = new PixelCanvas(14, 5);
  a.hline(1, 10, 2, '#d8c8a0');
  a.rect(10, 1, 2, 3, METAL_HI);
  a.set(12, 2, METAL_HI);
  a.set(1, 1, '#e84040');
  a.set(1, 3, '#e84040');
  a.set(2, 1, '#e84040');
  a.set(2, 3, '#e84040');
  a.outline();
  const b = new PixelCanvas(9, 9);
  for (let i = 0; i < 4; i++) {
    b.set(4, 1 + i, METAL_HI);
    b.set(4, 4 + i, METAL);
    b.set(1 + i, 4, METAL);
    b.set(4 + i, 4, METAL_HI);
  }
  b.set(4, 4, METAL_DARK);
  b.outline();
  return [
    { key: 'proj_arrow', canvas: a.toCanvas() },
    { key: 'proj_blade', canvas: b.toCanvas() },
  ];
}

export function generatePilotTextures(): GeneratedTexture[] {
  return PILOT_LIST.map((pl) => ({ key: pilotTextureKey(pl.id), canvas: drawItem(pl.icon).toCanvas() }));
}

function darken(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.floor(((n >> 16) & 255) * f);
  const g = Math.floor(((n >> 8) & 255) * f);
  const b = Math.floor((n & 255) * f);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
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
