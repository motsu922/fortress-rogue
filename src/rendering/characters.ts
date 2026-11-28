import { UNIT_SIZE } from '../data/tanks';
import type { BarrelStyle, TankDef, TankId } from '../data/tanks';
import { OUTLINE } from './palette';
import type { TeamPalette } from './palette';
import { lift, Painter as BasePainter, Pix, shade } from './pixelArt';
import type { Shape } from './pixelArt';

export { shade };

/** キャラクター用：足元 (OX, G) を中心に UNIT_SIZE 倍して描く */
class Painter extends BasePainter {
  constructor(w = CW, h = CH) {
    super(w, h);
    this.k = UNIT_SIZE;
    this.ox = OX;
    this.oy = G;
  }
}

/**
 * キャラクター・モンスターのドット絵（高解像度版）。
 * 戦闘座標の1pxを RES×RES ドットで描き、表示時に 1/RES 倍する（既定ズーム2倍で画面1px＝1ドット）。
 * 「パーツ」単位で塗り、各パーツに自動で陰影（左上から光）と色付きの輪郭（セレクティブアウトライン）を付ける。
 */
export const RES = 2;
/** キャラクターキャンバス（戦闘座標）。原点は下端中央（足元） */
export const UNIT_W = 60;
export const UNIT_H = 54;
const CW = UNIT_W * RES;
// 注：描画コードの座標は等倍時の寸法（足元から上へ約46ドット）で書き、Painter が UNIT_SIZE 倍に拡大する
const CH = UNIT_H * RES;
const OX = CW / 2;
const G = CH;

// ---------- 共通パーツ ----------
const SKIN = '#f6cfa8';
const EYE = '#1c1830';
const LEATHER = '#8a5634';
const BOOT = '#4a3022';
const STEEL = '#8a93aa';
const GOLD = '#f0c040';
const WHITE = '#f4f2ff';
const FLESH_SHADOW = '#d89a80';

export interface HumanLook {
  hat: 'hood' | 'wizard' | 'ninja' | 'helmet' | 'beret' | 'ranger' | 'crown' | 'tall' | 'veil' | 'hoodDark' | 'none' | 'tricorn' | 'goggles' | 'horns';
  hair: string;
  /** 髪型 */
  hairStyle?: 'short' | 'long' | 'spiky' | 'pony';
  skin?: string;
  robe?: boolean;
  cape?: string | 'team';
  quiver?: boolean;
  beard?: boolean | string;
  halo?: boolean;
  lute?: boolean;
  scarf?: boolean;
  armor?: boolean;
  shield?: boolean;
  pants?: string;
  /** 服の差し色（革・布） */
  trim?: string;
  eyes?: string;
  /** 腰の薬瓶（錬金術師） */
  potions?: boolean;
}

/** 3/4向き（右向き）の顔 */
function face(d: Painter, hx: number, hy: number, eyeCol = EYE, glow = false, skin = SKIN) {
  // 目（2つ。奥の目は細め）
  const ey = hy + 1;
  for (const [x, w] of [
    [hx + 1, 2],
    [hx + 5, 2],
  ] as const) {
    d.rect(x, ey - 1, w, 4, eyeCol);
    if (!glow) {
      d.dot(x, ey - 1, WHITE);
      d.dot(x + 1, ey + 2, lift(eyeCol, 0.45));
    }
  }
  if (!glow) {
    d.dot(hx + 7, ey + 4, FLESH_SHADOW); // 鼻
    d.rect(hx + 4, ey + 6, 2, 1, '#b05a50'); // 口
    d.rect(hx - 1, ey + 4, 2, 1, shade(skin, 0.9)); // 頬
    d.rect(hx + 7, ey + 4, 1, 1, '#f0a090');
  }
}

