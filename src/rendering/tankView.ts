import Phaser from 'phaser';
import { barrelGeometry } from '../core/battle';
import type { TankState } from '../core/types';
import { TANKS } from '../data/tanks';
import { barrelTextureKey, tankTextureKey, UNIT_SCALE, weaponOrigin } from './sprites';

/** 戦車の表示（車体と砲身を分離、移動・射撃反動・被弾・撃破のアニメーション） */
export class TankView {
  readonly body: Phaser.GameObjects.Image;
  readonly barrel: Phaser.GameObjects.Image;
  private hud: Phaser.GameObjects.Graphics;
  private state: TankState;
  private colorIndex: number;
  private frame = 0;
  private frameTimer = 0;
  private lastX: number;
  private recoil = 0;
  private kick = 0;
  private flash = 0;
  private wrecked = false;
  private shownHp: number;
  moving = false;

  constructor(scene: Phaser.Scene, state: TankState, colorIndex: number) {
    this.state = state;
    this.colorIndex = colorIndex;
    this.lastX = state.x;
    this.shownHp = state.hp;
    this.barrel = scene.add.image(0, 0, barrelTextureKey(state.defId, colorIndex)).setDepth(19);
    this.barrel.setOrigin(weaponOrigin(TANKS[state.defId]), 0.5).setScale(UNIT_SCALE);
    this.body = scene.add.image(0, 0, tankTextureKey(state.defId, colorIndex, 0)).setOrigin(0.5, 1).setDepth(20).setScale(UNIT_SCALE);
    this.hud = scene.add.graphics().setDepth(40);
    this.sync(0, false);
  }

  get team() {
    return this.state.team;
  }

  fire() {
    this.recoil = 4;
    this.kick = 1;
  }

  hit() {
    this.flash = 0.12;
    this.kick = 1.4;
  }

  sync(dt: number, active: boolean) {
    const s = this.state;
    const def = TANKS[s.defId];
    this.moving = Math.abs(s.x - this.lastX) > 0.01;
    if (this.moving) {
      this.frameTimer += dt;
      if (this.frameTimer > 0.08) {
        this.frameTimer = 0;
        this.frame ^= 1;
      }
    }
    this.lastX = s.x;
    if (!s.alive && !this.wrecked) {
      this.wrecked = true;
      this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, 'wreck'));
      this.barrel.setVisible(false);
    } else if (!this.wrecked) {
      this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, this.frame));
    }
    this.recoil = Math.max(0, this.recoil - dt * 22);
    this.kick = Math.max(0, this.kick - dt * 6);
    const bob = this.moving ? (this.frame ? -1 : 0) : 0;
    const kx = Math.round(-s.facing * this.kick * 1.5);
    const fellOut = s.fellOut;
    this.body.setVisible(!fellOut || s.y < 520);
    this.body.setPosition(Math.round(s.x) + kx, Math.round(s.y) + bob);
    // 人間は直立（地面の傾きでは傾かない）。ジャンプ中だけ少し前後に傾く
    const tilt = s.grounded ? 0 : Phaser.Math.Clamp(-s.vy / 700, -0.3, 0.3) * -s.facing * 0.5;
    this.body.setRotation(tilt);
    this.body.setFlipX(s.facing < 0);
    if (this.flash > 0) {
      this.flash -= dt;
      this.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.body.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    }
    if (!this.wrecked) {
      const g = barrelGeometry(s, def);
      const a = (s.angle * Math.PI) / 180;
      const rx = -Math.cos(a) * s.facing * this.recoil;
      const ry = Math.sin(a) * this.recoil;
      this.barrel.setPosition(Math.round(g.pivotX + rx) + kx, Math.round(g.pivotY + ry) + bob);
      this.barrel.setRotation(s.facing > 0 ? -a : Math.PI + a);
      this.barrel.setFlipY(s.facing < 0);
    }
    // 頭上のミニHPバーと行動中マーカー
    this.shownHp += (s.hp - this.shownHp) * Math.min(1, dt * 6);
    const g = this.hud;
    g.clear();
    if (!s.alive) return;
    // 陣営の色：味方＝若草、敵＝紅、第三勢力＝紫（HUDと同じ）
    const hpCol = [0x8ad860, 0xe05a4a, 0xb070e0][this.colorIndex] ?? 0xe05a4a;
    const w = def.boss ? 60 : 24;
    const x = Math.round(s.x - w / 2);
    const y = Math.round(s.y - def.hitbox.h - 9);
    g.fillStyle(0x1a0e08, 0.9);
    g.fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle(0xf0e0b0, 1);
    g.fillRect(x, y, Math.round((w * this.shownHp) / s.maxHp), 2);
    g.fillStyle(hpCol, 1);
    g.fillRect(x, y, Math.round((w * s.hp) / s.maxHp), 2);
    if (s.buff) {
      // 攻撃強化中：オレンジの▲
      g.fillStyle(0xffb030, 1);
      g.fillTriangle(x + w + 2, y + 2, x + w + 8, y + 2, x + w + 5, y - 3);
    }
    if (active) {
      const t = (Date.now() % 800) / 800;
      const yy = y - 6 - Math.round(Math.sin(t * Math.PI * 2) * 2);
      g.fillStyle(0x3a1e08, 1);
      g.fillTriangle(s.x - 4, yy - 4, s.x + 4, yy - 4, s.x, yy + 2);
      g.fillStyle(0xf0c860, 1);
      g.fillTriangle(s.x - 3, yy - 3, s.x + 3, yy - 3, s.x, yy + 1);
    }
  }

  destroy() {
    this.body.destroy();
    this.barrel.destroy();
    this.hud.destroy();
  }
}
