/**
 * 年齢ごとの月の課金上限の画面（DECISIONS 478）。子どもにも直感でわかるよう、文字よりメーターとアイコンで見せる。
 * - 生まれた年と月のダイヤル（最初の購入のときに一度だけ）
 * - 未成年は買うたびに「おうちの人といっしょに」の確認
 * - 上限に届いたら、いっぱいのびん・鍵・来月1日のカレンダー
 * - ショップのダイヤの画面に「今月のこり」のびんのメーター
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { ageOn, birthDial, capForAge, checkSpend, resetLabel, setBirth, spendInfo } from '../meta/spendLimit';
import { persist, save } from '../meta/store';
import { COLORS, NeonButton, openModal, textJP, textPX } from './widgets';

const JAR_FILL = 0x7fe8ff;
const JAR_FULL = 0xff7a5a;
const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;

/** びんのメーター（左上 x, y・幅 w・高さ h）。ratio は使った割合（0〜1）。いっぱいに近いほど赤くなる */
export function jarMeter(scene: Phaser.Scene, x: number, y: number, w: number, h: number, ratio: number): Phaser.GameObjects.Graphics {
  const r = Math.max(0, Math.min(1, ratio));
  const g = scene.add.graphics();
  const neck = Math.round(w * 0.45);
  const neckH = Math.round(h * 0.14);
  const body = { x, y: y + neckH, w, h: h - neckH };
  // 中身（下から）
  g.fillStyle(0x0c0814, 0.85).fillRoundedRect(body.x, body.y, body.w, body.h, 12);
  const fillH = Math.round((body.h - 8) * r);
  if (fillH > 0) g.fillStyle(r >= 1 ? JAR_FULL : r > 0.7 ? 0xffc85a : JAR_FILL, 1).fillRoundedRect(body.x + 4, body.y + body.h - 4 - fillH, body.w - 8, fillH, 9);
  // 光とガラスの縁
  g.fillStyle(0xffffff, 0.18).fillRoundedRect(body.x + 8, body.y + 8, 6, body.h - 24, 3);
  g.lineStyle(3, 0xd8c8f0, 1).strokeRoundedRect(body.x, body.y, body.w, body.h, 12);
  g.fillStyle(0xb08a50, 1).fillRoundedRect(x + (w - neck) / 2, y, neck, neckH + 4, 4);
  return g;
}

/** 横向きのメーター（左上 x, y・幅 w・高さ h） */
function barMeter(scene: Phaser.Scene, x: number, y: number, w: number, h: number, ratio: number): Phaser.GameObjects.Graphics {
  const r = Math.max(0, Math.min(1, ratio));
  const g = scene.add.graphics();
  g.fillStyle(0x0c0814, 0.85).fillRoundedRect(x, y, w, h, h / 2);
  if (r > 0) g.fillStyle(r >= 1 ? JAR_FULL : r > 0.7 ? 0xffc85a : JAR_FILL, 1).fillRoundedRect(x + 3, y + 3, Math.max(h - 6, (w - 6) * r), h - 6, (h - 6) / 2);
  g.lineStyle(2, 0xd8c8f0, 0.9).strokeRoundedRect(x, y, w, h, h / 2);
  return g;
}

/** 鍵のアイコン（中心 x, y・大きさ size） */
export function lockIcon(scene: Phaser.Scene, x: number, y: number, size: number, color = 0xffd870): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const s = size;
  g.lineStyle(Math.max(3, s * 0.12), color, 1);
  g.beginPath();
  g.arc(x, y - s * 0.12, s * 0.24, Math.PI, 0, false);
  g.strokePath();
  g.lineBetween(x - s * 0.24, y - s * 0.12, x - s * 0.24, y + s * 0.02);
  g.lineBetween(x + s * 0.24, y - s * 0.12, x + s * 0.24, y + s * 0.02);
  g.fillStyle(color, 1).fillRoundedRect(x - s * 0.36, y, s * 0.72, s * 0.5, s * 0.08);
  g.fillStyle(0x2a1606, 1).fillCircle(x, y + s * 0.2, s * 0.07);
  return g;
}

/** カレンダーのアイコン（中心 x, y・大きさ size）。中に「1」 */
function calendarIcon(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics();
  const s = size;
  g.fillStyle(0xf2e8f6, 1).fillRoundedRect(x - s / 2, y - s * 0.4, s, s * 0.85, 6);
  g.fillStyle(0xe85a4a, 1).fillRoundedRect(x - s / 2, y - s * 0.4, s, s * 0.24, { tl: 6, tr: 6, bl: 0, br: 0 });
  g.fillStyle(0x5e4a6e, 1).fillRect(x - s * 0.28, y - s * 0.5, s * 0.08, s * 0.2).fillRect(x + s * 0.2, y - s * 0.5, s * 0.08, s * 0.2);
  const t = textPX(scene, x, y + s * 0.15, '1', Math.round(s * 0.45), 0x2a1606).setOrigin(0.5);
  return [g, t];
}