/** 人間（冒険者）。右向き、足元 (OX, G) */
function drawHuman(d: Painter, c: TeamPalette, frame: number, look: HumanLook) {
  const skin = look.skin ?? SKIN;
  const step = frame % 2;
  const body = c.mid;
  const trim = look.trim ?? LEATHER;
  const pants = look.pants ?? shade(c.dark, 0.9);
  const capeCol = look.cape === 'team' ? c.dark : look.cape;
  const bx = OX - 7; // 胴の左端
  const neckY = G - 32;
  // マント（背中）
  if (capeCol) {
    const flap = step ? 2 : 0;
    d.fill((s) => s.poly([[bx + 3, neckY + 1], [bx + 8, neckY + 2], [bx + 3, G - 6], [bx - 6 - flap, G - 4 + flap], [bx - 4, G - 14]]), capeCol);
  }
  if (look.quiver) {
    d.fill((s) => s.poly([[bx - 1, G - 33], [bx + 3, G - 35], [bx + 6, G - 19], [bx + 2, G - 18]]), LEATHER);
    for (let i = 0; i < 3; i++) d.fill((s) => s.line(bx + 1 + i * 1.5, G - 34 - i, bx - 1 + i * 1.5, G - 39 - i, 0.5), i === 1 ? c.accent : '#e8e0d0', { flat: true });
  }
  if (look.lute) {
    d.fill((s) => s.ellipse(bx - 1, G - 20, 5, 6), '#c08848');
    d.fill((s) => s.line(bx, G - 26, bx + 3, G - 38, 1), '#6a4024');
    d.dot(bx - 1, G - 20, '#3a2414');
  }
  // 奥の腕
  d.fill((s) => s.line(bx + 3, neckY + 4, bx + 1, G - 17, 2.2), shade(body, 0.72));
  d.fill((s) => s.ellipse(bx + 1, G - 16, 2, 2), shade(skin, 0.85));
  // 脚（歩行で前後）
  if (!look.robe) {
    const legs: [number, number][] = step ? [[bx + 4, bx + 6], [bx + 8, bx + 9]] : [[bx + 3, bx + 1], [bx + 9, bx + 12]];
    legs.forEach(([top, foot], i) => {
      const col = i === 0 ? shade(pants, 0.8) : pants;
      d.fill((s) => s.poly([[top, G - 14], [top + 5, G - 14], [foot + 4, G - 5], [foot, G - 5]]), col);
      d.fill((s) => s.poly([[foot - 1, G - 7], [foot + 4, G - 7], [foot + 6, G - 2], [foot + 7, G], [foot - 1, G]]), i === 0 ? shade(BOOT, 0.8) : BOOT);
    });
  }
  // 胴
  if (look.robe) {
    const sway = step ? 1 : 0;
    d.fill((s) => s.poly([[bx + 1, neckY], [bx + 13, neckY], [bx + 16 + sway, G - 1], [bx - 3 + sway, G - 1]]), body);
    d.fill((s) => s.rect(bx - 2 + sway, G - 4, 18, 3), c.dark, { noEdge: true });
    d.rect(bx + 6, neckY + 2, 2, 26, c.accent); // 前立ての刺繍
    d.rect(bx + 1 + sway * 2, G - 1, 4, 1, BOOT);
    d.rect(bx + 9 - sway, G - 1, 5, 1, BOOT);
  } else {
    d.fill((s) => s.poly([[bx + 1, neckY], [bx + 13, neckY], [bx + 15, G - 12], [bx - 1, G - 12]]), body);
    d.fill((s) => s.poly([[bx + 3, neckY], [bx + 11, neckY], [bx + 7, neckY + 6]]), lift(body, 0.35), { noEdge: true }); // 襟
  }
  // ベルト
  d.fill((s) => s.rect(bx, G - 17, 15, 3), trim);
  d.fill((s) => s.rect(bx + 9, G - 17, 3, 3), GOLD, { gloss: true });
  // 装飾：裾と袖の金の縁取り・胸元のブローチ・肩当て
  if (look.robe) {
    d.fill((s) => s.rect(bx - 2, G - 5, 18, 1), GOLD, { flat: true });
    for (let i = 0; i < 4; i++) d.dot(bx + 1 + i * 4, G - 8, lift(c.accent, 0.3));
  } else {
    d.fill((s) => s.rect(bx, G - 13, 15, 1), GOLD, { flat: true });
    d.fill((s) => s.ellipse(bx + 12, neckY + 2, 4, 3), look.trim ?? LEATHER, { gloss: true });
  }
  if (capeCol) d.fill((s) => s.line(bx - 4, G - 5, bx + 2, G - 7, 0.5), GOLD, { flat: true });
  if (look.potions)
    for (const [px, col] of [
      [bx + 1, '#8aff5a'],
      [bx + 5, '#ff7a3a'],
    ] as const) {
      d.fill((s) => s.ellipse(px, G - 13, 2.2, 2.6), col, { gloss: true });
      d.fill((s) => s.rect(px - 0.5, G - 17, 1.5, 2), '#c8b090', { flat: true });
    }
  if (look.armor) {
    d.fill((s) => s.poly([[bx, neckY - 1], [bx + 14, neckY - 1], [bx + 15, G - 20], [bx - 1, G - 20]]), STEEL);
    d.fill((s) => s.ellipse(bx + 2, neckY + 2, 5, 3.5), lift(STEEL, 0.15), { gloss: true }); // 肩当て
    d.fill((s) => s.poly([[bx + 6, neckY + 3], [bx + 9, neckY + 3], [bx + 7.5, neckY + 9]]), c.accent, { noEdge: true });
  }
  // ブローチ（金の台座に宝石）
  d.fill((s) => s.ellipse(bx + 7, neckY + 3, 2.2, 2.2), GOLD, { gloss: true });
  d.fill((s) => s.ellipse(bx + 7, neckY + 3, 1.1, 1.1), c.accent, { flat: true });
  // 頭
  const hx = OX - 5;
  const hy = G - 45;
  // 後ろ髪
  if (look.hairStyle === 'long') d.fill((s) => s.poly([[hx - 3, hy], [hx + 6, hy - 2], [hx + 4, hy + 18], [hx - 4, hy + 17]]), look.hair);
  if (look.hairStyle === 'pony') d.fill((s) => s.poly([[hx - 2, hy + 1], [hx - 8, hy + 6 + step], [hx - 7, hy + 12 + step], [hx - 1, hy + 6]]), look.hair);
  d.fill((s) => s.ellipse(hx + 4, hy + 6, 8.5, 8), skin);
  d.fill((s) => s.ellipse(hx - 2, hy + 7, 2, 2.5), shade(skin, 0.9)); // 耳
  // 前髪
  const hairShape = (s: Shape) => {
    s.ellipse(hx + 3, hy + 2, 8.5, 5.5);
    s.rect(hx - 4, hy + 2, 5, 7);
    s.rect(hx - 4, hy + 6, 3, 3, false);
    if (look.hairStyle === 'spiky') {
      s.poly([[hx - 3, hy], [hx - 6, hy - 6], [hx + 1, hy - 3]]);
      s.poly([[hx + 1, hy - 3], [hx + 2, hy - 9], [hx + 5, hy - 3]]);
      s.poly([[hx + 5, hy - 3], [hx + 9, hy - 8], [hx + 10, hy - 1]]);
    }
    // 前髪の房（額にかかる）
    s.poly([[hx + 4, hy + 2], [hx + 12, hy + 1], [hx + 11, hy + 5]]);
  };
  d.fill(hairShape, look.hair);
  d.dot(hx + 2, hy - 2, lift(look.hair, 0.55)); // 天使の輪
  d.rect(hx + 3, hy - 3, 3, 1, lift(look.hair, 0.4));
  face(d, hx + 3, hy + 5, look.eyes ?? EYE, false, skin);
  // 帽子
  switch (look.hat) {
    case 'hood': {
      const col = capeCol ?? c.dark;
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 3, 10, 8);
        s.rect(hx + 4, hy + 4, 12, 12, false);
        s.poly([[hx - 5, hy + 1], [hx - 11, hy + 8], [hx - 4, hy + 11]]);
      }, col);
      break;
    }
    case 'hoodDark':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 4, 10.5, 9.5);
        s.rect(hx + 1, hy + 4, 14, 6, false);
      }, '#22223a');
      d.fill((s) => s.rect(hx + 1, hy + 9, 12, 5), '#2a2a44'); // 口元の布
      d.rect(hx + 4, hy + 6, 2, 2, '#ff3d6a');
      d.rect(hx + 8, hy + 6, 3, 2, '#ff3d6a');
      d.dot(hx + 5, hy + 6, '#ffc0d0');
      d.dot(hx + 9, hy + 6, '#ffc0d0');
      break;
    case 'ninja':
      d.fill((s) => s.rect(hx - 4, hy + 10, 17, 5), '#2a2a3a'); // 口布
      d.fill((s) => s.rect(hx - 4, hy + 1, 17, 3), c.accent);
      d.fill((s) => s.poly([[hx - 4, hy + 2], [hx - 13, hy + 4 + step * 2], [hx - 12, hy + 6 + step * 2], [hx - 4, hy + 4]]), c.accent);
      d.fill((s) => s.rect(hx + 11, hy + 1, 3, 3), STEEL, { gloss: true }); // 額当て
      break;
    case 'wizard':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 1, 13, 3);
        s.poly([[hx - 3, hy], [hx + 10, hy], [hx + 4, hy - 10], [hx - 5, hy - 15], [hx + 1, hy - 9]]);
      }, c.dark);
      d.fill((s) => s.poly([[hx - 2, hy - 2], [hx + 9, hy - 2], [hx + 8, hy - 4], [hx - 1, hy - 4]]), c.accent, { noEdge: true });
      d.fill((s) => s.ellipse(hx + 3, hy - 3, 1.6, 1.6), GOLD, { gloss: true });
      break;
    case 'tall':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 1, 13, 3);
        s.poly([[hx - 4, hy], [hx + 11, hy], [hx + 6, hy - 18], [hx + 1, hy - 21], [hx + 2, hy - 14]]);
      }, c.dark);
      for (const [x, y] of [[hx + 3, hy - 4], [hx + 6, hy - 10], [hx + 1, hy - 8]] as const) {
        d.dot(x, y, GOLD);
        d.dot(x + 1, y, '#fff6c0');
      }
      break;
    case 'helmet':
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 4, 9.5, 9);
        s.rect(hx + 6, hy + 8, 8, 6, false);
      }, STEEL, { gloss: true });
      d.fill((s) => s.rect(hx + 6, hy + 6, 8, 2), '#3a3a52', { flat: true }); // スリット
      d.fill((s) => s.poly([[hx + 1, hy - 4], [hx - 7, hy - 9 + step], [hx - 9, hy - 3 + step], [hx - 1, hy - 1]]), c.accent);
      break;
    case 'beret':
      d.fill((s) => s.ellipse(hx + 2, hy, 9, 3.5), c.light);
      d.fill((s) => s.line(hx - 4, hy - 1, hx - 10, hy - 9, 1), WHITE);
      break;
    case 'ranger':
      d.fill((s) => {
        s.ellipse(hx + 3, hy, 9, 4);
        s.poly([[hx + 6, hy + 1], [hx + 16, hy + 2], [hx + 7, hy + 4]]);
      }, '#3f6a3a');
      d.fill((s) => s.line(hx - 3, hy - 1, hx - 9, hy - 10, 1), '#e84a3a');
      break;
    case 'crown':
      d.fill((s) => {
        s.rect(hx - 2, hy, 13, 3);
        s.poly([[hx + 2, hy], [hx + 4, hy - 4], [hx + 6, hy]]);
      }, GOLD, { gloss: true });
      d.fill((s) => s.ellipse(hx + 4, hy + 1, 1.5, 1.5), '#ff4d6a', { gloss: true });
      break;
    case 'veil':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 3, 10, 8);
        s.rect(hx + 2, hy + 2, 14, 14, false);
        s.rect(hx - 7, hy + 3, 8, 16);
      }, WHITE);
      d.fill((s) => s.rect(hx - 6, hy - 1, 15, 2), GOLD, { noEdge: true });
      break;
    case 'tricorn': {
      // つば広帽子（銃士）
      d.fill((s) => {
        s.ellipse(hx + 4, hy + 1, 14, 3);
        s.poly([[hx - 3, hy], [hx + 11, hy], [hx + 9, hy - 7], [hx + 4, hy - 5], [hx - 1, hy - 7]]);
      }, '#4a2a1a');
      d.fill((s) => s.rect(hx - 2, hy - 2, 13, 2), c.dark, { noEdge: true });
      break;
    }
    case 'goggles':
      // 額のゴーグル（錬金術師）
      d.fill((s) => s.rect(hx - 4, hy + 1, 17, 2), '#5a3a20');
      d.fill((s) => s.ellipse(hx + 4, hy + 1, 3, 2.6), '#c8a050', { gloss: true });
      d.fill((s) => s.ellipse(hx + 10, hy + 1, 3, 2.6), '#c8a050', { gloss: true });
      d.fill((s) => s.ellipse(hx + 4, hy + 1, 1.6, 1.4), '#9af0c0', { flat: true });
      d.fill((s) => s.ellipse(hx + 10, hy + 1, 1.6, 1.4), '#9af0c0', { flat: true });
      break;
    case 'horns':
      // 曲がった角（召喚士）
      d.fill((s) => s.poly([[hx - 1, hy + 1], [hx - 6, hy - 5], [hx - 4, hy - 12], [hx - 1, hy - 7], [hx + 2, hy - 1]]), '#3a2440');
      d.fill((s) => s.poly([[hx + 7, hy - 1], [hx + 10, hy - 8], [hx + 14, hy - 11], [hx + 12, hy - 5], [hx + 10, hy + 1]]), '#4a2e52');
      d.fill((s) => s.ellipse(hx + 4, hy - 1, 1.6, 1.6), c.accent, { gloss: true }); // 額の宝石
      break;
    case 'none':
      break;
  }
  if (look.halo) d.fill((s) => {
    s.ellipse(hx + 3, hy - 7, 8, 2.5);
    s.ellipse(hx + 3, hy - 7, 5.5, 1.2, false);
  }, '#ffe14d', { gloss: true });
  if (look.beard) d.fill((s) => s.poly([[hx + 1, hy + 10], [hx + 13, hy + 10], [hx + 9, hy + 22], [hx + 5, hy + 19]]), typeof look.beard === 'string' ? look.beard : '#e8e8f4');
  if (look.scarf) {
    d.fill((s) => s.rect(hx - 1, hy + 14, 14, 4), '#d03040');
    d.fill((s) => s.poly([[hx - 1, hy + 14], [hx - 12, hy + 16 + step * 2], [hx - 11, hy + 19 + step * 2], [hx - 1, hy + 18]]), '#d03040');
  }
  // 手前の腕（武器を持つ手＝照準の回転中心）
  const handX = OX + 8;
  const handY = G - 24;
  d.fill((s) => s.line(bx + 10, neckY + 3, handX - 1, handY + 1, 2.4), look.armor ? STEEL : shade(body, 1.08), look.armor ? { gloss: true } : {});
  d.fill((s) => s.rect(handX - 4, handY - 1.5, 2, 3), GOLD, { gloss: true }); // 袖口
  d.fill((s) => s.ellipse(handX, handY, 2.2, 2.2), skin);
  if (look.shield) {
    d.fill((s) => s.poly([[OX + 6, G - 34], [OX + 18, G - 34], [OX + 18, G - 16], [OX + 12, G - 9], [OX + 6, G - 16]]), c.light, { gloss: true });
    d.fill((s) => s.poly([[OX + 8, G - 32], [OX + 16, G - 32], [OX + 16, G - 17], [OX + 12, G - 12], [OX + 8, G - 17]]), c.mid, { noEdge: true });
    d.fill((s) => {
      s.rect(OX + 11, G - 30, 2, 15);
      s.rect(OX + 9, G - 26, 6, 2);
    }, GOLD, { gloss: true });
  }
}

