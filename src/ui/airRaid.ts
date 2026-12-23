/**
 * 空爆（airstrike）の上空を横切る演出（DECISIONS 482）。
 * 以前はコードで描いた赤い竜騎士（旧職業の絵）が1体だけ横切り、アストレアの「流星群」でも
 * ザカールの「冥竜の群れ」でも同じ赤い竜騎士が出ていた。わざの名前で見せ方を変える：
 * - 「星」を含む（流星群）：尾を引く流れ星の群れ
 * - 「冥」を含む（冥竜の群れ）：冥竜の絵（DECISIONS 497。無ければ雷の子竜の絵を紫の影に染めた物）の群れ
 * - それ以外：雷の子竜の絵の飛竜
 * 絵が無いときは今までのコード描画の竜騎士（テクスチャ jet）。
 */
import Phaser from 'phaser';
import { blend } from '../rendering/blend';
import { animStart, sheetFor } from '../rendering/spriteSheets';
import { FX_ATLAS, UNIT_SCALE } from '../rendering/sprites';
import { particleArt } from './fieldArt';
import type { RaidLook } from '../data/raidLook';
export { raidLook } from '../data/raidLook';

/** 飛ぶ竜に使う絵（雷の子竜。翼を広げて飛ぶ「移動」のコマがある） */
export const RAID_SHEET = 'thunder_wyvern';
/** 冥竜の群れの絵（DECISIONS 497） */
export const ABYSS_RAID_SHEET = 'raid:abyss_wyvern';
/** 横切る時間（ミリ秒）。着弾の合図と合わせて今までと同じ */
const CROSS_MS = 1300;

/** 着弾点 x の上空 y を、左から右へ横切らせる */
export function flyRaid(scene: Phaser.Scene, x: number, y: number, look: RaidLook) {
  if (look === 'stars') return flyStars(scene, x, y);
  const own = look === 'abyss' ? sheetFor(ABYSS_RAID_SHEET) : null;
  const sh = own ?? sheetFor(RAID_SHEET);
  if (!sh) {
    // 絵が無い：今までのコード描画の竜騎士
    const plane = scene.add.image(x - 400, y, 'jet').setDepth(80).setScale(1.5 * UNIT_SCALE);
    if (look === 'abyss') plane.setTint(0xc080ff).setAlpha(0.85);
    const glow = scene.add.image(x - 400, y, FX_ATLAS, 'fx_glow').setDepth(79).setTint(0xff8040).setBlendMode(blend.glow).setScale(0.6);
    scene.tweens.add({ targets: [plane, glow], x: x + 400, duration: CROSS_MS, ease: 'Linear', onComplete: () => (plane.destroy(), glow.destroy()) });
    return;
  }
  const walk = sh.anims.walk;
  const first = animStart(sh, 'walk');
  const n = Math.max(1, walk.frames);
  // 冥竜は3体（先頭が大きく、後ろの2体は少し遅れて上下にずれる）。飛竜は1体
  const flock = look === 'abyss' ? [{ dx: 0, dy: 0, s: 1, lag: 0 }, { dx: -70, dy: -26, s: 0.78, lag: 90 }, { dx: -96, dy: 22, s: 0.7, lag: 160 }] : [{ dx: 0, dy: 0, s: 1, lag: 0 }];
  const base = 110 / sh.def.frameWidth;
  for (const [i, f] of flock.entries()) {
    const sx = x - 400 + f.dx;
    const sy = y + f.dy;
    const sp = scene.add.image(sx, sy, sh.key, first).setDepth(80 - i).setScale(base * f.s);
    const glow = scene.add.image(sx, sy, FX_ATLAS, 'fx_glow').setDepth(79 - i).setBlendMode(blend.glow).setScale(0.7 * f.s);
    if (look === 'abyss') {
      // 冥府の竜：専用の絵はそのまま、借りた絵は紫の影に染める。紫の光をまとう
      if (!own) sp.setTint(0x8a5ad0).setAlpha(0.92);
      glow.setTint(0x9040e0);
    } else glow.setTint(0xff9a40).setAlpha(0.7);
    // 羽ばたき（移動のコマを送る）
    let t = (i * 0.13) % 1;
    const flap = scene.time.addEvent({
      delay: 1000 / Math.max(1, walk.fps),
      loop: true,
      callback: () => {
        t += 1;
        if (sp.active) sp.setFrame(first + (Math.floor(t) % n));
      },
    });
    scene.tweens.add({
      targets: [sp, glow],
      x: sx + 800,
      delay: f.lag,
      duration: CROSS_MS,
      ease: 'Linear',
      onComplete: () => {
        flap.remove();
        sp.destroy();
        glow.destroy();
      },
    });
    // ゆるく上下に揺れながら飛ぶ
    scene.tweens.add({ targets: [sp, glow], y: sy - 8, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }
}

/** 流星群：ほかの空爆と同じく左から右へ、少し下りながら尾を引く流れ星 */
function flyStars(scene: Phaser.Scene, x: number, y: number) {
  const star = particleArt(scene, 'star');
  const N = 6;
  for (let i = 0; i < N; i++) {
    const dy = (i % 3) * 22 - 18 + (i % 2) * 6;
    const lag = i * 70;
    const sx = x - 420 - (i % 2) * 50;
    const sy = y + dy - 30;
    const ex = x + 420 - (i % 2) * 50;
    const ey = y + dy + 40;
    const ang = Math.atan2(ey - sy, ex - sx);
    const tail = scene.add.image(sx, sy, FX_ATLAS, 'fx_spark').setDepth(79).setBlendMode(blend.glow).setTint(0xffe7a0).setOrigin(1, 0.5).setRotation(ang).setScale(7, 2.4).setAlpha(0);
    const glow = scene.add.image(sx, sy, FX_ATLAS, 'fx_glow').setDepth(79).setBlendMode(blend.glow).setTint(i % 2 ? 0xc8b0ff : 0xfff0b0).setScale(0.55).setAlpha(0);
    const core = star
      ? scene.add.image(sx, sy, star.atlas, star.frame).setDepth(80).setScale(star.scale * 2.2).setAlpha(0)
      : scene.add.image(sx, sy, FX_ATLAS, 'fx_core').setDepth(80).setScale(0.5).setAlpha(0);
    const parts = [tail, glow, core];
    scene.tweens.add({ targets: parts, alpha: 1, delay: lag, duration: 120 });
    scene.tweens.add({ targets: core, angle: 360, delay: lag, duration: CROSS_MS, ease: 'Linear' });
    scene.tweens.add({
      targets: parts,
      x: ex,
      y: ey,
      delay: lag,
      duration: CROSS_MS,
      ease: 'Linear',
      onComplete: () => parts.forEach((p) => p.destroy()),
    });
  }
}
