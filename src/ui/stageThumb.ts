/**
 * ステージの戦場の絵（遠景＋中景：public/backgrounds）を、札やモーダルの中の四角に切り抜いて敷く。
 * 必要になったときに読む。読み込み前は何も出ない（下の札の色のまま）。DECISIONS 295。
 */
import Phaser from 'phaser';
import { BG_ART, bgLayerUrl } from '../data/backgroundArt';
import type { BackgroundThemeId } from '../data/stages';
import { getStage } from '../data/stages';

/** 遠景の大きさ（ドット）と、中景が遠景の下端にそろう高さ */
const FAR_W = 620;
const FAR_H = 440;
const MID_H = 211;

const themeOf = (stageId: string): BackgroundThemeId | null => {
  const t = getStage(stageId).theme;
  const art = BG_ART[t];
  if (!art?.layers) return null;
  return art.from ?? t;
};

const keyOf = (t: BackgroundThemeId, layer: 'far' | 'mid') => `thumb_${t}_${layer}`;

function load(scene: Phaser.Scene, t: BackgroundThemeId, cb: () => void) {
  const keys = (['far', 'mid'] as const).map((l) => keyOf(t, l));
  const ready = () => keys.every((k) => scene.textures.exists(k));
  if (ready()) return cb();
  const done = () => {
    if (!ready()) return;
    scene.load.off('filecomplete', done);
    if (scene.sys.isActive()) cb();
  };
  scene.load.on('filecomplete', done);
  (['far', 'mid'] as const).forEach((l, i) => {
    if (!scene.textures.exists(keys[i])) scene.load.image(keys[i], bgLayerUrl(t, l));
  });
  if (!scene.load.isLoading()) scene.load.start();
}

/**
 * 戦場の絵を (x, y, w, h) いっぱいに（はみ出す分は切る）。focusY は縦のどこを見せるか（0＝空、1＝地面）。
 * 戻り値のコンテナに、読み込み後にふわっと入る
 */
export function stageThumb(scene: Phaser.Scene, stageId: string, x: number, y: number, w: number, h: number, opts: { alpha?: number; focusY?: number; tint?: number } = {}): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  const t = themeOf(stageId);
  if (!t) return box;
  load(scene, t, () => {
    if (!box.active) return;
    const s = Math.max(w / FAR_W, h / FAR_H);
    const cw = w / s;
    const ch = h / s;
    const cx = (FAR_W - cw) / 2;
    const cy = (FAR_H - ch) * (opts.focusY ?? 0.75);
    const far = scene.add.image(x - cx * s, y - cy * s, keyOf(t, 'far')).setOrigin(0, 0).setScale(s).setCrop(cx, cy, cw, ch);
    const midTop = FAR_H - MID_H;
    const my = Math.max(0, cy - midTop);
    const mh = cy + ch - midTop - my;
    const parts: Phaser.GameObjects.Image[] = [far];
    if (mh > 0) parts.push(scene.add.image(x - cx * s, y + (midTop - cy) * s, keyOf(t, 'mid')).setOrigin(0, 0).setScale(s).setCrop(cx, my, cw, mh));
    for (const p of parts) {
      p.setAlpha(0);
      if (opts.tint !== undefined) p.setTint(opts.tint);
      box.add(p);
    }
    scene.tweens.add({ targets: parts, alpha: opts.alpha ?? 1, duration: 240 });
  });
  return box;
}