// ---------- モンスター ----------
interface GoblinLook {
  kind: 'archer' | 'bomber' | 'shaman' | 'spear';
}
const GOBLIN = '#7cb444';
function drawGoblin(d: Painter, c: TeamPalette, frame: number, look: GoblinLook) {
  const step = frame % 2;
  const bx = OX - 6;
  const skin = look.kind === 'shaman' ? '#8ab060' : GOBLIN;
  if (look.kind === 'archer') {
    d.fill((s) => s.poly([[bx - 1, G - 26], [bx + 2, G - 27], [bx + 5, G - 13], [bx + 2, G - 12]]), LEATHER);
    d.fill((s) => s.line(bx + 1, G - 27, bx - 1, G - 32, 0.5), '#d8d0b0', { flat: true });
  }
  if (look.kind === 'bomber') {
    d.fill((s) => s.ellipse(bx, G - 17, 5, 5), '#4a4058'); // 背中の爆弾袋
    d.fill((s) => s.line(bx - 1, G - 22, bx - 3, G - 26, 0.6), '#d8b070', { flat: true });
    d.dot(bx - 3, G - 27, '#ffb030');
  }
  // 奥の腕
  d.fill((s) => s.line(bx + 3, G - 20, bx + 1, G - 12, 1.8), shade(skin, 0.75));
  // 脚（がに股）
  const lx = step ? 1 : 0;
  d.fill((s) => s.poly([[bx + 2, G - 9], [bx + 6, G - 9], [bx + 3 - lx, G - 1], [bx - 1 - lx, G - 1]]), shade(skin, 0.8));
  d.fill((s) => s.poly([[bx + 6, G - 9], [bx + 10, G - 9], [bx + 13 + lx, G - 1], [bx + 9 + lx, G - 1]]), skin);
  d.rect(bx - 2 - lx, G - 1, 6, 1, '#3a2a1a');
  d.rect(bx + 9 + lx, G - 1, 6, 1, '#3a2a1a');
  // 胴（ずんぐり）
  d.fill((s) => s.ellipse(bx + 6, G - 15, 7, 7), skin);
  // 腰布（チーム色のぼろ布）
  d.fill((s) => s.poly([[bx - 1, G - 13], [bx + 13, G - 13], [bx + 12, G - 6], [bx + 9, G - 8], [bx + 6, G - 5], [bx + 3, G - 8], [bx, G - 6]]), c.mid);
  d.fill((s) => s.rect(bx - 1, G - 14, 14, 2), LEATHER);
  if (look.kind === 'shaman') {
    // 骨の首飾り
    for (let i = 0; i < 5; i++) d.fill((s) => s.ellipse(bx + 2 + i * 2.5, G - 20 + Math.abs(i - 2) * -0.6, 1.2, 1.2), '#efe6c8');
  }
  // 頭（大きめ、とがった耳、大きな鼻）
  const hx = OX - 5;
  const hy = G - 34;
  d.fill((s) => s.poly([[hx - 1, hy + 5], [hx - 11, hy + 1], [hx - 2, hy + 9]]), shade(skin, 0.9)); // 奥の耳
  d.fill((s) => s.ellipse(hx + 4, hy + 7, 8.5, 7.5), skin);
  d.fill((s) => s.poly([[hx + 9, hy + 5], [hx + 18, hy + 1], [hx + 11, hy + 9]]), skin); // 手前の耳
  d.fill((s) => s.ellipse(hx + 11, hy + 9, 3, 2.5), shade(skin, 0.92)); // 鼻
  // 目（黄色く光る）・口
  d.rect(hx + 3, hy + 5, 3, 2, '#ffe14d');
  d.dot(hx + 5, hy + 5, '#201810');
  d.rect(hx + 8, hy + 5, 2, 2, '#ffe14d');
  d.dot(hx + 9, hy + 5, '#201810');
  d.rect(hx + 2, hy + 3, 4, 1, shade(skin, 0.55)); // しかめた眉
  d.rect(hx + 3, hy + 11, 7, 2, '#4a1a1a');
  d.dot(hx + 4, hy + 11, WHITE);
  d.dot(hx + 8, hy + 11, WHITE);
  switch (look.kind) {
    case 'spear':
    case 'archer':
      d.fill((s) => {
        s.ellipse(hx + 3, hy + 2, 8, 3.5);
        s.poly([[hx - 4, hy + 2], [hx - 10, hy + 5 + step], [hx - 4, hy + 5]]);
      }, c.light);
      break;
    case 'bomber':
      d.fill((s) => s.rect(hx - 4, hy + 3, 16, 2), LEATHER);
      d.fill((s) => s.ellipse(hx + 7, hy + 5, 3, 3), '#9ad0e0', { gloss: true });
      d.fill((s) => s.ellipse(hx + 2, hy + 1, 7, 3), shade(c.mid, 0.8));
      break;
    case 'shaman':
      // 頭蓋骨の仮面と羽根飾り
      for (let i = 0; i < 3; i++) d.fill((s) => s.poly([[hx + i * 3, hy + 1], [hx - 4 + i * 4, hy - 9 + i], [hx + 2 + i * 3, hy]]), i === 1 ? c.accent : c.light);
      d.fill((s) => s.ellipse(hx + 5, hy + 2, 7, 4), '#efe6c8');
      d.rect(hx + 4, hy + 2, 2, 2, '#2a1a1a');
      d.rect(hx + 8, hy + 2, 2, 2, '#2a1a1a');
      break;
  }
  // 手前の腕
  const handX = OX + 8;
  const handY = G - 18;
  d.fill((s) => s.line(bx + 9, G - 20, handX - 1, handY + 1, 1.9), skin);
  d.fill((s) => s.ellipse(handX, handY, 2, 2), skin);
}