/** おとなと子どもの顔（中心 x, y・大きさ size）。「おうちの人といっしょに」の目印 */
function familyIcon(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const s = size;
  const face = (cx: number, cy: number, r: number, col: number) => {
    g.fillStyle(col, 1).fillCircle(cx, cy, r);
    g.fillStyle(0x2a1606, 1).fillCircle(cx - r * 0.35, cy - r * 0.1, r * 0.1).fillCircle(cx + r * 0.35, cy - r * 0.1, r * 0.1);
    g.lineStyle(Math.max(2, r * 0.1), 0x2a1606, 1);
    g.beginPath();
    g.arc(cx, cy + r * 0.15, r * 0.35, 0.2, Math.PI - 0.2, false);
    g.strokePath();
    g.fillStyle(col, 0.9).fillRoundedRect(cx - r * 0.9, cy + r * 1.1, r * 1.8, r * 1.2, r * 0.5);
  };
  face(x - s * 0.2, y - s * 0.18, s * 0.24, 0xffd8a8);
  face(x + s * 0.24, y + s * 0.02, s * 0.17, 0xffc890);
  // 二人のあいだのハート
  g.fillStyle(0xff7a9a, 1).fillCircle(x + s * 0.02, y - s * 0.42, s * 0.06).fillCircle(x + s * 0.11, y - s * 0.42, s * 0.06);
  g.fillTriangle(x - s * 0.04, y - s * 0.4, x + s * 0.17, y - s * 0.4, x + s * 0.065, y - s * 0.3);
  return g;
}

/** 上限の見出し（「1か月 ¥5,000 まで」／「上限なし」） */
const capLabel = (cap: number | null) => (cap === null ? '上限なし' : `1か月 ${yen(cap)} まで`);

/**
 * ショップのダイヤの画面に出す「今月のこり」（左上 x, y・幅 w）。年齢を聞く前・上限なしのときは何も出さない
 */
export function drawSpendMeter(scene: Phaser.Scene, day: string, x: number, y: number, w: number): void {
  const i = spendInfo(save, day);
  if (i.cap === null || i.left === null) return;
  const c = scene.add.container(0, 0).setName('shop-spend-meter');
  c.add(jarMeter(scene, x, y, 30, 40, i.spent / i.cap));
  c.add(textJP(scene, x + 42, y, '今月のこり', 15, COLORS.dim));
  c.add(textPX(scene, x + w, y, `${yen(i.left)}`, 20, i.left > 0 ? JAR_FILL : JAR_FULL).setOrigin(1, 0));
  c.add(barMeter(scene, x + 42, y + 24, w - 42, 16, i.spent / i.cap));
}

/** 買う前に鍵を出すか（今月のこりより高い商品） */
export function overLimit(day: string, price: number): boolean {
  return checkSpend(save, day, price) === 'over';
}

/**
 * 買う前の確認（年齢 → 上限 → 未成年なら保護者）。通ったら done(true)、やめたら done(false)。
 * 年齢を決めたときは保存する
 */
export function spendGate(scene: Phaser.Scene, day: string, price: number, done: (ok: boolean) => void): void {
  const next = () => {
    if (checkSpend(save, day, price) === 'over') return openOver(scene, day, price, () => done(false));
    const i = spendInfo(save, day);
    if (i.minor) return openConsent(scene, (ok) => done(ok));
    done(true);
  };
  if (checkSpend(save, day, price) === 'needAge') {
    openBirth(scene, day, (ok) => {
      if (!ok) return done(false);
      persist();
      next();
    });
    return;
  }
  next();
}

