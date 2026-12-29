import { portraitPage, band } from './portraitLayout';
import Phaser from 'phaser';
import { heroTypeIcon } from './heroType';
import { PORTRAIT_H, PORTRAIT_W, hasPortrait, portraitKey, portraitUrl, storyFaceKey, storyFaceUrl, type StoryFace } from '../data/portraits';
import { portraitCrop } from '../data/portraitFocus';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { COLORS, textJP } from './widgets';

/** 透明な台紙の中で、絵のある範囲（テクスチャのドット）。cx は絵の重さの中心の横位置 */
export interface PortraitBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
  cx: number;
}
const BOX = new Map<string, PortraitBox>();
/** 絵のある範囲を一度だけ調べる（読めなければ台紙いっぱい） */
export function portraitBox(scene: Phaser.Scene, key: string): PortraitBox {
  const hit = BOX.get(key);
  if (hit) return hit;
  let box: PortraitBox = { top: 0, bottom: PORTRAIT_H, left: 0, right: PORTRAIT_W, cx: PORTRAIT_W / 2 };
  try {
    const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
    const cv = document.createElement('canvas');
    cv.width = src.width;
    cv.height = src.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(src, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let top = -1;
      let bottom = 0;
      let left = cv.width;
      let right = 0;
      let sx = 0;
      let n = 0;
      for (let yy = 0; yy < cv.height; yy += 2) {
        for (let xx = 0; xx < cv.width; xx += 2) {
          if (d[(yy * cv.width + xx) * 4 + 3] <= 40) continue;
          if (top < 0) top = yy;
          bottom = yy + 2;
          if (xx < left) left = xx;
          if (xx + 2 > right) right = xx + 2;
          sx += xx;
          n++;
        }
      }
      // 台紙の大きさで割った値に直す（台紙が 480×640 でなくても同じ物差し）
      const kx = PORTRAIT_W / cv.width;
      const ky = PORTRAIT_H / cv.height;
      if (n > 0) box = { top: top * ky, bottom: bottom * ky, left: left * kx, right: right * kx, cx: (sx / n) * kx };
    }
  } catch {
    // そのまま台紙いっぱい
  }
  BOX.set(key, box);
  return box;
}

/** 一枚絵を必要になったときに読み込む（起動を重くしない）。読み込めたら cb。失敗したら何もしない */
export function loadPortrait(scene: Phaser.Scene, id: TankId, cb: (key: string) => void) {
  if (!hasPortrait(id)) return;
  loadPortraitFile(scene, portraitKey(id), portraitUrl(id), cb);
}

/** 会話用の人物・魔物を登場時に読み込む（DECISIONS 432・613） */
export function loadStoryFace(scene: Phaser.Scene, id: StoryFace, cb: (key: string) => void) {
  loadPortraitFile(scene, storyFaceKey(id), storyFaceUrl(id), cb);
}

export function loadPortraitFile(scene: Phaser.Scene, key: string, url: string, cb: (key: string) => void) {
  if (scene.textures.exists(key)) return cb(key);
  const done = (k: string) => {
    if (k !== key) return;
    scene.load.off(`filecomplete-image-${key}`, done);
    if (!scene.textures.exists(key)) return;
    // 一枚絵はドット絵ではないので、なめらかに縮める（ゲーム全体は pixelArt）
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (scene.sys.isActive()) cb(key);
  };
  scene.load.on(`filecomplete-image-${key}`, done);
  scene.load.image(key, url);
  if (!scene.load.isLoading()) scene.load.start();
}

/**
 * 枠（x, y, w, h）の中に一枚絵を置く（はみ出す所は切る）。container に足す。読み込み後に出る。
 * 戻り値：絵を押したときに全画面で見せる関数を登録するための当たり判定の矩形
 */
export function portraitInBox(scene: Phaser.Scene, container: Phaser.GameObjects.Container, id: TankId, x: number, y: number, w: number, h: number, opts: { focusY?: number; zoom?: number; onTap?: () => void } = {}) {
  const hit = scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0x000000, 0);
  container.add(hit);
  loadPortrait(scene, id, (key) => {
    if (!hit.active) return;
    // zoom：枠いっぱいに収めたうえでさらに拡大（上半身のアップなど）
    const s = Math.max(w / PORTRAIT_W, h / PORTRAIT_H) * (opts.zoom ?? 1);
    const { x: cropX, y: cropY } = portraitCrop(id, w / s, h / s, 0.3 + (opts.focusY ?? 0.04));
    const img = scene.add.image(x - cropX * s, y - cropY * s, key).setOrigin(0).setScale(s);
    img.setCrop(cropX, cropY, w / s, h / s);
    container.addAt(img, container.getIndex(hit));
  });
  if (opts.onTap) hit.setInteractive({ useHandCursor: true }).on('pointerdown', opts.onTap);
  return hit;
}

/** 一枚絵を画面いっぱいに見せる（どこを押しても閉じる） */
export function showPortraitFull(scene: Phaser.Scene, id: TankId) {
  loadPortrait(scene, id, (key) => {
    const t = TANKS[id];
    const root = scene.add.container(0, 0).setDepth(5000);
    const dim = scene.add.rectangle(640, 360, 2560, 1440, 0x08060c, 0.97).setInteractive();
    const s = 680 / PORTRAIT_H;
    const img = scene.add.image(640, 360, key).setScale(s * 0.94).setAlpha(0);
    // 背景は透過なので、うしろに淡い光の円
    const frame = scene.add.circle(640, 380, 300, 0xd8b060, 0.1);
    const name = textJP(scene, 640 + (PORTRAIT_W * s) / 2 + 24, 300, t.epithet ? `${t.epithet}\n${t.name}` : t.name, 30, COLORS.yellow, { lineSpacing: 6 }).setStroke('#1a0e06', 6);
    const role = textJP(scene, name.x, name.y + name.height + 10, t.role, 18, COLORS.text).setStroke('#1a0e06', 4);
    const hint = textJP(scene, 640, 712, 'タップで閉じる', 15, COLORS.dim).setOrigin(0.5, 1);
    root.add([dim, frame, img, name, role, hint]);
    heroTypeIcon(scene, id, 640 - PORTRAIT_W * s / 2, 60, 64, root);
    root.setName('portrait-full');
    if(scene.scale.height>=scene.scale.width){
      name.setOrigin(.5,0).setPosition(640,738);
      role.setOrigin(.5,0).setPosition(640,752+name.height).setWordWrapWidth(600,true);
      hint.setY(998);
      portraitPage(scene,[band(-90,1020,311,969)],root);
    }
    scene.tweens.add({ targets: img, alpha: 1, scale: s, duration: 220, ease: 'Quad.out' });
    dim.on('pointerdown', () => root.destroy(true));
  });
}
