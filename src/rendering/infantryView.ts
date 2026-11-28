import Phaser from 'phaser';
import type { InfantryState } from '../core/types';
import { frameAt, sheetFor } from './spriteSheets';
import type { LoadedSheet } from './spriteSheets';
import { infantryTextureKey, UNIT_SCALE } from './sprites';

/** 歩兵の表示：歩行2コマ・攻撃の突き・頭上に「不死身」の盾のしるし */
export class InfantryView {
  private body: Phaser.GameObjects.Image;
  private mark: Phaser.GameObjects.Graphics;
  private frame = 0;
  private frameTimer = 0;
  private lastX: number;
  private lunge = 0;
  private time = 0;
  /** 画像素材（魔物側＝ゴブリン槍兵など）。無ければコード描画 */
  private sheet: LoadedSheet | null;
  private attackT = -1;
  private animT = 0;

  constructor(
    scene: Phaser.Scene,
    private state: InfantryState,
    private colorIndex: number,
  ) {
    this.lastX = state.x;
    this.sheet = sheetFor(`infantry:${colorIndex === 0 ? 'human' : 'monster'}`);
    this.body = scene.add.image(state.x, state.y, infantryTextureKey(colorIndex, 0)).setOrigin(0.5, 1).setDepth(18).setScale(UNIT_SCALE * 0.85);
    if (this.sheet) this.body.setTexture(this.sheet.key, 0).setOrigin(0.5, this.sheet.def.anchorY ?? 1).setScale(this.sheet.def.scale ?? 0.5);
    this.mark = scene.add.graphics().setDepth(40);
  }

  /** 槍で突く */
  attack() {
    this.lunge = 1;
    this.attackT = 0;
  }

  sync(dt: number) {
    const s = this.state;
    this.time += dt;
    const visible = !s.fellOut;
    this.body.setVisible(visible);
    this.mark.clear();
    if (!visible) return;
    const moving = Math.abs(s.x - this.lastX) > 0.01;
    this.lastX = s.x;
    if (moving) {
      this.frameTimer += dt;
      if (this.frameTimer > 0.12) {
        this.frameTimer = 0;
        this.frame ^= 1;
      }
    }
    this.lunge = Math.max(0, this.lunge - dt * 4);
    let thrust = Math.sin(Math.PI * this.lunge) * 4 * s.facing;
    this.animT += dt;
    if (this.sheet) {
      // 画像素材：突き（1回）→ 歩き → 待機
      const sh = this.sheet;
      let anim: 'attack' | 'walk' | 'idle' = moving ? 'walk' : 'idle';
      let t = anim === 'idle' ? 0 : this.animT; // 待機中は動かさない
      if (this.attackT >= 0) {
        this.attackT += dt;
        const len = sh.anims.attack.frames / sh.anims.attack.fps;
        if (this.attackT < len && sh.anims.attack.frames > 1) {
          anim = 'attack';
          t = this.attackT - dt;
          thrust = 0;
        } else this.attackT = -1;
      }
      this.body.setTexture(sh.key, frameAt(sh, anim, t).index);
    } else this.body.setTexture(infantryTextureKey(this.colorIndex, moving ? this.frame : 0));
    this.body.setPosition(Math.round(s.x + thrust), Math.round(s.y) + (moving && this.frame && !this.sheet ? -1 : 0));
    this.body.setFlipX(s.facing < 0);
    this.body.setRotation(s.grounded ? 0 : 0.1 * s.facing);
    // 不死身のしるし（小さな灰色の盾）。止められているときは「…」
    const x = Math.round(s.x);
    const y = Math.round(s.y - 33);
    this.mark.fillStyle(0x1a0e08, 0.9);
    this.mark.fillRect(x - 3, y - 1, 7, 7);
    this.mark.fillStyle(0xc8c8d8, 1);
    this.mark.fillRect(x - 2, y, 5, 3);
    this.mark.fillTriangle(x - 2, y + 3, x + 3, y + 3, x + 0.5, y + 5);
    if (s.blocked && Math.floor(this.time * 2) % 2 === 0) {
      this.mark.fillStyle(0xf6ead0, 1);
      for (let i = 0; i < 3; i++) this.mark.fillRect(x + 6 + i * 2, y + 2, 1, 1);
    }
  }

  destroy() {
    this.body.destroy();
    this.mark.destroy();
  }
}
