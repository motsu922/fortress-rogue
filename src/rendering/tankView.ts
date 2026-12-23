import { MELEE } from '../meta/melee';
import { teamMark } from './teamMark';
import Phaser from 'phaser';
import { barrelGeometry } from '../core/battle';
import type { TankState } from '../core/types';
import { TANKS } from '../data/tanks';
import { isFlyerLook } from './characters';
import { frameAt, sheetFor } from './spriteSheets';
import { chapterSheet } from './chapterBoss';
import type { AnimName, LoadedSheet } from './spriteSheets';
import { blend } from './blend';
import { barrelTextureKey, tankTextureKey, UNIT_SCALE, weaponOrigin } from './sprites';
import { statusIconKey, statusMarks } from './statusIcons';
import type { StatusMark } from './statusIcons';

/** 状態の印の大きさ（戦場のドット） */
const STATUS_SIZE = 11;
/** 庇う範囲の円の盾の印の大きさ（戦場の座標。DECISIONS 648、仮） */
const COVER_ICON = 22;
/** 絵が無いときの印の色 */
const STATUS_FALLBACK: Record<StatusMark, number> = {
  poison: 0x8aff5a, burn: 0xff7040, guard: 0x8ab8ff, ward: 0xfff0b0, decoy: 0xc090ff, sleep: 0xf0b0ff,
  root: 0xa080e0, slow: 0x80c8ff, vuln: 0x9ae0ff, soul: 0xb060ff, regen: 0x8aff9a, buff: 0xffb030,
};

/**
 * キャラクターの表示とアニメーション。
 * 状態：待機（idle）・移動（walk）・構え（aim）・発動（attack）・被弾（hit）・撃破（death）。
 * 画像素材（スプライトシート）があればそのコマを再生し、無ければコードで描いたドット絵を
 * 上下動・のけぞり・踏み込み・倒れ込みなどの動きで同じ状態を表現する。
 */
export class TankView {
  /** 動きの大きなコマでは目の位置が変わるので光を隠す。 */
  get atRest() { return this.anim === 'idle' || this.anim === 'aim'; }
  readonly body: Phaser.GameObjects.Image;
  readonly barrel: Phaser.GameObjects.Image;
  private hud: Phaser.GameObjects.Graphics;
  private state: TankState;
  private colorIndex: number;
  private frame = 0;
  private frameTimer = 0;
  private lastX: number;
  private recoil = 0;
  private block?: { x: number; y: number; dir: number; time: number };
  private shieldFx?: Phaser.GameObjects.Graphics;

  cover(ally: TankState, fromX: number) {
    if (this.block && this.block.time < .12) return;
    const dir = fromX < ally.x ? -1 : 1;
    this.block = { x: ally.x + dir * 21, y: ally.y, dir, time: 0 };
    this.shieldFx ??= this.body.scene.add.graphics().setDepth(22);
    this.body.setDepth(21);
  }