interface OrcLook {
  chief?: boolean;
}
const ORC = '#6f9a58';
function drawOrc(d: Painter, c: TeamPalette, frame: number, look: OrcLook) {
  const step = frame % 2;
  const skin = look.chief ? '#5f8a50' : ORC;
  const bx = OX - 11;
  if (look.chief) {
    // 毛皮のマント
    d.fill((s) => s.poly([[bx + 2, G - 44], [bx + 14, G - 44], [bx + 6, G - 10], [bx - 6 - step, G - 6], [bx - 4, G - 30]]), '#7a5a3a');
    d.fill((s) => s.ellipse(bx + 6, G - 43, 9, 4), '#c8b090');
  }
  // 奥の腕（太い）
  d.fill((s) => s.line(bx + 4, G - 38, bx + 1, G - 20, 3.6), shade(skin, 0.72));
  d.fill((s) => s.ellipse(bx + 1, G - 18, 3.4, 3.4), shade(skin, 0.72));
  // 脚
  const lx = step ? 2 : 0;
  d.fill((s) => s.poly([[bx + 4, G - 16], [bx + 11, G - 16], [bx + 9 - lx, G - 4], [bx + 2 - lx, G - 4]]), shade('#5a4a3a', 0.8));
  d.fill((s) => s.poly([[bx + 12, G - 16], [bx + 19, G - 16], [bx + 22 + lx, G - 4], [bx + 15 + lx, G - 4]]), '#5a4a3a');
  d.fill((s) => s.rect(bx + 1 - lx, G - 5, 9, 5), '#3a2a20');
  d.fill((s) => s.rect(bx + 14 + lx, G - 5, 10, 5), '#3a2a20');
  // 胴（筋肉質）
  d.fill((s) => s.poly([[bx - 1, G - 43], [bx + 24, G - 43], [bx + 19, G - 16], [bx + 4, G - 16]]), skin);
  d.fill((s) => s.ellipse(bx + 12, G - 43, 7, 3), shade(skin, 0.8), { noEdge: true }); // 首の付け根
  d.fill((s) => s.ellipse(bx + 15, G - 34, 5, 4), lift(skin, 0.1), { noEdge: true }); // 胸筋
  d.fill((s) => s.line(bx + 15, G - 29, bx + 15, G - 20, 0.5), shade(skin, 0.7), { flat: true }); // 腹筋
  d.fill((s) => s.line(bx + 12, G - 25, bx + 18, G - 25, 0.5), shade(skin, 0.7), { flat: true });
  // 革の胴当て・ベルト・腰布（チーム色）
  d.fill((s) => s.poly([[bx + 2, G - 42], [bx + 7, G - 42], [bx + 20, G - 20], [bx + 15, G - 20]]), LEATHER);
  d.fill((s) => s.rect(bx + 1, G - 20, 22, 4), '#5a3a24');
  d.fill((s) => s.ellipse(bx + 12, G - 18, 3, 2.5), STEEL, { gloss: true });
  d.fill((s) => s.poly([[bx + 6, G - 16], [bx + 18, G - 16], [bx + 16, G - 6], [bx + 12, G - 9], [bx + 8, G - 6]]), c.mid);
  // 肩当て（とげ付き）
  d.fill((s) => {
    s.ellipse(bx + 5, G - 41, 7, 5);
    s.poly([[bx + 1, G - 44], [bx - 1, G - 51], [bx + 4, G - 45]]);
    s.poly([[bx + 6, G - 45], [bx + 7, G - 52], [bx + 10, G - 44]]);
  }, STEEL, { gloss: true });
  // 頭（受け口と牙）
  const hx = OX - 3;
  const hy = G - 56;
  d.fill((s) => s.ellipse(hx + 4, hy + 8, 8.5, 8), skin);
  d.fill((s) => s.poly([[hx - 3, hy + 6], [hx - 9, hy + 3], [hx - 4, hy + 10]]), shade(skin, 0.9)); // 耳
  d.fill((s) => s.poly([[hx + 1, hy + 11], [hx + 14, hy + 10], [hx + 13, hy + 17], [hx + 2, hy + 17]]), shade(skin, 0.95)); // あご
  d.fill((s) => s.rect(hx + 1, hy + 4, 13, 2), shade(skin, 0.6), { flat: true }); // 太い眉
  d.rect(hx + 3, hy + 6, 3, 2, '#ff4030');
  d.rect(hx + 9, hy + 6, 3, 2, '#ff4030');
  d.dot(hx + 4, hy + 6, '#ffd0a0');
  d.dot(hx + 10, hy + 6, '#ffd0a0');
  d.rect(hx + 10, hy + 9, 3, 2, shade(skin, 0.7)); // 鼻
  d.fill((s) => s.poly([[hx + 4, hy + 13], [hx + 6, hy + 13], [hx + 5, hy + 9]]), '#f4ecd0');
  d.fill((s) => s.poly([[hx + 10, hy + 13], [hx + 12, hy + 13], [hx + 11, hy + 9]]), '#f4ecd0');
  d.rect(hx + 3, hy + 14, 10, 1, '#3a1a1a');
  if (look.chief) {
    // 角付きの兜
    d.fill((s) => {
      s.ellipse(hx + 4, hy + 3, 9.5, 5.5);
      s.rect(hx - 6, hy + 3, 22, 6, false);
    }, '#6a6a80', { gloss: true });
    d.fill((s) => s.poly([[hx - 4, hy + 2], [hx - 10, hy - 8], [hx - 7, hy - 11], [hx - 1, hy - 1]]), '#efe6c8');
    d.fill((s) => s.poly([[hx + 10, hy + 1], [hx + 14, hy - 9], [hx + 17, hy - 9], [hx + 13, hy + 2]]), '#efe6c8');
    d.fill((s) => s.rect(hx - 4, hy + 2, 17, 2), c.accent, { noEdge: true });
  } else {
    // モヒカン（チーム色）
    d.fill((s) => s.poly([[hx - 2, hy + 2], [hx + 1, hy - 6], [hx + 6, hy - 7], [hx + 9, hy - 1], [hx + 4, hy + 1]]), c.light);
  }
  // 手前の腕
  const handX = OX + 12;
  const handY = G - 28;
  d.fill((s) => s.line(bx + 18, G - 38, handX - 1, handY + 1, 3.6), skin);
  d.fill((s) => s.rect(handX - 5, handY - 1, 5, 4), '#5a3a24'); // 腕輪
  d.fill((s) => s.ellipse(handX, handY, 3, 3), skin);
}

const TROLL = '#8a9cae';
function drawTroll(d: Painter, c: TeamPalette, frame: number) {
  const step = frame % 2;
  const bx = OX - 14;
  // 奥の腕（地面に届くほど長い）
  d.fill((s) => s.line(bx + 6, G - 44, bx, G - 10, 4.2), shade(TROLL, 0.7));
  d.fill((s) => s.ellipse(bx, G - 7, 4.5, 4), shade(TROLL, 0.7));
  // 脚（短く太い）
  const lx = step ? 2 : 0;
  d.fill((s) => s.ellipse(bx + 9 - lx, G - 7, 6, 7.5), shade(TROLL, 0.78));
  d.fill((s) => s.ellipse(bx + 21 + lx, G - 7, 6.5, 7.5), TROLL);
  d.rect(bx + 3 - lx, G - 1, 12, 1, '#4a5260');
  d.rect(bx + 15 + lx, G - 1, 13, 1, '#4a5260');
  // 胴（猫背の大きな塊）
  d.fill((s) => s.ellipse(bx + 15, G - 29, 15, 17), TROLL);
  d.fill((s) => s.ellipse(bx + 19, G - 23, 8, 9), lift(TROLL, 0.25), { noEdge: true }); // 腹
  // 背中の苔と岩のこぶ
  d.fill((s) => s.ellipse(bx + 7, G - 43, 7, 4), '#5a8a4a');
  d.fill((s) => s.ellipse(bx + 3, G - 37, 3, 3), '#7a7a70');
  d.fill((s) => s.ellipse(bx + 11, G - 46, 2.5, 2.5), '#7a7a70');
  // 腰布（チーム色）
  d.fill((s) => s.poly([[bx + 6, G - 18], [bx + 27, G - 18], [bx + 25, G - 9], [bx + 18, G - 12], [bx + 10, G - 9]]), c.mid);
  d.fill((s) => s.rect(bx + 5, G - 20, 23, 3), LEATHER);
  // 頭（胴に埋まって前に突き出す）
  const hx = OX + 5;
  const hy = G - 58;
  d.fill((s) => s.ellipse(hx + 4, hy + 8, 9, 8.5), lift(TROLL, 0.12));
  d.fill((s) => s.poly([[hx - 4, hy + 6], [hx - 10, hy + 2], [hx - 5, hy + 11]]), TROLL); // 耳
  d.fill((s) => s.rect(hx, hy + 4, 12, 2), shade(TROLL, 0.5), { flat: true }); // 眉
  d.rect(hx + 2, hy + 6, 3, 3, '#ffd84d');
  d.rect(hx + 8, hy + 6, 3, 3, '#ffd84d');
  d.dot(hx + 3, hy + 7, '#2a2010');
  d.dot(hx + 9, hy + 7, '#2a2010');
  d.fill((s) => s.ellipse(hx + 11, hy + 11, 3.5, 3), shade(TROLL, 0.85)); // 大きな鼻
  d.fill((s) => s.rect(hx + 1, hy + 14, 10, 3), '#3a2a3a');
  d.fill((s) => s.poly([[hx + 2, hy + 17], [hx + 4, hy + 17], [hx + 3, hy + 12]]), '#f4ecd0', { flat: true });
  d.fill((s) => s.poly([[hx + 8, hy + 17], [hx + 10, hy + 17], [hx + 9, hy + 12]]), '#f4ecd0', { flat: true });
  d.fill((s) => s.poly([[hx - 5, hy + 3], [hx + 1, hy - 2], [hx + 10, hy], [hx + 4, hy + 3]]), '#5a8a4a'); // 苔の髪
  // 手前の腕
  const handX = OX + 14;
  const handY = G - 26;
  d.fill((s) => s.line(bx + 20, G - 36, handX - 1, handY + 1, 4.2), TROLL);
  d.fill((s) => s.ellipse(handX, handY, 3.8, 3.6), TROLL);
}

/** 羽根を扇状に並べた翼。root から角度 a0→a1（ラジアン、画面座標）に長さ len、羽根 n 枚 */
function featherWing(d: Painter, rx: number, ry: number, a0: number, a1: number, len: number, n: number, col: string, tip: string) {
  const at = (i: number) => a0 + ((a1 - a0) * i) / (n - 1);
  const lenOf = (i: number) => len * (1 - (0.5 * i) / (n - 1)); // 前縁側（初列風切）が最も長い
  // 翼全体のシルエット（羽根先はギザギザ）
  const pts: [number, number][] = [[rx, ry]];
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const l = lenOf(i);
    pts.push([rx + Math.cos(a) * l, ry + Math.sin(a) * l]);
    if (i < n - 1) {
      const m = (a + at(i + 1)) / 2;
      const ml = (l + lenOf(i + 1)) / 2 - 4;
      pts.push([rx + Math.cos(m) * ml, ry + Math.sin(m) * ml]);
    }
  }
  d.fill((s) => s.poly(pts), col);
  // 雨覆い（付け根側の明るい羽毛）
  d.fill((s) => {
    const p2: [number, number][] = [[rx, ry]];
    for (let i = 0; i < n; i++) p2.push([rx + Math.cos(at(i)) * len * 0.45, ry + Math.sin(at(i)) * len * 0.45]);
    s.poly(p2);
  }, lift(col, 0.22), { noEdge: true });
  // 羽根の筋と先端
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const l = lenOf(i);
    d.fill((s) => s.line(rx + Math.cos(a) * len * 0.5, ry + Math.sin(a) * len * 0.5, rx + Math.cos(a) * (l - 2), ry + Math.sin(a) * (l - 2), 0.5), shade(col, 0.72), { flat: true });
    d.fill((s) => s.ellipse(rx + Math.cos(a) * (l - 3), ry + Math.sin(a) * (l - 3), 1.4, 1.4), tip, { flat: true });
  }
}

