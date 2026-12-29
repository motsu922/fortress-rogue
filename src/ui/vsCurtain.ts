import { portraitPage, band } from './portraitLayout';
/**
 * 対戦の「VS」の幕（DECISIONS 468・471・477）。
 * 編成を済ませて出陣を押したあと、戦闘が始まる直前に出す（DECISIONS 477。前は相手を選んだ直後に出て、そのあと編成の画面になっていた）。
 * 左に自分の編成、右に相手の英雄3人の立ち絵。先頭（1人目）を手前の真ん中に大きく、残り2人を後ろの左右に少し小さく暗く。両側から滑り込む。
 * 真ん中の「VS」は金のグラデーションの太い文字が叩きつけられ、白く光って、光の筋・稲妻・キラキラの星が舞う。約2.2秒、タップで飛ばせる。
 * 立ち絵がまだ読めていなければ読めたところで出し、立ち絵の無い英雄はドット絵で出す。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { TankId } from '../data/tanks';
import { PORTRAIT_H, PORTRAIT_W, hasPortrait, portraitKey } from '../data/portraits';
import { haptic } from '../platform/haptics';
import { blend } from '../rendering/blend';
import { PORTRAIT_SCALE, unitImage } from '../rendering/sprites';
import { arenaImage } from './arenaLook';
import { loadPortrait, portraitBox } from './portrait';
import { settings } from './settings';
import { COLORS, textJP, textPX } from './widgets';

export interface VsInfo {
  myIds: TankId[];
  myName: string;
  opIds: TankId[];
  opName: string;
  /** 昇格戦（相手の名前を金色に） */
  gate?: boolean;
}

/** キラキラの星（4本の光の筋＋菱形） */
function star(scene: Phaser.Scene, color: number): Phaser.GameObjects.Graphics {
  const s = scene.add.graphics().setBlendMode(blend.glow);
  s.fillStyle(color, 1);
  s.fillTriangle(0, -16, 3, 0, -3, 0).fillTriangle(0, 16, 3, 0, -3, 0);
  s.fillTriangle(-16, 0, 0, 3, 0, -3).fillTriangle(16, 0, 0, 3, 0, -3);
  s.fillStyle(0xffffff, 1).fillCircle(0, 0, 3);
  return s;
}

