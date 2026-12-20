import type Phaser from 'phaser';

/** 論理座標。横長端末でも短い指ぶれと、意図的な横送りの間に取り消しの余白を残す。 */
export function cardGesture(dx: number, dy: number): 'tap' | 'cancel' | -1 | 1 {
  if (Math.hypot(dx, dy) <= 18) return 'tap';
  if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return 'cancel';
  return dx < 0 ? 1 : -1;
}

export const TEAM_SLOT = { x: 24, y: 58, w: 400, h: 150, gap: 16 };

/** 別の枠に運んだらその枠へ。元の枠の中で横に払った場合は隣へ。枠外で離したら取り消す。 */
export function teamDrop(x: number, y: number, dx: number, dy: number, from: number | null, count: number): number | null {
  const s = TEAM_SLOT;
  if (y < s.y || y > s.y + s.h || x < s.x) return null;
  const stride = s.w + s.gap;
  const slot = Math.floor((x - s.x) / stride);
  if (slot >= count || x - s.x - slot * stride > s.w) return null;
  if (slot !== from) return slot;
  const swipe = cardGesture(dx, dy);
  if (typeof swipe !== 'number') return null;
  const next = slot - swipe; // 一覧のページ送りとは逆に、指の進む方へ移す
  return next >= 0 && next < count ? next : null;
}

interface CardDrag {
  move(p: Phaser.Input.Pointer): void;
  drop(p: Phaser.Input.Pointer): boolean;
  clear(): void;
}

/** 指が別の札まで届いても、最初に押した札だけが操作を処理する。 */
export function bindCard(zone: Phaser.GameObjects.Zone, plate: Phaser.GameObjects.Graphics, choose: () => void, turn?: (delta: number) => void, drag?: CardDrag) {
  const input = zone.scene.input;
  let held: number | null = null;
  let moved = false;
  const move = (p: Phaser.Input.Pointer) => {
    if (held !== p.id || (!moved && p.getDistance() <= 18)) return;
    moved = true;
    drag?.move(p);
  };
  const reset = () => {
    held = null;
    moved = false;
    drag?.clear();
    plate.setAlpha(1);
    input.off('pointermove', move);
    input.off('pointerup', up);
    input.off('pointerupoutside', cancel);
    zone.off('destroy', reset);
  };
  const cancel = (p: Phaser.Input.Pointer) => { if (held === p.id) reset(); };
  const up = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    if (held !== p.id) return;
    const gesture = cardGesture(p.x - p.downX, p.y - p.downY);
    const tapped = !moved && gesture === 'tap';
    reset();
    if (p.wasCanceled) return;
    if (tapped && over.includes(zone)) choose();
    else if (gesture !== 'tap' && !drag?.drop(p) && typeof gesture === 'number') turn?.(gesture);
  };
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (held !== null) return;
    held = p.id;
    plate.setAlpha(0.68);
    input.on('pointermove', move);
    input.on('pointerup', up);
    input.on('pointerupoutside', cancel);
    zone.once('destroy', reset);
  });
}