/** 生まれた年と月のダイヤル（一度だけ） */
function openBirth(scene: Phaser.Scene, day: string, done: (ok: boolean) => void): void {
  const dial = birthDial(day);
  let year = dial.start;
  let month = 1;
  let finished = false;
  const finish = (ok: boolean) => {
    if (finished) return;
    finished = true;
    done(ok);
  };
  const m = openModal(scene, '生まれた年と月', { w: 760, h: 500, onClose: () => finish(false) });
  const { c, x, y } = m;
  c.add(textJP(scene, x + 380, y + 62, 'はじめて買うときに、一度だけきくよ', 18, COLORS.dim).setOrigin(0.5));
  const yearT = textPX(scene, x + 250, y + 170, '', 44, COLORS.text).setOrigin(0.5);
  const monthT = textPX(scene, x + 560, y + 170, '', 44, COLORS.text).setOrigin(0.5);
  c.add([yearT, monthT, textJP(scene, x + 250, y + 112, '年', 18, COLORS.dim).setOrigin(0.5), textJP(scene, x + 560, y + 112, '月', 18, COLORS.dim).setOrigin(0.5)]);
  // 決めたあとの年齢と上限を、びんとことばで見せる
  const preview = scene.add.container(0, 0);
  c.add(preview);
  const draw = () => {
    yearT.setText(`${year}`);
    monthT.setText(`${month}`);
    preview.removeAll(true);
    const birth = `${year}-${String(month).padStart(2, '0')}`;
    const age = ageOn(birth, day);
    const cap = capForAge(age);
    preview.add(textJP(scene, x + 200, y + 262, `いま ${Math.max(0, age)}さい`, 22, COLORS.text).setOrigin(0, 0.5));
    if (cap === null) preview.add(textJP(scene, x + 400, y + 262, '上限なし', 22, COLORS.green).setOrigin(0, 0.5));
    else {
      preview.add(lockIcon(scene, x + 420, y + 258, 30));
      preview.add(textJP(scene, x + 446, y + 262, capLabel(cap), 22, COLORS.yellow).setOrigin(0, 0.5));
    }
  };
  const step = (dy: number, dm: number) => {
    audio.select();
    year = Math.max(dial.min, Math.min(dial.max, year + dy));
    month = ((month - 1 + dm + 12) % 12) + 1;
    draw();
  };
  const arrow = (bx: number, label: string, fn: () => void, name: string) => c.add(new NeonButton(scene, bx, y + 170, { w: 76, h: 76, label, size: 30, accent: COLORS.yellow, onPress: fn }).setName(name));
  arrow(x + 120, '◀', () => step(-1, 0), 'birth-year-down');
  arrow(x + 380, '▶', () => step(1, 0), 'birth-year-up');
  arrow(x + 460, '◀', () => step(0, -1), 'birth-month-down');
  arrow(x + 660, '▶', () => step(0, 1), 'birth-month-up');
  c.add(textJP(scene, x + 380, y + 316, 'あとから変えられないよ', 16, COLORS.dim).setOrigin(0.5));
  c.add(new NeonButton(scene, x + 220, y + 410, { w: 220, h: 64, label: 'やめる', size: 22, accent: COLORS.dim, onPress: () => { m.root.destroy(true); finish(false); } }).setName('birth-cancel'));
  c.add(
    new NeonButton(scene, x + 540, y + 410, {
      w: 260,
      h: 64,
      label: 'これでOK',
      size: 24,
      accent: COLORS.yellow,
      onPress: () => {
        setBirth(save, day, `${year}-${String(month).padStart(2, '0')}`);
        m.root.destroy(true);
        finish(true);
      },
    }).setName('birth-ok'),
  );
  draw();
}

/** 未成年：買う前に「おうちの人といっしょに」 */
function openConsent(scene: Phaser.Scene, done: (ok: boolean) => void): void {
  let finished = false;
  const finish = (ok: boolean) => {
    if (finished) return;
    finished = true;
    done(ok);
  };
  const m = openModal(scene, 'おうちの人といっしょに', { w: 680, h: 440, onClose: () => finish(false) });
  const { c, x, y } = m;
  c.add(familyIcon(scene, x + 340, y + 150, 150));
  c.add(textJP(scene, x + 340, y + 262, '買う前に、おうちの人に\nOKをもらってね', 22, COLORS.text, { align: 'center' }).setOrigin(0.5));
  c.add(new NeonButton(scene, x + 190, y + 370, { w: 220, h: 64, label: 'やめる', size: 22, accent: COLORS.dim, onPress: () => { m.root.destroy(true); finish(false); } }).setName('consent-cancel'));
  c.add(new NeonButton(scene, x + 470, y + 370, { w: 280, h: 64, label: 'OKをもらった', size: 22, accent: COLORS.yellow, onPress: () => { m.root.destroy(true); finish(true); } }).setName('consent-ok'));
}

/** 今月の上限に届く：いっぱいのびん・鍵・来月1日 */
function openOver(scene: Phaser.Scene, day: string, price: number, done: () => void): void {
  const i = spendInfo(save, day);
  const cap = i.cap ?? 0;
  const m = openModal(scene, '今月はここまで', { w: 680, h: 460, onClose: done, accent: JAR_FULL });
  const { c, x, y } = m;
  c.add(jarMeter(scene, x + 120, y + 80, 100, 140, cap ? i.spent / cap : 1));
  c.add(lockIcon(scene, x + 170, y + 170, 56, 0xffffff));
  c.add(textJP(scene, x + 270, y + 96, capLabel(cap), 20, COLORS.dim));
  c.add(textJP(scene, x + 270, y + 130, '今月のこり', 18, COLORS.text));
  c.add(textPX(scene, x + 270, y + 158, yen(i.left ?? 0), 34, JAR_FULL));
  c.add(textJP(scene, x + 270, y + 210, `この品は ${yen(price)}`, 18, COLORS.dim));
  calendarIcon(scene, x + 150, y + 300, 64).forEach((o) => c.add(o));
  c.add(textJP(scene, x + 200, y + 300, `${resetLabel(day)}にもどるよ`, 24, COLORS.yellow).setOrigin(0, 0.5));
  c.add(new NeonButton(scene, x + 340, y + 396, { w: 240, h: 64, label: 'わかった', size: 22, accent: COLORS.yellow, onPress: () => { m.root.destroy(true); done(); } }).setName('over-ok'));
}