export function showVsCurtain(scene: Phaser.Scene, info: VsInfo, go: () => void): void {
  audio.select();
  const D = 5000;
  const cx = 640;
  const cy = 360;
  const layer = scene.add.container(0, 0).setDepth(D);
  const tall=scene.scale.height>=scene.scale.width;
  if(tall) portraitPage(scene,[band(-316,1036,296,984)],layer);
  const shade = scene.add.rectangle(cx, cy, 2560, 1440, 0x000000, 0.85).setInteractive();
  layer.add(shade);
  const back = arenaImage(scene, 'arena_vs', cx, cy, 1280, 720);
  if (back) {
    if(tall) back.setScale(back.scaleX*1.9);
    layer.add(back);
  }
  // 左は青、右は赤の光（斜めに割る）
  const split = scene.add.graphics().setBlendMode(blend.glow).setAlpha(0);
  split.fillStyle(0x3a7aff, 0.22).fillTriangle(-640, -400, 700, -400, 560, 1120).fillTriangle(-640, -400, 560, 1120, -640, 1120);
  split.fillStyle(0xff3a3a, 0.22).fillTriangle(700, -400, 1920, -400, 1920, 1120).fillTriangle(700, -400, 1920, 1120, 560, 1120);
  if(tall) split.setAngle(90).setPosition(1000,-280);
  layer.add(split);
  scene.tweens.add({ targets: split, alpha: 1, duration: 300 });
  const FOOT = 600;
  const sideLayer = (ids: TankId[], left: boolean) => {
    const dx=tall?(left?340:-340):0;
    const box = scene.add.container(dx+(left?-260:260), tall?(left?348:-393):0);
    layer.add(box);
    const spots = [
      { x: left ? 300 : 980, h: 470, w: 330, tint: 0xffffff },
      { x: left ? 140 : 1140, h: 400, w: 280, tint: 0x9a9a9a },
      { x: left ? 455 : 825, h: 400, w: 280, tint: 0x9a9a9a },
    ];
    const order = [1, 2, 0].filter((k) => k < ids.length);
    const slots: Phaser.GameObjects.Container[] = [];
    for (const k of order) {
      const c = scene.add.container(0, 0);
      box.add(c);
      slots[k] = c;
    }
    ids.forEach((id, k) => {
      const sp = spots[k];
      const c = slots[k];
      if (!sp || !c) return;
      const place = (key: string) => {
        if (!c.active) return;
        const src = scene.textures.get(key).getSourceImage();
        const bx = portraitBox(scene, key);
        const ky = src.height / PORTRAIT_H;
        const kx = src.width / PORTRAIT_W;
        const s = Math.min(sp.h / Math.max(1, (bx.bottom - bx.top) * ky), sp.w / Math.max(1, (bx.right - bx.left) * kx));
        const ox = bx.cx / PORTRAIT_W;
        c.add(scene.add.image(sp.x, FOOT, key).setOrigin(left ? ox : 1 - ox, bx.bottom / PORTRAIT_H).setScale(s).setFlipX(!left).setTint(sp.tint));
      };
      if (!hasPortrait(id)) c.add(unitImage(scene, sp.x, FOOT, id, left ? 0 : 1, (k === 0 ? 3.2 : 2.6) * PORTRAIT_SCALE).setFlipX(!left).setTint(sp.tint));
      else if (scene.textures.exists(portraitKey(id))) place(portraitKey(id));
      else loadPortrait(scene, id, place);
    });
    scene.tweens.add({ targets: box, x: dx, duration: 260, ease: 'Cubic.Out' });
  };
  sideLayer(info.myIds, true);
  sideLayer(info.opIds, false);
  const nameBar = scene.add.rectangle(cx, 664, 1280, 128, 0x000000, 0.55);
  const myName = textJP(scene, 300, 616, info.myName, 26, COLORS.cyan).setOrigin(0.5, 0).setStroke('#1a0e06', 6);
  const opName = textJP(scene, 980, 616, info.opName, 26, info.gate ? COLORS.yellow : COLORS.red).setOrigin(0.5, 0).setStroke('#1a0e06', 6);
  for (const n of [myName, opName]) if (n.width > 420) n.setScale(420 / n.width);
  if(tall){
    nameBar.setY(988);
    myName.setPosition(cx,963);
    opName.setPosition(cx,-304);
    layer.add(scene.add.rectangle(cx,-276,688,80,0x000000,.55));
  }
  layer.add([nameBar, myName, opName]);

  // ── 真ん中の VS ──
  const vy = cy - 20;
  const vsBox = scene.add.container(cx, vy);
  layer.add(vsBox);
  // 回る光の筋
  const rays = scene.add.graphics().setBlendMode(blend.glow);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    rays.fillStyle(i % 2 ? 0xffe8a0 : 0xffb030, 0.2);
    rays.fillTriangle(0, 0, Math.cos(a - 0.07) * 460, Math.sin(a - 0.07) * 460, Math.cos(a + 0.07) * 460, Math.sin(a + 0.07) * 460);
  }
  rays.setScale(0);
  // 輪の衝撃波
  const ring = scene.add.circle(0, 0, 60, 0xffffff, 0).setStrokeStyle(10, 0xffe8a0, 1).setBlendMode(blend.glow).setAlpha(0);
  // 稲妻（左上と右下へ走る）
  const bolt = scene.add.graphics().setBlendMode(blend.glow).setAlpha(0);
  const zig = (sx: number, sy: number, ex: number, ey: number, col: number) => {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= 7; i++) {
      const k = i / 7;
      const j = i === 0 || i === 7 ? 0 : (i % 2 ? 1 : -1) * 22;
      pts.push(new Phaser.Math.Vector2(sx + (ex - sx) * k + j, sy + (ey - sy) * k - j * 0.5));
    }
    bolt.lineStyle(7, col, 0.5).strokePoints(pts);
    bolt.lineStyle(3, 0xffffff, 1).strokePoints(pts);
  };
  zig(-40, -40, -260, -230, 0x8ab8ff);
  zig(40, 40, 270, 220, 0xff8a7a);
  // 文字：黒い太縁 → 金のグラデーション。後ろに光る同じ文字
  const glow = textPX(scene, 0, 0, 'VS', 118, 0xffe060).setOrigin(0.5).setBlendMode(blend.glow).setAlpha(0);
  glow.setStroke('#ffb020', 26);
  const vs = textPX(scene, 0, 0, 'VS', 118, 0xffffff).setOrigin(0.5);
  vs.setStroke('#2a0e02', 16).setShadow(0, 8, '#000000', 10, true, true);
  {
    const ctx = vs.context;
    const g = ctx.createLinearGradient(0, 0, 0, vs.height);
    g.addColorStop(0, '#fffbe0');
    g.addColorStop(0.38, '#ffd84a');
    g.addColorStop(0.55, '#e8920e');
    g.addColorStop(0.75, '#ffd060');
    g.addColorStop(1, '#a8520a');
    vs.setFill(g);
  }
  // 文字の上を走る光（斜めの白い帯）
  const shine = scene.add.rectangle(-220, 0, 26, 220, 0xffffff, 0.55).setAngle(18).setBlendMode(blend.glow).setAlpha(0);
  vsBox.add([rays, ring, bolt, glow, vs, shine]);
  vs.setScale(3).setAlpha(0);
  layer.setAlpha(0);
  scene.tweens.add({ targets: layer, alpha: 1, duration: 160 });
  // 叩きつける
  scene.tweens.add({
    targets: vs,
    scale: 1,
    alpha: 1,
    duration: 240,
    delay: 160,
    ease: 'Back.Out',
    onComplete: () => {
      if (!layer.active) return;
      audio.select();
      haptic('heavy');
      if (settings.shake) scene.cameras.main.shake(220, 0.01);
      const fl = scene.add.rectangle(cx, cy, 2560, 1440, 0xffffff, 0.6).setDepth(D + 1).setBlendMode(blend.glow);
      scene.tweens.add({ targets: fl, alpha: 0, duration: 260, onComplete: () => fl.destroy() });
      scene.tweens.add({ targets: rays, scale: 1, duration: 360, ease: 'Cubic.Out' });
      scene.tweens.add({ targets: rays, angle: 60, duration: 2400 });
      ring.setAlpha(1);
      scene.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 520, ease: 'Cubic.Out' });
      bolt.setAlpha(1);
      scene.tweens.add({ targets: bolt, alpha: 0, duration: 120, yoyo: true, repeat: 2, onComplete: () => bolt.setAlpha(0) });
      scene.tweens.add({ targets: glow, alpha: { from: 0.9, to: 0.35 }, scale: { from: 1.25, to: 1.05 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      // 光が文字の上を走る（2回）
      shine.setAlpha(1);
      scene.tweens.add({ targets: shine, x: 220, duration: 420, delay: 120, repeat: 1, repeatDelay: 500, onComplete: () => shine.setAlpha(0) });
      // キラキラ：文字のまわりに星がまたたき続ける
      const colors = [0xffffff, 0xffe8a0, 0xfff4c0, 0xa8d8ff];
      for (let i = 0; i < 14; i++) {
        const s = star(scene, colors[i % colors.length]);
        const a = Math.random() * Math.PI * 2;
        const r = 70 + Math.random() * 110;
        s.setPosition(Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.8).setScale(0);
        vsBox.add(s);
        scene.tweens.add({ targets: s, scale: { from: 0, to: 0.5 + Math.random() * 0.7 }, angle: 90, duration: 320, delay: i * 70 + Math.random() * 200, yoyo: true, repeat: -1, repeatDelay: 300 + Math.random() * 500, ease: 'Sine.Out' });
      }
      // 金の粉が舞い上がる
      for (let i = 0; i < 26; i++) {
        const p = scene.add.circle((Math.random() - 0.5) * 260, 40 + Math.random() * 40, 2 + Math.random() * 2.5, i % 3 ? 0xffd84a : 0xffffff, 1).setBlendMode(blend.glow);
        vsBox.add(p);
        scene.tweens.add({ targets: p, y: -140 - Math.random() * 160, x: p.x + (Math.random() - 0.5) * 120, alpha: 0, duration: 900 + Math.random() * 900, delay: Math.random() * 600, onComplete: () => p.destroy() });
      }
    },
  });
  // 小さく脈打つ
  scene.tweens.add({ targets: vs, scale: 1.06, duration: 520, delay: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    go();
  };
  scene.time.delayedCall(2200, finish);
  shade.once('pointerdown', finish);
}
