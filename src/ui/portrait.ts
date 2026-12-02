import Phaser from 'phaser';
import { PORTRAIT_H, PORTRAIT_W, hasPortrait, portraitKey, portraitUrl } from '../data/portraits';
import { TANKS } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { COLORS, textJP } from './widgets';

/** 一枚絵を必要になったときに読み込む（起動を重くしない）。読み込めたら cb。失敗したら何もしない */
export function loadPortrait(scene: Phaser.Scene, id: TankId, cb: (key: string) => void) {
  if (!hasPortrait(id)) return;
  const key = portraitKey(id);
  if (scene.textures.exists(key)) return cb(key);
  const done = (k: string) => {
    if (k !== key) return;
    scene.load.off(`filecomplete-image-${key}`, done);
    if (scene.sys.isActive() && scene.textures.exists(key)) cb(key);
  };
  scene.load.on(`filecomplete-image-${key}`, done);
  scene.load.image(key, portraitUrl(id));
  if (!scene.load.isLoading()) scene.load.start();
}

/**
 * 枠（x, y, w, h）の中に一枚絵を置く（はみ出す所は切る）。container に足す。読み込み後に出る。
 * 戻り値：絵を押したときに全画面で見せる関数を登録するための当たり判定の矩形
 */
export function portraitInBox(scene: Phaser.Scene, container: Phaser.GameObjects.Container, id: TankId, x: number, y: number, w: number, h: number, opts: { focusY?: number; onTap?: () => void } = {}) {
  const hit = scene.add.rectangle(x + w / 2, y + h / 2, w, h, 0x000000, 0);
  container.add(hit);
  loadPortrait(scene, id, (key) => {
    if (!hit.active) return;
    const s = Math.max(w / PORTRAIT_W, h / PORTRAIT_H);
    const img = scene.add.image(x + w / 2, y + h / 2, key).setScale(s);
    // はみ出す分は上下（focusY：0＝上を見せる、1＝下）で調整して切る
    const dh = PORTRAIT_H * s - h;
    img.y = y + h / 2 + dh * (0.5 - (opts.focusY ?? 0.2));
    const cropY = (dh * (opts.focusY ?? 0.2)) / s;
    const cropX = (PORTRAIT_W * s - w) / 2 / s;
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
    const dim = scene.add.rectangle(640, 360, 1280, 720, 0x08060c, 0.97).setInteractive();
    const s = 680 / PORTRAIT_H;
    const img = scene.add.image(640, 360, key).setScale(s * 0.94).setAlpha(0);
    // 背景は透過なので、うしろに淡い光の円
    const frame = scene.add.circle(640, 380, 300, 0xd8b060, 0.1);
    const name = textJP(scene, 640 + (PORTRAIT_W * s) / 2 + 24, 300, t.epithet ? `${t.epithet}\n${t.name}` : t.name, 30, COLORS.yellow, { lineSpacing: 6 }).setStroke('#1a0e06', 6);
    const role = textJP(scene, name.x, name.y + name.height + 10, t.role, 18, COLORS.text).setStroke('#1a0e06', 4);
    const hint = textJP(scene, 640, 712, 'タップで閉じる', 15, COLORS.dim).setOrigin(0.5, 1);
    root.add([dim, frame, img, name, role, hint]);
    root.setName('portrait-full');
    scene.tweens.add({ targets: img, alpha: 1, scale: s, duration: 220, ease: 'Quad.out' });
    dim.on('pointerdown', () => root.destroy(true));
  });
}