/** 皮膜の翼（飛竜） */
function membraneWing(d: Painter, rx: number, ry: number, a0: number, a1: number, len: number, col: string) {
  const fingers = [0, 0.33, 0.66, 1].map((t) => a0 + (a1 - a0) * t);
  const pts: [number, number][] = [[rx, ry]];
  fingers.forEach((a, i) => {
    const l = len * (i === 0 ? 1 : 0.9 - i * 0.08);
    pts.push([rx + Math.cos(a) * l, ry + Math.sin(a) * l]);
    if (i < fingers.length - 1) {
      const m = (a + fingers[i + 1]) / 2;
      pts.push([rx + Math.cos(m) * l * 0.84, ry + Math.sin(m) * l * 0.84]);
    }
  });
  d.fill((s) => s.poly(pts), col);
  d.fill((s) => {
    for (const a of fingers.slice(1)) s.line(rx, ry, rx + Math.cos(a) * len * 0.85, ry + Math.sin(a) * len * 0.85, 0.5);
  }, shade(col, 0.72), { flat: true });
  d.fill((s) => s.line(rx, ry, rx + Math.cos(a0) * len, ry + Math.sin(a0) * len, 1.3), shade(col, 0.8)); // 前縁の骨
}

function drawGriffin(d: Painter, c: TeamPalette, frame: number) {
  const up = frame % 2 === 0;
  const FUR = '#d8a040';
  const FEATHER = '#f2ecdc';
  const WING = '#9a6a3a';
  // 本体の中心（浮遊ユニット：足元原点から少し上に胴）
  const by = G - 20;
  // 奥の翼
  if (up) featherWing(d, OX - 2, by - 6, -1.75, -3.0, 30, 6, shade(WING, 0.72), shade(FEATHER, 0.8));
  else featherWing(d, OX - 2, by - 4, 2.45, 3.25, 26, 6, shade(WING, 0.72), shade(FEATHER, 0.8));
  // 尾（先に房）
  d.fill((s) => s.line(OX - 16, by - 2, OX - 26, by - 8, 1.2), FUR);
  d.fill((s) => s.ellipse(OX - 27, by - 9, 3, 3), shade(FUR, 0.7));
  // 後ろ脚（獅子）
  d.fill((s) => s.line(OX - 12, by + 3, OX - 14, by + 13, 2.5), shade(FUR, 0.8));
  d.fill((s) => s.line(OX - 7, by + 3, OX - 6, by + 13, 2.5), FUR);
  // 胴
  d.fill((s) => s.ellipse(OX - 5, by, 15, 8), FUR);
  d.fill((s) => s.ellipse(OX - 4, by + 4, 9, 3), lift(FUR, 0.3), { noEdge: true });
  // 鞍とベルト（チーム色）
  d.fill((s) => s.poly([[OX - 10, by - 8], [OX + 1, by - 8], [OX + 2, by + 4], [OX - 9, by + 4]]), c.mid);
  d.fill((s) => s.rect(OX - 10, by - 9, 12, 2), c.accent, { noEdge: true });
  // 前脚（鷲の脚と爪）
  d.fill((s) => s.line(OX + 5, by + 3, OX + 6, by + 13, 2), '#e8c060');
  d.fill((s) => s.line(OX + 9, by + 3, OX + 11, by + 12, 2), '#f0d070');
  for (const fx of [OX + 6, OX + 11]) d.fill((s) => s.poly([[fx - 3, by + 13], [fx + 3, by + 13], [fx + 4, by + 16], [fx - 2, by + 15]]), '#3a3a4a');
  // 首と頭（白い羽毛）
  d.fill((s) => s.poly([[OX + 2, by - 6], [OX + 10, by - 12], [OX + 16, by - 4], [OX + 8, by + 4]]), FEATHER);
  d.fill((s) => s.ellipse(OX + 13, by - 14, 7, 6), FEATHER);
  d.fill((s) => s.poly([[OX + 7, by - 17], [OX + 2, by - 23], [OX + 9, by - 19]]), FEATHER); // 冠羽
  d.fill((s) => s.poly([[OX + 18, by - 17], [OX + 26, by - 13], [OX + 22, by - 9], [OX + 18, by - 10]]), '#ffc43d', { gloss: true }); // くちばし
  d.dot(OX + 22, by - 11, '#7a4a10');
  d.rect(OX + 14, by - 17, 3, 3, '#1c1830');
  d.dot(OX + 14, by - 17, '#ffffff');
  d.rect(OX + 13, by - 18, 5, 1, '#8a6a4a');
  // 手前の翼（羽ばたき）
  if (up) featherWing(d, OX - 5, by - 5, -1.55, -3.0, 40, 7, WING, FEATHER);
  else featherWing(d, OX - 5, by - 3, 2.25, 3.2, 34, 7, WING, FEATHER);
}

function drawWyvernRider(d: Painter, c: TeamPalette, frame: number) {
  const up = frame % 2 === 0;
  const SC = '#4a9a5a';
  const by = G - 20;
  if (up) membraneWing(d, OX - 2, by - 6, -1.3, -2.5, 30, shade(SC, 0.62));
  else membraneWing(d, OX - 2, by - 3, 2.4, 3.3, 26, shade(SC, 0.62));
  d.fill((s) => s.poly([[OX - 14, by - 2], [OX - 30, by - 6], [OX - 34, by - 2], [OX - 14, by + 4]]), SC); // 尾
  d.fill((s) => s.line(OX - 8, by + 4, OX - 10, by + 13, 2.4), shade(SC, 0.8));
  d.fill((s) => s.line(OX + 4, by + 4, OX + 5, by + 13, 2.4), SC);
  d.fill((s) => s.ellipse(OX - 3, by, 14, 7), SC);
  d.fill((s) => s.ellipse(OX - 2, by + 4, 9, 3), '#d8e09a', { noEdge: true });
  d.fill((s) => s.poly([[OX + 6, by - 4], [OX + 13, by - 14], [OX + 18, by - 12], [OX + 12, by + 2]]), SC); // 首
  d.fill((s) => s.poly([[OX + 12, by - 18], [OX + 26, by - 14], [OX + 26, by - 10], [OX + 14, by - 9]]), SC); // 頭
  d.fill((s) => s.poly([[OX + 13, by - 18], [OX + 8, by - 24], [OX + 16, by - 18]]), '#e8e0c0'); // 角
  d.rect(OX + 18, by - 16, 2, 2, '#ffe14d');
  d.rect(OX + 21, by - 11, 5, 1, '#ff6a3d');
  d.fill((s) => s.poly([[OX - 9, by - 8], [OX + 3, by - 8], [OX + 3, by - 2], [OX - 9, by - 2]]), c.mid); // 鞍
  // 手前の翼
  if (up) membraneWing(d, OX - 6, by - 5, -1.15, -2.3, 34, lift(SC, 0.08));
  else membraneWing(d, OX - 6, by - 2, 2.2, 3.15, 30, lift(SC, 0.08));
  // 騎士（上半身）
  const kx = OX - 5;
  const ky = by - 8;
  d.fill((s) => s.poly([[kx - 3, ky - 14], [kx + 7, ky - 14], [kx + 8, ky], [kx - 4, ky]]), STEEL, { gloss: true });
  d.fill((s) => s.rect(kx - 4, ky - 3, 12, 3), c.dark);
  d.fill((s) => {
    s.ellipse(kx + 2, ky - 20, 7, 7);
  }, STEEL, { gloss: true });
  d.fill((s) => s.rect(kx + 3, ky - 21, 6, 2), '#3a3a52', { flat: true });
  d.fill((s) => s.poly([[kx, ky - 26], [kx - 7, ky - 30 + (up ? 0 : 2)], [kx - 8, ky - 24], [kx - 1, ky - 23]]), c.accent);
  // 槍を持つ手（照準の中心）
  const handX = OX + 8;
  const handY = G - 42;
  d.fill((s) => s.line(kx + 5, ky - 12, handX - 1, handY + 1, 2.2), STEEL, { gloss: true });
  d.fill((s) => s.ellipse(handX, handY, 2, 2), '#5a3a24');
}