  private kick = 0;
  private flash = 0;
  private shownHp: number;
  private sheet: LoadedSheet | null;
  private baseScale: number;
  private transformed = false;
  private formEffectTime = -1;
  /** 本体だけを交換。手番、HP、装備、攻撃中のコマは引き継ぐ。 */
  setFieldForm(on: boolean) {
    if (on === this.transformed) return false;
    const s = this.state, def = TANKS[s.defId];
    this.transformed = on;
    const next = on && def.fieldForm ? sheetFor(def.fieldForm.sheet) : sheetFor(s.defId, s.pilotId);
    if (next) {
      this.sheet = next;
      this.body.setOrigin(.5, next.def.anchorY ?? 1);
      this.baseScale = next.def.scale ?? (def.hitbox.h * 1.6) / next.def.frameHeight;
      this.barrel.setVisible(!!next.def.weaponLayer);
    }
    // 範囲の境界を行き来しても連続で光らせない。
    if (!on || this.time - this.formEffectTime < .85) return false;
    this.formEffectTime = this.time;
    this.flash = .09;
    return true;
  }
  /** 一度きりの動作（発動・被弾）と、その経過時間 */
  private idleLoop = false;
  private oneShot: { anim: 'attack' | 'hit' | 'cast'; t: number } | null = null;
  private anim: AnimName = 'idle';
  private animT = 0;
  private deathT = -1;
  private time = 0;
  moving = false;
  /** 構え中（プレイヤーが引っぱっている）か。BattleScene が設定する */
  aiming = false;
  /** 操作中は照準の弧と矢印より上にゲージを置く。 */
  aimTop = Infinity;
  aimHighlight = 0;
  private aimRim?: Phaser.GameObjects.Image;
  /** 味方のオート中か（頭上に小さく「AUTO」）。BattleScene が設定する（DECISIONS 403） */
  auto = false;
  /** 行動中のスタミナ（0〜1）。負なら出さない（DECISIONS 407） */
  stamina = -1;
  private autoTag: Phaser.GameObjects.Text;
  /** レア敵の光（DECISIONS 478）：体の写しを加算で重ねて脈打たせる */
  private shine: Phaser.GameObjects.Image | null = null;
  private shineColor: number | 'rainbow' = 0xffffff;
  private stText: Phaser.GameObjects.Text;
  /** 燃え上がる命の炎のオーラ（体の形に光る輪郭。DECISIONS 480）。使う時に作る */
  private aura: Phaser.GameObjects.Image | null = null;
  /** 頭上の状態の印（アイコンの絵。DECISIONS 482） */
  private statusIcons: Phaser.GameObjects.Image[] = [];
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, state: TankState, colorIndex: number, private readonly melee = false,
    private readonly typeIcon?: Phaser.GameObjects.Image, bossStage?: string) {
    this.scene = scene;
    this.state = state;
    this.colorIndex = colorIndex;
    this.lastX = state.x;
    this.shownHp = state.hp;
    const def = TANKS[state.defId];
    const boss = chapterSheet(state.defId, bossStage);
    this.idleLoop = !!boss; // 章ボスだけ待機も動かす（DECISIONS 661。ほかは1コマ目で止める決まり、49）
    this.sheet = boss ?? sheetFor(state.defId, state.pilotId);
    this.barrel = scene.add.image(0, 0, this.sheet && !this.sheet.def.weaponLayer ? '__WHITE' : barrelTextureKey(state.defId, colorIndex)).setDepth(19);
    this.barrel.setOrigin(weaponOrigin(def), 0.5).setScale(UNIT_SCALE);
    if (this.sheet) {
      const sd = this.sheet.def;
      this.baseScale = sd.scale ?? (def.hitbox.h * 1.6) / sd.frameHeight;
      this.body = scene.add.image(0, 0, this.sheet.key, 0).setOrigin(0.5, sd.anchorY ?? 1).setDepth(20).setScale(this.baseScale);
      this.barrel.setVisible(!!sd.weaponLayer);
    } else {
      this.baseScale = UNIT_SCALE;
      this.body = scene.add.image(0, 0, tankTextureKey(state.defId, colorIndex, 0)).setOrigin(0.5, 1).setDepth(20).setScale(UNIT_SCALE);
    }
    this.hud = scene.add.graphics().setDepth(40);
    // 操作中のキャラの足元の光（体より奥）
    this.under = scene.add.graphics().setDepth(18);
    this.autoTag = scene.add
      .text(0, 0, 'AUTO', { fontFamily: '"DotGothic16", monospace', fontSize: '8px', color: '#7fe8ff' })
      .setOrigin(0.5, 1)
      .setDepth(41)
      .setResolution(4)
      .setStroke('#0a0610', 3)
      .setVisible(false);
    this.stText = scene.add
      .text(0, 0, '', { fontFamily: '"DotGothic16", monospace', fontSize: '8px', color: '#ffe070' })
      .setOrigin(0, 0.5)
      .setDepth(41)
      .setResolution(4)
      .setStroke('#1a0e06', 3)
      .setVisible(false);
    this.sync(0, false);
  }

  get team() {
    return this.state.team;
  }
  /** 現在のアニメーション（テスト・デバッグ用） */
  get animation(): AnimName {
    return this.anim;
  }
  get usesSheet() {
    return !!this.sheet;
  }

  /** 攻撃した。special=基本攻撃以外のわざ（素材に「特殊」の動作があればそれを再生） */
  /** レア敵として光らせる。色か、虹色に巡る 'rainbow' */
  setRare(color: number | 'rainbow') {
    this.shineColor = color;
    if (!this.shine) this.shine = this.body.scene.add.image(0, 0, this.body.texture.key, this.body.frame.name).setDepth(20.5).setBlendMode(blend.glow);
  }

  private syncShine() {
    const sh = this.shine;
    if (!sh) return;
    const b = this.body;
    const on = b.visible && this.state.alive && !this.state.dormant;
    sh.setVisible(on);
    if (!on) return;
    sh.setTexture(b.texture.key, b.frame.name).setOrigin(b.originX, b.originY).setPosition(b.x, b.y).setRotation(b.rotation).setScale(b.scaleX, b.scaleY).setFlipX(b.flipX);
    // ゆっくり脈打ち、ときどき強く光る
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
    const glint = Math.max(0, 1 - Math.abs(((this.time * 0.7) % 1) - 0.5) * 8);
    const c = this.shineColor === 'rainbow' ? Phaser.Display.Color.HSVToRGB((this.time * 0.35) % 1, 0.55, 1).color : this.shineColor;
    sh.setTint(c).setAlpha((0.22 + 0.22 * pulse + 0.45 * glint) * b.alpha);
  }

  fire(special = false, force = 1) {
    this.recoil = 4 * force;
    this.kick = 0.6 * force;
    const hasCast = !!this.sheet && this.sheet.anims.cast.frames > 1;
    this.oneShot = { anim: special && hasCast ? 'cast' : 'attack', t: 0 };
  }

  /** 被弾。strength：のけぞりの強さ（クリティカルは大きくのけぞる。DECISIONS 477） */
  /** 勝利のよろこび：その場で何度か跳ねる（DECISIONS 477） */
  private cheerT: number | null = null;
  cheer(delay = 0) {
    this.cheerT = -delay;
  }
  hit(strength = 1) {
    this.flash = 0.12 * Math.min(2, strength);
    this.kick = 1.4 * strength;
    if (this.state.alive) this.oneShot = { anim: 'hit', t: 0 };
  }

  private under: Phaser.GameObjects.Graphics;

  showCoverRange(radius: number, allies: TankState[]) {
    const { x, y } = this.state;
    const g = this.under;
    // 枠線は引かず、薄い塗りだけで範囲を見せる（有輝さん「庇う範囲の円も枠線を外して」DECISIONS 648）。
    // 縁の近くを少し濃くして、線が無くても円の大きさが分かるようにする
    g.fillStyle(0x59dbff, .16).fillCircle(x, y, radius);
    g.fillStyle(0x0a1830, .07).fillCircle(x, y, Math.max(0, radius - 10));
    for (const a of allies) g.fillStyle(0x4cfaff, .5).fillEllipse(a.x, a.y, 36, 10);
    // 何の円か分かるように、上の縁に盾の印（頭上の「守り」と同じアイコン）
    const key = statusIconKey(this.scene, 'guard');
    if (key) {
      if (!this.coverIcon) this.coverIcon = this.scene.add.image(0, 0, key).setDepth(18.5);
      this.coverIcon.setDisplaySize(COVER_ICON, COVER_ICON).setPosition(x, y - radius + COVER_ICON * 0.7).setAlpha(.92).setVisible(true);
    }
  }
  /** 庇う範囲の盾の印（showCoverRange を呼んだコマだけ出す） */
  private coverIcon?: Phaser.GameObjects.Image;

  /** active：いま行動中。mine：プレイヤーが操作しているキャラ（大きな目印を出す） */
  sync(dt: number, active: boolean, mine = false) {
    const s = this.state;
    const def = TANKS[s.defId];
    this.time += dt;
    this.moving = Math.abs(s.x - this.lastX) > 0.01;
    if (this.moving) {
      this.frameTimer += dt;
      if (this.frameTimer > 0.08) {
        this.frameTimer = 0;
        this.frame ^= 1;
      }
    }
    this.lastX = s.x;
    // どの動作を見せるか
    let next: AnimName;
    if (!s.alive) next = 'death';
    else if (this.oneShot) next = this.oneShot.anim;
    else if (this.moving || !s.grounded) next = 'walk';
    else if (this.aiming && active) next = 'aim';
    else next = 'idle';
    if (next !== this.anim) {
      this.anim = next;
      this.animT = 0;
    } else this.animT += dt;
    // 一度きりの動作の経過時間（このフレームで描くのは進める前の時刻＝1コマ目から再生）
    const shotT = this.oneShot?.t ?? 0;
    if (this.oneShot) {
      this.oneShot.t += dt;
      const sa = this.sheet?.anims[this.oneShot.anim];
      const len = sa && sa.frames > 1 ? sa.frames / sa.fps : this.oneShot.anim === 'hit' ? 0.3 : 0.36;
      if (this.oneShot.t >= len) this.oneShot = null;
    }
    if (!s.alive && this.deathT < 0) {
      this.deathT = 0;
      this.barrel.setVisible(false);
    }
    // 復活の祈りで起きた：倒れた演出を戻す
    if (s.alive && this.deathT >= 0) {
      this.deathT = -1;
      this.barrel.setVisible(!this.sheet || !!this.sheet.def.weaponLayer);
      this.body.setRotation(0);
    }
    if (this.deathT >= 0) this.deathT += dt;

    this.recoil = Math.max(0, this.recoil - dt * 22);
    this.kick = Math.max(0, this.kick - dt * 6);
    const fellOut = s.fellOut;
    this.body.setVisible(!fellOut || s.y < 520);
    let ox = Math.round(-s.facing * this.kick * 1.5);
    let oy = 0;
    let rot = s.grounded ? 0 : Phaser.Math.Clamp(-s.vy / 700, -0.3, 0.3) * -s.facing * 0.5;
    let sx = this.baseScale;
    let sy = this.baseScale;
    // 画像素材でも、その動作のコマが1枚しか無ければ（素材未収録）コード描画と同じ「動き」で表す
    const single = !this.sheet || this.sheet.anims[this.anim].frames <= 1;
    if (this.sheet) {
      // 画像素材：コマを再生（撃破は最後のコマで止める）
      // 待機中は動かさない（待機の1コマ目で止める）
      const { index } = frameAt(this.sheet, this.anim, this.anim === 'idle' ? (this.idleLoop ? this.animT : 0) : this.anim === 'death' ? this.deathT : this.anim === 'attack' || this.anim === 'hit' || this.anim === 'cast' ? shotT : this.animT);
      this.body.setTexture(this.sheet.key, index);
      if (this.anim === 'death' && !single) rot = 0;
    }
    if (single) {
      const flyer = isFlyerLook(s.defId);
      if (this.anim === 'death') {
        if (flyer && !this.sheet) this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, 'wreck'));
        else if (!flyer) {
          // 後ろへ倒れ込む（0.45秒）。体の厚みの半分だけ持ち上げて地面に寝かせる
          const k = Phaser.Math.Easing.Quadratic.In(Math.min(1, this.deathT / 0.45));
          if (!this.sheet) this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, 0));
          rot = -s.facing * (Math.PI / 2) * k;
          oy = -Math.round(def.hitbox.w * 0.4 * k);
          ox = Math.round(-s.facing * 3 * k);
        }
      } else {
        if (!this.sheet) this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, this.anim === 'walk' ? this.frame : 0));
        if (this.anim === 'walk' && s.grounded) {
          oy = this.frame ? -1 : 0;
          if (this.sheet) rot = s.facing * (this.frame ? 0.04 : -0.02); // 1枚絵は左右に揺らして歩かせる
        }
        if (this.anim === 'aim') rot = -s.facing * 0.07 * Math.min(1, this.animT / 0.15); // 少しのけぞって構える
        if ((this.anim === 'attack' || this.anim === 'cast') && this.oneShot) {
          const t = shotT / 0.36;
          ox += Math.round(s.facing * 3 * Math.sin(Math.PI * Math.min(1, t))); // 踏み込み
          rot = s.facing * 0.08 * Math.sin(Math.PI * Math.min(1, t));
        }
        if (this.anim === 'hit' && this.oneShot) {
          rot = -s.facing * 0.15 * (1 - shotT / 0.3); // のけぞる
          ox += Math.round((Math.random() - 0.5) * 2);
        }
      }
    }
    if (this.cheerT !== null && s.alive) {
      this.cheerT += dt;
      if (this.cheerT > 0) {
        // 3回跳ねて、最後は少し大きく
        const n = Math.floor(this.cheerT / 0.42);
        if (n < 3) oy -= Math.round(Math.sin(((this.cheerT % 0.42) / 0.42) * Math.PI) * (n === 2 ? 14 : 9));
        else this.cheerT = null;
      }
    }
    // 判定位置は固定し、仲間の前へ飛び込む → 盾で踏ん張る → 元の位置へ。
    const block = this.block;
    if (block && this.shieldFx) {
      const g = this.shieldFx.clear();
      const t = block.time += dt;
      const f = Math.max(0, Math.min(1, t / .10, (.54 - t) / .20));
      const k = f * (2 - f);
      const brace = Math.max(0, 1 - Math.abs(t - .16) / .10);
      ox = Math.round((block.x - s.x) * k - block.dir * brace * 4);
      oy = Math.round((block.y - s.y) * k - 32 * k * (1 - k));
      rot = block.dir * (.12 * k - .25 * brace);
      sy *= 1 - .14 * brace;
      const x = s.x + ox + block.dir * 16, y = s.y + oy - 22;
      g.fillStyle(0x51caff, .40 * k).fillEllipse(x, y, 13, 46);
      g.lineStyle(3, 0xffdb76, k).strokeEllipse(x, y, 13, 46);
      g.lineStyle(1.5, 0xffffff, k).strokeEllipse(x, y, 9, 42);
      for (let i = -2; i <= 2; i++) {
        g.lineStyle(2, 0xffefac, brace).lineBetween(x + block.dir * 7, y + i * 5,
          x + block.dir * (22 - Math.abs(i) * 3), y + i * 12);
      }
      if (t >= .54) {
        this.block = undefined;
        this.body.setDepth(20);
      }
    }
    this.body.setPosition(Math.round(s.x) + ox, Math.round(s.y) + oy);
    this.body.setRotation(rot);
    this.body.setScale(sx, sy);
    this.body.setFlipX((this.block?.dir ?? s.facing) < 0);
    // 身を隠している（闇討ちの後）：半透明。群れの雑魚は倒れたら消えていく・まだ出ていない波は見せない（DECISIONS 338）
    const gone = s.dormant ? 0 : s.mob && !s.alive && s.reviveTurn === undefined ? Math.max(0, 1 - Math.max(0, this.deathT - 0.15) / 0.35) : 1;
    this.body.setAlpha(((s.hidden ?? 0) > 0 ? 0.35 : 1) * gone);
    this.body.setVisible(this.body.visible && gone > 0);
    if (this.flash > 0) {
      this.flash -= dt;
      this.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (!s.alive) {
      this.body.setTint(0x6a6070).setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      this.body.setTint(this.sheet?.def.tint ?? 0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    }
    // 燃え上がる命：体の形のまま、ひと回り大きく赤橙に光る影を後ろに重ね、揺らめかせる。体も少し赤みを帯びる
    const burning = !!s.flameAura && !!s.buff && s.alive;
    const iceForm = this.transformed && def.fieldForm?.element === 'ice';
    if (burning || this.transformed) {
      if (!this.aura) this.aura = this.body.scene.add.image(0, 0, this.body.texture.key).setDepth(19.5).setBlendMode(blend.glow);
      const flick = 1.13 + Math.sin(this.time * 17) * 0.025 + Math.sin(this.time * 7.3) * 0.02;
      this.aura
        .setTexture(this.body.texture.key, this.body.frame.name)
        .setOrigin(this.body.originX, this.body.originY)
        .setPosition(this.body.x, this.body.y + 1)
        .setRotation(rot)
        .setScale(sx * flick, sy * (flick + 0.04))
        .setFlipX(this.body.flipX)
        .setTint(iceForm ? 0x55dfff : 0xff5a18)
        .setTintMode(Phaser.TintModes.FILL)
        .setAlpha(0.55 + Math.sin(this.time * 11) * 0.15)
        .setVisible(this.body.visible);
      if (this.flash <= 0 && burning) this.body.setTint(0xffd8c0).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (this.aura) {
      this.aura.destroy();
      this.aura = null;
    }
    if (s.alive && this.barrel.visible !== false) {
      const g = barrelGeometry(s, def);
      const a = (s.angle * Math.PI) / 180;
      const rx = -Math.cos(a) * s.facing * this.recoil;
      const ry = Math.sin(a) * this.recoil;
      this.barrel.setPosition(Math.round(g.pivotX + rx) + ox, Math.round(g.pivotY + ry) + oy);
      this.barrel.setRotation(s.facing > 0 ? -a : Math.PI + a);
      this.barrel.setFlipY(s.facing < 0);
    }
    this.syncShine();
    // 今のコマをわずかに大きくして後ろに重ねる。レア敵の光・状態異常の色はそのまま。
    const b = this.body;
    if (this.aimHighlight > 0 && b.visible && s.alive && !s.dormant) {
      const rim = this.aimRim ??= this.scene.add.image(0, 0, b.texture.key).setDepth(19.25);
      rim.setTexture(b.texture.key, b.frame.name).setFlipX(b.flipX).setOrigin(b.originX, b.originY)
        .setPosition(b.x, b.y + 0.8).setRotation(b.rotation).setScale(b.scaleX * 1.09, b.scaleY * 1.06)
        .setTint(mine ? 0xffdf75 : 0xff8568).setTintMode(Phaser.TintModes.FILL)
        .setAlpha(this.aimHighlight * 0.85 * b.alpha).setVisible(true);
    } else this.aimRim?.setVisible(false);
    // 頭上のミニHPバーと行動中マーカー
    this.shownHp += (s.hp - this.shownHp) * Math.min(1, dt * 6);
    const g = this.hud;
    g.clear();
    this.under.clear();
    this.coverIcon?.setVisible(false);
    this.autoTag.setVisible(false);
    this.stText.setVisible(false);
    this.typeIcon?.setVisible(s.alive && !s.hidden && !s.dormant && this.body.visible);
    if (!s.alive) {
      for (const im of this.statusIcons) im.setVisible(false);
      return;
    }
    // 陣営の色：味方＝若草、敵＝紅、第三勢力＝紫（HUDと同じ）
    const hpCol = this.melee ? MELEE.colors[s.team] : [0x8ad860, 0xe05a4a, 0xb070e0][this.colorIndex] ?? 0xe05a4a;
    const w = def.boss ? 60 : 24;
    const x = Math.round(s.x - w / 2);
    const y = Math.round(Math.min(s.y - def.hitbox.h - 9, this.aimTop));
    // 混戦ではチーム印をHPの隣に残し、タイプはその左に置く。
    this.typeIcon?.setPosition(x - (this.melee ? 20 : 9), y + 2);
    g.fillStyle(0x1a0e08, 0.9);
    g.fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle(0xf0e0b0, 1);
    g.fillRect(x, y, Math.round((w * this.shownHp) / s.maxHp), 2);
    g.fillStyle(hpCol, 1);
    g.fillRect(x, y, Math.round((w * s.hp) / s.maxHp), 2);
    if (this.melee) {
      teamMark(g, s.team, x - 7, y + 1, 5);
      this.under.fillStyle(hpCol, 0.32).fillEllipse(s.x, s.y, 32, 8);
      this.under.lineStyle(1.4, hpCol).strokeEllipse(s.x, s.y, 32, 8);
    }
    // スタミナ：行動中のキャラの真上（HP の帯の上）に、区切りのある大きめのゲージ（DECISIONS 407・408）
    const showSt = this.stamina >= 0 && active;
    const stLift = showSt ? 9 : 0;
    if (showSt) {
      const sw = def.boss ? 60 : 34;
      const sx = Math.round(s.x - sw / 2);
      const sy = y - 8;
      const k = Math.max(0, Math.min(1, this.stamina));
      g.fillStyle(0x1a0e08, 0.95);
      g.fillRect(sx - 2, sy - 2, sw + 4, 8);
      g.fillStyle(0x3a2a14, 1);
      g.fillRect(sx, sy, sw, 4);
      // 攻撃1回分（40）未満は橙、それ以上は黄色
      g.fillStyle(k >= 0.4 ? 0xffd040 : 0xff8a30, 1);
      g.fillRect(sx, sy, Math.round(sw * k), 4);
      g.fillStyle(0xffffff, 0.45);
      g.fillRect(sx, sy, Math.round(sw * k), 1);
      // 10 ごとの区切り
      g.fillStyle(0x1a0e08, 0.9);
      for (let i = 1; i < 10; i++) g.fillRect(sx + Math.round((sw * i) / 10), sy, 1, 4);
      const n = String(Math.floor(k * 100));
      if (this.stText.text !== n) this.stText.setText(n);
      const tint = k >= 0.4 ? '#ffe070' : '#ffa050';
      if (this.stText.style.color !== tint) this.stText.setColor(tint);
      this.stText.setPosition(sx + sw + 4, sy + 2).setVisible(true);
    }
    // 状態の印：頭上の HP の帯の右に、アイコンの絵を並べる（DECISIONS 482。絵が無ければ色の点）
    const marks = statusMarks(s);
    let ix = x + w + 8;
    marks.forEach((m, i) => {
      const key = statusIconKey(this.scene, m);
      let im = this.statusIcons[i];
      if (key) {
        if (!im) im = this.statusIcons[i] = this.scene.add.image(0, 0, key).setDepth(40);
        if (im.texture.key !== key) im.setTexture(key);
        im.setDisplaySize(STATUS_SIZE, STATUS_SIZE).setPosition(ix, y + 1).setVisible(true);
      } else {
        im?.setVisible(false);
        g.fillStyle(0x1a0e08, 0.9);
        g.fillRect(ix - 4, y - 3, 8, 8);
        g.fillStyle(STATUS_FALLBACK[m], 1);
        g.fillRect(ix - 3, y - 2, 6, 6);
      }
      ix += STATUS_SIZE + 1;
    });
    for (let i = marks.length; i < this.statusIcons.length; i++) this.statusIcons[i].setVisible(false);
    if (s.mark) {
      // 弱点の印（錬金術師）：頭上に赤紫の照準。仲間の次の一撃が強くなる
      const mx = Math.round(s.x);
      const my = y - 9;
      g.lineStyle(1.5, 0x1a0e08, 0.9);
      g.strokeCircle(mx, my, 4.5);
      g.lineStyle(1, 0xff60c0, 1);
      g.strokeCircle(mx, my, 4);
      g.fillStyle(0xff60c0, 1);
      g.fillRect(mx - 7, my - 0.5, 3, 1);
      g.fillRect(mx + 4, my - 0.5, 3, 1);
      g.fillRect(mx - 0.5, my - 7, 1, 3);
      g.fillRect(mx - 0.5, my + 4, 1, 3);
    }
    if (this.auto && !(active && mine)) this.autoTag.setPosition(s.x, y - 2).setVisible(true);
    if (active && mine) {
      // 操作中：足元に広がる金の輪・光の柱
      const now = Date.now();
      const t = (now % 1000) / 1000;
      const rw = Math.max(16, def.hitbox.w * 1.3);
      const u = this.under;
      u.fillStyle(0xffd870, 0.1 + 0.05 * Math.sin(t * Math.PI * 2));
      u.fillRect(s.x - rw * 0.55, s.y - def.hitbox.h - 14, rw * 1.1, def.hitbox.h + 14);
      u.fillStyle(0xffd870, 0.28);
      u.fillEllipse(s.x, s.y, rw * 2, rw * 0.55);
      u.lineStyle(1.5, 0xffe8a8, 0.95);
      u.strokeEllipse(s.x, s.y, rw * 2, rw * 0.55);
      // 外へ広がる波紋
      const k = t;
      u.lineStyle(1.5, 0xffd870, 0.8 * (1 - k));
      u.strokeEllipse(s.x, s.y, rw * 2 * (1 + k * 0.8), rw * 0.55 * (1 + k * 0.8));
    } else if (active) {
      const yy = y - 9 - stLift;
      g.fillStyle(0x28162c).fillCircle(s.x, yy, 4);
      g.fillStyle(this.melee ? hpCol : s.team === 0 ? 0xf0c860 : 0xff7060).fillCircle(s.x, yy, 3);
    }
  }

  destroy() {
    this.shieldFx?.destroy();
    this.shine?.destroy();
    this.body.destroy();
    this.barrel.destroy();
    this.hud.destroy();
    this.under.destroy();
    this.coverIcon?.destroy();
    this.aimRim?.destroy();
    this.autoTag.destroy();
    this.typeIcon?.destroy();
    this.stText.destroy();
    for (const im of this.statusIcons) im.destroy();
    this.aura?.destroy();
  }
}