/** ボス：紫晶竜。キャンバスは通常より大きい（DCW×DCH）。座標は等倍時の寸法で、足元中央 (X, Gd) */
const DCW = 380;
const DCH = 290;
function drawDragon(d: Painter, frame: number) {
  const X = DCW / 2;
  const Gd = DCH;
  const SC = '#4e3ca6';
  const DARK = '#2e2266';
  const BELLY = '#c8a4ec';
  const SPIKE = '#e4bcff';
  const MEM = '#6a46b8';
  const HORN = '#ece6f4';
  const flap = frame % 2 ? 0.18 : 0;
  // 奥の翼
  membraneWing(d, X - 12, Gd - 88, -1.3 + flap, -2.65 + flap, 92, shade(MEM, 0.62));
  // 尾（先細り、背にとげ）
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const tx = X - 48 - 76 * t;
    const ty = Gd - 40 + 34 * t - Math.sin(t * Math.PI) * 10;
    d.fill((s) => s.ellipse(tx, ty, 14 * (1 - t) + 3, 12 * (1 - t) + 2.5), i % 2 ? SC : shade(SC, 0.96), { noEdge: i > 0 && i < 24 });
    if (i % 4 === 2) d.fill((s) => s.poly([[tx - 4, ty - 10 * (1 - t) - 2], [tx + 1, ty - 12 * (1 - t) - 9], [tx + 4, ty - 10 * (1 - t) - 2]]), SPIKE);
  }
  d.fill((s) => s.poly([[X - 124, Gd - 8], [X - 134, Gd - 16], [X - 130, Gd - 2]]), SPIKE); // 尾の先
  // 後ろ脚
  d.fill((s) => s.ellipse(X - 40, Gd - 38, 20, 23), shade(SC, 0.85));
  d.fill((s) => s.poly([[X - 52, Gd - 30], [X - 34, Gd - 30], [X - 36, Gd - 4], [X - 50, Gd - 4]]), shade(SC, 0.8));
  for (const cx of [X - 54, X - 46, X - 38]) d.fill((s) => s.poly([[cx, Gd - 6], [cx + 6, Gd - 6], [cx + 8, Gd], [cx - 1, Gd]]), HORN);
  // 胴
  d.fill((s) => s.ellipse(X - 6, Gd - 60, 56, 30), SC);
  d.fill((s) => s.ellipse(X - 2, Gd - 42, 46, 13), BELLY, { noEdge: true });
  for (let bx = X - 40; bx < X + 38; bx += 7) d.fill((s) => s.line(bx, Gd - 50, bx + 2, Gd - 31, 0.5), shade(BELLY, 0.78), { flat: true });
  // 鱗の模様
  for (let i = 0; i < 26; i++) {
    const sx = X - 50 + ((i * 37) % 90);
    const sy = Gd - 82 + ((i * 23) % 30);
    d.fill((s) => s.ellipse(sx, sy, 3, 2), lift(SC, 0.18), { noEdge: true });
    d.dot(sx + 1, sy + 2, DARK);
  }
  // 背のとげ
  for (let i = 0; i < 8; i++) {
    const sx = X - 46 + i * 11;
    const sy = Gd - 88 - Math.sin((i / 7) * Math.PI) * 4;
    d.fill((s) => s.poly([[sx - 4, sy + 3], [sx + 1, sy - 10 - (i % 2) * 4], [sx + 5, sy + 3]]), SPIKE);
  }
  // 首（頭を低く前へ突き出す）
  const neck: [number, number, number][] = [
    [X + 30, Gd - 72, 17],
    [X + 46, Gd - 70, 15],
    [X + 60, Gd - 63, 13],
    [X + 72, Gd - 54, 12],
  ];
  for (let i = 0; i < neck.length - 1; i++) {
    const [x0, y0, r0] = neck[i];
    const [x1, y1] = neck[i + 1];
    d.fill((s) => s.line(x0, y0, x1, y1, r0), SC);
  }
  for (const [nx, ny, r] of neck) {
    d.fill((s) => s.poly([[nx - 3, ny - r + 2], [nx, ny - r - 7], [nx + 3, ny - r + 2]]), SPIKE);
    d.fill((s) => s.ellipse(nx + 2, ny + r * 0.55, r * 0.6, r * 0.35), BELLY, { noEdge: true });
  }
  // 前脚
  d.fill((s) => s.ellipse(X + 24, Gd - 40, 15, 17), lift(SC, 0.05));
  d.fill((s) => s.poly([[X + 16, Gd - 30], [X + 32, Gd - 30], [X + 34, Gd - 4], [X + 20, Gd - 4]]), SC);
  for (const cx of [X + 18, X + 26, X + 34]) d.fill((s) => s.poly([[cx, Gd - 6], [cx + 6, Gd - 6], [cx + 8, Gd], [cx - 1, Gd]]), HORN);
  // 頭（口を開けて炎を吐く）
  const jaw = frame % 2 ? 3 : 6;
  d.fill((s) => s.poly([[X + 72, Gd - 46], [X + 106, Gd - 44 + jaw], [X + 104, Gd - 38 + jaw], [X + 76, Gd - 34]]), shade(SC, 0.85)); // 下あご
  for (let tx = X + 82; tx < X + 104; tx += 5) d.fill((s) => s.poly([[tx, Gd - 44 + jaw * ((tx - X - 72) / 34)], [tx + 2, Gd - 48 + jaw * 0.5], [tx + 4, Gd - 44 + jaw * ((tx - X - 72) / 34)]]), '#fff6f0', { flat: true });
  d.fill((s) => s.poly([[X + 66, Gd - 62], [X + 90, Gd - 64], [X + 112, Gd - 54], [X + 114, Gd - 47], [X + 92, Gd - 46], [X + 70, Gd - 44]]), SC); // 上あご・頭骨
  for (let tx = X + 86; tx < X + 110; tx += 5) d.fill((s) => s.poly([[tx, Gd - 47], [tx + 2, Gd - 42], [tx + 4, Gd - 47]]), '#fff6f0', { flat: true });
  d.fill((s) => s.poly([[X + 78, Gd - 64], [X + 98, Gd - 61], [X + 96, Gd - 58], [X + 80, Gd - 59]]), DARK, { noEdge: true }); // 眉の隆起
  d.fill((s) => s.ellipse(X + 90, Gd - 56, 3.5, 2.5), '#ffe14d', { gloss: true }); // 目
  d.dot(X + 91, Gd - 56, '#7a2000');
  d.dot(X + 109, Gd - 53, DARK); // 鼻孔
  // 角（後ろへ反る）
  d.fill((s) => s.poly([[X + 70, Gd - 62], [X + 78, Gd - 64], [X + 58, Gd - 86], [X + 48, Gd - 92], [X + 60, Gd - 80]]), HORN);
  d.fill((s) => s.poly([[X + 78, Gd - 63], [X + 84, Gd - 64], [X + 72, Gd - 80], [X + 66, Gd - 84], [X + 72, Gd - 76]]), shade(HORN, 0.85));
  d.fill((s) => s.poly([[X + 70, Gd - 46], [X + 58, Gd - 40], [X + 72, Gd - 42]]), SPIKE); // ほおのとげ
  // 口の中の炎
  d.fill((s) => s.ellipse(X + 104, Gd - 44 + jaw / 2, 4, 2 + jaw / 3), '#ffb040', { flat: true });
  d.fill((s) => s.ellipse(X + 105, Gd - 44 + jaw / 2, 2, 1 + jaw / 6), '#fff0a0', { flat: true });
  // 手前の翼（大きく広げる）
  membraneWing(d, X - 6, Gd - 86, -1.0 + flap, -2.45 + flap, 120, MEM);
  d.fill((s) => s.ellipse(X - 6, Gd - 86, 6, 6), SC); // 翼の付け根
}

// ---------- 外見の定義 ----------
type Look =
  | { type: 'human'; look: HumanLook }
  | { type: 'goblin'; look: GoblinLook }
  | { type: 'orc'; look: OrcLook }
  | { type: 'troll' }
  | { type: 'griffin' }
  | { type: 'wyvern' }
  | { type: 'dragon' };

const LOOKS: Record<TankId, Look> = {
  storm: { type: 'human', look: { hat: 'hood', hair: '#7a4a24', cape: 'team', quiver: true, trim: LEATHER, pants: '#4a3a28' } },
  vulcan: { type: 'human', look: { hat: 'wizard', hair: '#a070d8', hairStyle: 'long', robe: true, eyes: '#6a2aa0' } },
  phantom: { type: 'human', look: { hat: 'hoodDark', hair: '#14141e', cape: '#1a1a2a', scarf: true, pants: '#1e1e2e', trim: '#2a2a3e' } },
  storm_blaze: { type: 'human', look: { hat: 'none', hair: '#e0502a', hairStyle: 'spiky', cape: 'team', quiver: true, eyes: '#8a2a10' } },
  vulcan_titan: { type: 'human', look: { hat: 'goggles', hair: '#d08a3a', hairStyle: 'spiky', trim: '#6a4424', pants: '#4a3420', potions: true, eyes: '#2a6a3a' } },
  phantom_mirage: { type: 'human', look: { hat: 'tricorn', hair: '#4a2a18', cape: 'team', trim: '#5a3420', pants: '#3a2a20', eyes: '#3a2010' } },
  storm_zenith: { type: 'human', look: { hat: 'crown', hair: '#f4d060', hairStyle: 'spiky', cape: '#c02a3a', armor: true, eyes: '#2a5aa0' } },
  vulcan_meteor: { type: 'human', look: { hat: 'tall', hair: '#eeeef8', hairStyle: 'long', robe: true, beard: true, eyes: '#6a2a9a' } },
  phantom_nocturne: { type: 'human', look: { hat: 'hoodDark', hair: '#14141e', cape: '#1a1a2a', pants: '#1e1e2e', trim: '#2a2a3e' } },
  guardian: { type: 'human', look: { hat: 'helmet', hair: '#6a4a2a', armor: true, shield: true, cape: 'team', pants: '#3a3a4a' } },
  medic: { type: 'human', look: { hat: 'veil', hair: '#f4e0a0', hairStyle: 'long', robe: true, eyes: '#3a7a9a' } },
  commander: { type: 'human', look: { hat: 'horns', hair: '#8a3ab0', hairStyle: 'long', robe: true, cape: 'team', eyes: '#d040ff' } },
  striker: { type: 'wyvern' },
  goblin_archer: { type: 'goblin', look: { kind: 'archer' } },
  goblin_bomber: { type: 'goblin', look: { kind: 'bomber' } },
  goblin_shaman: { type: 'goblin', look: { kind: 'shaman' } },
  orc_warrior: { type: 'orc', look: {} },
  orc_chief: { type: 'orc', look: { chief: true } },
  troll: { type: 'troll' },
  griffin: { type: 'griffin' },
  dragon: { type: 'dragon' },
};

export function isFlyerLook(id: TankId) {
  const t = LOOKS[id].type;
  return t === 'griffin' || t === 'wyvern' || t === 'dragon';
}

/** 歩兵（不死身・自動で前進）：人間側は兜と鎧の槍兵、魔物側はゴブリンの槍兵。槍は絵に含める */
export function drawInfantry(pal: TeamPalette, frame: number, monster: boolean): Pix {
  const d = new Painter();
  if (monster) {
    drawGoblin(d, pal, frame, { kind: 'spear' });
    d.fill((s) => s.line(OX + 9, G - 6, OX + 11, G - 44, 0.9), '#7a4a26');
    d.fill((s) => s.poly([[OX + 9, G - 44], [OX + 11, G - 52], [OX + 13, G - 44]]), '#b8c0d4', { gloss: true });
  } else {
    drawHuman(d, pal, frame, { hat: 'helmet', hair: '#5a3a20', armor: true, cape: 'team', pants: '#3a3a4a' });
    d.fill((s) => s.line(OX + 7, G - 4, OX + 10, G - 58, 0.9), '#7a4a26');
    d.fill((s) => s.poly([[OX + 8, G - 58], [OX + 10.5, G - 68], [OX + 13, G - 58]]), '#d8dcec', { gloss: true });
    d.fill((s) => s.rect(OX + 7, G - 58, 6, 2), pal.accent, { flat: true });
  }
  d.p.outlineEdge();
  return d.p;
}

/** キャラクター1フレームを描く */
export function drawUnit(id: TankId, pal: TeamPalette, frame: number): Pix {
  const l = LOOKS[id];
  const d = l.type === 'dragon' ? new Painter(DCW * UNIT_SIZE, DCH * UNIT_SIZE) : new Painter();
  if (l.type === 'dragon') {
    // 巨竜：等倍の DCW×DCH 座標を原点基準で拡大し、キャンバス全体に描く
    d.ox = 0;
    d.oy = 0;
  }
  switch (l.type) {
    case 'human':
      drawHuman(d, pal, frame, l.look);
      break;
    case 'goblin':
      drawGoblin(d, pal, frame, l.look);
      break;
    case 'orc':
      drawOrc(d, pal, frame, l.look);
      break;
    case 'troll':
      drawTroll(d, pal, frame);
      break;
    case 'griffin':
      drawGriffin(d, pal, frame);
      break;
    case 'wyvern':
      drawWyvernRider(d, pal, frame);
      break;
    case 'dragon':
      drawDragon(d, frame);
      break;
  }
  d.p.outlineEdge();
  return d.p;
}

/** 戦闘不能の姿：後ろへ倒れて暗くなる（飛行ユニットは地面に落ちる） */
export function drawDowned(id: TankId, pal: TeamPalette): Pix {
  const src = drawUnit(id, pal, 0);
  src.map((col) => (col === OUTLINE ? col : shade(col, 0.45)));
  const out = new Pix(src.w, src.h);
  if (isFlyerLook(id)) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) out.set(x, y + 18, src.get(x, y));
    return out;
  }
  // 足元を軸に左へ90度倒す：(dx, dy) → (dy, -dx)
  let maxY = -Infinity;
  const pts: [number, number, string][] = [];
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const col = src.get(x, y);
      if (!col) continue;
      const dx = x - OX;
      const dy = y - G;
      const nx = OX + dy + 44;
      const ny = G - dx;
      pts.push([nx, ny, col]);
      maxY = Math.max(maxY, ny);
    }
  const shift = G - 1 - maxY;
  for (const [x, y, col] of pts) out.set(x, y + shift, col);
  return out;
}

// ---------- 手持ち武器 ----------
/** 武器キャンバス：原点（手の位置）は (2, 13)。右向き */
function weaponCanvasW(def: TankDef) {
  return Math.round((def.barrel.length + 4 * UNIT_SIZE) * RES);
}
export function weaponOriginX(def: TankDef) {
  return (2 * UNIT_SIZE) / weaponCanvasW(def);
}
export function drawWeapon(def: TankDef, pal: TeamPalette): Pix {
  // 武器も UNIT_SIZE 倍で描く（形の座標は等倍の長さで指定）
  const len = (def.barrel.length / UNIT_SIZE) * RES;
  const d = new BasePainter(weaponCanvasW(def), Math.round(26 * UNIT_SIZE));
  d.k = UNIT_SIZE;
  const y = 13;
  const style: BarrelStyle = def.barrelStyle;
  const WOOD = '#9a6236';
  switch (style) {
    case 'bow':
    case 'firebow': {
      const tip = style === 'firebow' ? '#ff9a3d' : '#d8dcec';
      d.fill((s) => s.line(2, y, len - 2, y, 0.5), '#e4d8b8', { flat: true }); // 矢柄
      d.fill((s) => s.poly([[len - 3, y - 2.5], [len + 3, y + 0.5], [len - 3, y + 3.5]]), tip, { gloss: true });
      d.fill((s) => s.poly([[1, y - 3], [6, y], [1, y + 3]]), pal.accent);
      // 弓（弧）と弦
      d.fill((s) => {
        for (let i = -11; i <= 11; i++) s.dot(7 + Math.round((1 - (i * i) / 121) * 6), y + i);
        for (let i = -11; i <= 11; i++) s.dot(8 + Math.round((1 - (i * i) / 121) * 6), y + i);
      }, style === 'firebow' ? '#b0402a' : WOOD);
      d.fill((s) => s.line(7, y - 11, 4, y, 0.5).line(4, y, 7, y + 11, 0.5), '#f0f0f8', { flat: true });
      if (style === 'firebow') d.fill((s) => s.ellipse(len, y, 2.5, 2.5), '#ffe14d', { flat: true });
      break;
    }
    case 'crossbow':
      d.fill((s) => s.rect(2, y - 1.5, len - 2, 4), WOOD);
      d.fill((s) => {
        for (let i = -10; i <= 10; i++) s.dot(len - 8 + Math.round(Math.abs(i) * 0.35), y + i);
        for (let i = -10; i <= 10; i++) s.dot(len - 7 + Math.round(Math.abs(i) * 0.35), y + i);
      }, '#5a6278');
      d.fill((s) => s.poly([[len - 4, y - 2], [len + 4, y + 0.5], [len - 4, y + 3]]), '#d8dcec', { gloss: true });
      break;
    case 'staff':
      d.fill((s) => s.line(2, y, len - 4, y, 1.4), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 5], [len - 3, y - 2], [len - 3, y + 2], [len - 8, y + 5], [len - 6, y]]), '#6a4024');
      d.fill((s) => s.ellipse(len - 1, y, 4.5, 4.5), pal.accent, { gloss: true });
      break;
    case 'holy':
      d.fill((s) => s.line(2, y, len - 4, y, 1.3), '#ece4cc');
      d.fill((s) => {
        s.ellipse(len - 1, y, 5, 5);
        s.ellipse(len - 1, y, 3, 3, false);
      }, GOLD, { gloss: true });
      d.fill((s) => s.ellipse(len - 1, y, 2, 2), '#9af0ff', { gloss: true });
      break;
    case 'dagger':
      d.fill((s) => s.rect(1, y - 1, 6, 3), '#4a2e1c');
      d.fill((s) => s.rect(7, y - 4, 2, 9), GOLD);
      d.fill((s) => s.poly([[9, y - 2], [len, y - 1], [len + 4, y + 0.5], [len, y + 2], [9, y + 3]]), '#dfe6f8', { gloss: true });
      break;
    case 'sword':
      d.fill((s) => s.rect(1, y - 1, 7, 3), '#4a2e1c');
      d.fill((s) => s.ellipse(1, y + 0.5, 2, 2), GOLD);
      d.fill((s) => s.rect(8, y - 6, 3, 13), GOLD, { gloss: true });
      d.fill((s) => s.poly([[11, y - 2.5], [len, y - 2.5], [len + 5, y + 0.5], [len, y + 3.5], [11, y + 3.5]]), '#eef4ff', { gloss: true });
      d.fill((s) => s.line(12, y + 0.5, len, y + 0.5, 0.5), '#9ad8ff', { flat: true });
      break;
    case 'lance':
      d.fill((s) => s.line(2, y, len - 6, y, 1.4), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 4], [len + 6, y + 0.5], [len - 8, y + 5]]), '#dfe6f8', { gloss: true });
      d.fill((s) => s.poly([[len - 14, y - 1], [len - 14, y - 9], [len - 6, y - 6]]), pal.accent); // 旗
      break;
    case 'lute':
      d.fill((s) => s.ellipse(7, y, 6, 6), '#c08848');
      d.fill((s) => s.ellipse(7, y, 1.6, 1.6), '#3a2414', { flat: true });
      d.fill((s) => s.rect(12, y - 1, len - 12, 3), '#6a4024');
      d.fill((s) => s.rect(len - 1, y - 3, 4, 7), '#4a2e1c');
      break;
    case 'axe':
      d.fill((s) => s.line(2, y, len - 2, y, 1.5), WOOD);
      d.fill((s) => s.poly([[len - 8, y - 2], [len - 4, y - 10], [len + 4, y - 8], [len + 2, y + 1], [len - 8, y + 2]]), '#b8c0d4', { gloss: true });
      d.fill((s) => s.poly([[len - 8, y - 2], [len - 13, y - 6], [len - 12, y + 1]]), '#8a92a8');
      break;
    case 'club':
      d.fill((s) => s.poly([[2, y - 2], [len - 8, y - 4], [len + 3, y - 7], [len + 5, y + 6], [len - 8, y + 4], [2, y + 2]]), '#8a5a34');
      for (const [x, yy] of [[len - 4, y - 5], [len, y + 5], [len + 3, y - 2]] as const) d.fill((s) => s.poly([[x - 1, yy], [x + 1, yy - 3], [x + 2, yy + 1]]), '#d8d0c0');
      break;
    case 'totem':
      d.fill((s) => s.line(2, y, len - 4, y, 1.2), '#e4dcc0');
      d.fill((s) => s.ellipse(len, y, 5, 4.5), '#efe6c8');
      d.rect(len, y - 2, 2, 2, '#2a1a1a');
      d.rect(len + 2, y - 2, 2, 2, '#2a1a1a');
      d.fill((s) => s.ellipse(len + 1, y + 3, 1.5, 1.5), pal.accent, { gloss: true });
      d.fill((s) => s.poly([[len - 6, y + 2], [len - 9, y + 10], [len - 4, y + 3]]), pal.light);
      break;
    case 'bomb':
      d.fill((s) => s.ellipse(len - 3, y, 5.5, 5.5), '#3a3448', { gloss: true });
      d.fill((s) => s.rect(len - 4, y - 7, 3, 2), '#7a7088');
      d.fill((s) => s.line(len - 3, y - 7, len, y - 11, 0.5), '#d8b070', { flat: true });
      d.dot(len + 1, y - 12, '#ffd84d');
      d.dot(len, y - 12, '#ff6a3d');
      break;
    case 'musket':
      // 銃：木の銃床・真鍮の金具・長い銃身
      d.fill((s) => s.poly([[0, y - 1], [8, y - 2], [10, y + 2], [3, y + 5], [0, y + 4]]), '#7a4a26');
      d.fill((s) => s.rect(8, y - 2.5, len - 8, 3), '#4a4a58', { gloss: true });
      d.fill((s) => s.rect(8, y + 0.5, len * 0.55, 2), '#8a5a30');
      d.fill((s) => s.rect(9, y - 3, 3, 1.5), GOLD, { flat: true });
      d.fill((s) => s.rect(len - 2, y - 3.5, 2, 1.5), GOLD, { flat: true });
      break;
    case 'flask':
      // 錬金術師の薬瓶（緑に光る液体）
      d.fill((s) => s.ellipse(len - 1, y + 1, 5, 5), '#d8f0e0', { gloss: true });
      d.fill((s) => s.ellipse(len - 1, y + 2.5, 3.8, 3), pal.accent, { gloss: true });
      d.fill((s) => s.rect(len - 2.5, y - 6, 3, 3), '#c8b090');
      d.fill((s) => s.rect(len - 3, y - 7, 4, 1.5), '#8a5a30', { flat: true });
      break;
    case 'darkstaff':
      // 召喚士の杖：ねじれた柄・三日月・紫の宝珠
      d.fill((s) => s.line(2, y, len - 5, y, 1.3), '#3a2440');
      d.fill((s) => {
        s.ellipse(len - 2, y, 6, 6);
        s.ellipse(len, y - 1, 5, 5, false);
      }, GOLD, { gloss: true });
      d.fill((s) => s.ellipse(len - 3, y, 2.8, 2.8), pal.accent, { gloss: true });
      break;
    case 'talon':
      // グリフィン：狙いの向きに光る羽根
      d.fill((s) => s.poly([[2, y], [len - 2, y - 3], [len + 2, y], [len - 2, y + 3]]), pal.light, { flat: true });
      break;
  }
  if (style !== 'talon') d.p.outlineEdge();
  return d.p;
}

// ---------- 投射物 ----------
export function drawProjectile(kind: 'arrow' | 'blade' | 'axe' | 'rock' | 'bomb' | 'feather' | 'bullet' | 'potion'): Pix {
  switch (kind) {
    case 'arrow': {
      const d = new BasePainter(28, 10);
      d.fill((s) => s.line(4, 5, 21, 5, 0.6), '#e4d8b8', { flat: true });
      d.fill((s) => s.poly([[20, 2], [27, 5.5], [20, 9]]), '#d8dcec', { gloss: true });
      d.fill((s) => s.poly([[1, 1.5], [8, 5], [1, 5]]), '#e84a3a', { noEdge: true });
      d.fill((s) => s.poly([[1, 9], [8, 5.5], [1, 5.5]]), '#b0302a', { noEdge: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'blade': {
      const d = new BasePainter(18, 18);
      d.fill((s) => {
        s.poly([[9, 0], [11, 7], [18, 9], [11, 11], [9, 18], [7, 11], [0, 9], [7, 7]]);
      }, '#c8d0e4', { gloss: true });
      d.fill((s) => s.ellipse(9, 9, 2, 2), '#3a3a52', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'axe': {
      const d = new BasePainter(20, 20);
      d.fill((s) => s.line(3, 17, 14, 6, 1.2), '#9a6236');
      d.fill((s) => s.poly([[10, 3], [17, 1], [19, 8], [13, 10]]), '#b8c0d4', { gloss: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'rock': {
      const d = new BasePainter(18, 16);
      d.fill((s) => s.poly([[3, 4], [9, 1], [16, 4], [17, 11], [10, 15], [2, 12]]), '#8a8a90');
      d.fill((s) => s.ellipse(12, 10, 2, 1.5), '#6a6a70', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'bomb': {
      const d = new BasePainter(16, 18);
      d.fill((s) => s.ellipse(8, 11, 6.5, 6.5), '#3a3448', { gloss: true });
      d.fill((s) => s.rect(6, 3, 4, 2), '#7a7088');
      d.dot(10, 1, '#ffd84d');
      d.dot(9, 2, '#d8b070');
      d.p.outlineEdge();
      return d.p;
    }
    case 'bullet': {
      const d = new BasePainter(14, 6);
      d.fill((s) => s.poly([[1, 1], [9, 1], [13, 3], [9, 5], [1, 5]]), '#c8a060', { gloss: true });
      d.p.outlineEdge();
      return d.p;
    }
    case 'potion': {
      const d = new BasePainter(14, 18);
      d.fill((s) => s.ellipse(7, 11, 5.5, 5.5), '#d8f0e0', { gloss: true });
      d.fill((s) => s.ellipse(7, 12.5, 4.2, 3.6), '#7aff4a', { gloss: true });
      d.fill((s) => s.rect(5, 2, 4, 4), '#c8b090');
      d.p.outlineEdge();
      return d.p;
    }
    case 'feather': {
      const d = new BasePainter(24, 10);
      d.fill((s) => s.poly([[1, 5], [8, 1], [20, 3], [23, 5], [20, 7], [8, 9]]), '#f2ecdc');
      d.fill((s) => s.line(1, 5, 22, 5, 0.5), '#c8a060', { flat: true });
      d.p.outlineEdge();
      return d.p;
    }
  }
}

/** 空爆演出：急襲する飛竜 / グリフィン */
export function drawRaider(kind: 'wyvern' | 'griffin'): Pix {
  const p = drawUnit(kind === 'wyvern' ? 'striker' : 'griffin', kind === 'wyvern' ? { dark: '#6a1c25', mid: '#a4313a', light: '#e05a4a', hi: '#ffb59a', accent: '#ffd24d', neon: 0 } : { dark: '#4a3a20', mid: '#8a6a3a', light: '#c8a060', hi: '#fff0c0', accent: '#ffd24d', neon: 0 }, 0);
  return p;
}
