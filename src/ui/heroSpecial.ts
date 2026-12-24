import type Phaser from 'phaser';
import { HAIL } from '../data/weapons';
import type { Projectile } from '../physics/projectile';
import { filmFrame, filmSprite, pixelSprite } from './signatureArt';
import { heroMark, drawHeroMark } from './heroMarks';
import type { PixelSheet } from '../data/skillPixels';
import { filmOf, type Film } from '../data/skillFilms';
import { blend } from '../rendering/blend';
import { FX_ATLAS } from '../rendering/sprites';
import { audio } from '../audio/audio';
import { TANKS, type TankDef, type TankId } from '../data/tanks';
import { signatureOf } from '../data/evolutions';
import type { WeaponId } from '../data/weapons';

/** 地形と背景光（〜17）の手前、足元の陣営表示（18）・武器（19）・本体（20）の奥。 */
export const SPECIAL_BACKDROP_DEPTH = 17.5;

const unit = (x: number) => Math.max(0, Math.min(1, x));
type Graphics = Phaser.GameObjects.Graphics;
interface Accent {
  motif: Film;
  color: number;
  light: number;
  sky: number;
  duration: number;
  zoom: number;
  slow: number;
  chord: readonly number[];
  mark?: ReturnType<typeof heroMark>;
}

/** 発射の技では弾を見失わないよう、寄る時間と倍率を控えめにする。 */
const ACCENTS: Partial<Record<TankId, Omit<Accent, 'motif'>>> = {
  glen: { color: 0xff5017, light: 0xffdc70, sky: 0x240409, duration: 1690, zoom: 1.16, slow: .29, chord: [146, 110, 73] },
  setsuna: { color: 0x44caff, light: 0xc2faff, sky: 0x061238, duration: 1730, zoom: 1.18, slow: .31, chord: [392, 587, 880, 1175] },
  abyss_knight: { color: 0xbb63ff, light: 0xff469e, sky: 0x0c031d, duration: 1710, zoom: 1.34, slow: .35, chord: [164, 123, 82] },
  marionetta: { color: 0xff599a, light: 0xffdc8a, sky: 0x230623, duration: 1580, zoom: 1.18, slow: .41, chord: [740, 880, 659, 989] },
  harmonia: { color: 0x62ffe9, light: 0xffe49a, sky: 0x073849, duration: 1640, zoom: 1.25, slow: .45, chord: [523, 659, 784, 1047, 1319] },
  flag_captain: { color: 0xff802f, light: 0xffed9b, sky: 0x5f151c, duration: 1550, zoom: 1.2, slow: .48, chord: [294, 440, 587] },
  storm_dragoon: { color: 0x58faff, light: 0xb59cff, sky: 0x060a32, duration: 1360, zoom: 1.18, slow: .28, chord: [392, 784, 196] },
  zakar: { color: 0x9e53ff, light: 0x60ffdc, sky: 0x160829, duration: 1480, zoom: 1.22, slow: .32, chord: [220, 155, 110] },
  life_mage: { color: 0xff4525, light: 0xffd24d, sky: 0x290412, duration: 1610, zoom: 1.28, slow: .39, chord: [147, 294, 587] },
  star_princess: { color: 0x99b5ff, light: 0xffdf83, sky: 0x07092b, duration: 1430, zoom: 1.16, slow: .36, chord: [784, 1175, 1568] },
  olga: { color: 0x67f6ff, light: 0xe5b0ff, sky: 0x19164a, duration: 1630, zoom: 1.32, slow: .44, chord: [494, 740, 988] },
  seraph_knight: { color: 0x95ebff, light: 0xffe693, sky: 0x235180, duration: 1720, zoom: 1.34, slow: .42, chord: [523, 784, 1047, 1568] },
};

export function signatureAccent(def: TankDef, weapon: WeaponId): Accent | undefined {
  const motif = filmOf(def.id);
  if (!motif || signatureOf(def) !== weapon) return;
  if (motif === 'flare' || motif === 'prism') {
    const sr = motif === 'prism';
    const mark = heroMark(def.id);
    if (!mark) return;
    const [, color, light, note] = mark;
    return { motif, mark, color, light, sky: 0x090923,
      duration: sr ? 1140 : 940, zoom: 1, slow: 1, chord: sr ? [note, note*1.5, note*2] : [note, note*1.5] };
  }
  const accent = ACCENTS[def.id];
  return accent && { ...accent, motif };
}

export type SkillCue = 'flower' | 'night' | Accent;
export const NIGHT_MS = 2020;
export const BLOOM_SPEED = .64;
export const FLASH_SPEED = .62;

/** 砲撃は放つ瞬間、即時発動は効果が付く瞬間。アニメのコマに合わせた位置。 */
export const castBeat = (motif: Film) => ({
  drake: .29, wolf: .27, spear: .32, skull: .24, stars: .27, tome: .32, abyss: .43, curtain: .45,
  lyre: .41, banner: .40, phoenix: .45, wings: .42, flower: .72, night: .22, moon: .3, prism: .36, flare: .27,
})[motif];

type Caster = { id: number; x: number; y: number; facing: number; defId: TankId };

/** 一人の大技で使うのは技の連番1枚と発光。演出は本体や操作盤より後ろ。 */
export class HeroSpecial {
  private readonly root: Phaser.GameObjects.Container;
  private readonly shade: Graphics;
  private readonly halo: Phaser.GameObjects.Image;
  private readonly film?: Phaser.GameObjects.Image;
  private readonly markLayer?: Graphics;
  private elapsed = 0;
  private release = 0;
  private sound = false;
  private landed = 0;
  private impactAt?: number;
  private impactPoint?: { x: number; y: number };
  private readonly sigil?: { sprite: Phaser.GameObjects.Sprite; sheet: PixelSheet };
  private readonly burst?: { sprite: Phaser.GameObjects.Sprite; sheet: PixelSheet };
  private burstAt?: number;
  private burstPoint?: { x: number; y: number };
  /** 発動者の弾がまだ飛んでいるか。飛んでいる間は炸裂を着弾まで待つ。 */
  inFlight: () => boolean = () => false;
  readonly motif: Film;
  readonly shared: boolean;

  constructor(scene: Phaser.Scene, readonly kind: SkillCue, private readonly caster?: Caster, readonly breathShot?: Projectile, private readonly hailRadius?: number) {
    this.motif = typeof kind === 'string' ? kind : kind.motif;
    this.shared = this.motif === 'prism' || this.motif === 'flare';
    this.root = scene.add.container(0, 0).setDepth(SPECIAL_BACKDROP_DEPTH).setScrollFactor(0).setName('hero-special');
    this.shade = scene.add.graphics();
    this.halo = scene.add.image(0, 0, FX_ATLAS, 'fx_glow').setBlendMode(blend.glow);
    this.root.add([this.shade, this.halo]);
    if (typeof kind === 'object') {
      if (!this.shared) audio.specialOpen(['lyre', 'banner', 'tome', 'wings', 'wolf'].includes(kind.motif));
      audio.heroChord(kind.chord);
    } else if (kind === 'flower') audio.bloomChime();
    else audio.fireworkWhistle();
    this.film = filmSprite(scene, this.motif);
    if (this.film) this.root.add(this.film);
    if (typeof kind === 'object' && kind.mark) {
      this.markLayer = scene.add.graphics().setName('hero-mark-' + kind.mark[0]);
      this.root.add(this.markLayer);
    }
    // 映像の上に、同じ色のドット絵を重ねる：溜めの魔法陣（足元）と、着弾の炸裂。
    if (!this.shared && caster) this.sigil = pixelSprite(scene, this.motif, 'sigil');
    this.burst = pixelSprite(scene, this.motif, 'burst');
    for (const p of [this.sigil, this.burst]) if (p) this.root.add(p.sprite);
  }

  get hudAlpha() {
    if (this.shared) return 1;
    if (this.kind === 'flower') return this.release > 0 ? 1 : unit(1 - this.elapsed / 110);
    const t = this.elapsed / (this.kind === 'night' ? NIGHT_MS : this.kind.duration);
    return Math.max(unit(1 - t * 7), unit((t - .63) * 4));
  }

  destroy() { this.root.destroy(true); }

  /** 分裂・多段で繰り返さず、当該発動者の代表技が初めて着弾したフレームで光らせる。 */
  impact(owner: number, weapon: WeaponId, x?: number, y?: number) {
    if (!this.caster || this.caster.id !== owner) return;
    // 炸裂は分裂弾・子弾も含め、発動者の弾が最初に落ちた場所。
    if (!this.impactPoint && x !== undefined && y !== undefined) this.impactPoint = { x, y };
    if (this.impactAt !== undefined || signatureOf(TANKS[this.caster.defId]) !== weapon) return;
    this.impactAt = this.elapsed;
  }

  /** ドット絵の段。溜めは発動者の足元で回り、放つ瞬間に消える。炸裂は着弾点（無ければ発動者）で一度だけ。 */
  private pixels(cam: Phaser.Cameras.Scene2D.Camera, t: number, beat: number, duration: number, dx: number, dy: number) {
    const local = (p: { x: number; y: number }) => ({
      x: (p.x - cam.scrollX - cam.width / 2) * cam.zoom - dx,
      y: (p.y - cam.scrollY - cam.height / 2) * cam.zoom - dy,
    });
    if (this.sigil && this.caster) {
      const { sprite, sheet } = this.sigil;
      const at = local(this.caster);
      const grow = unit(t / .07);
      const fade = unit((beat - t) / .05);
      // 地面に寝かせた円。放つ直前に一瞬広がって消える。
      const s = sheet.scale * (.6 + .4 * grow) * (1 + .25 * (1 - fade));
      sprite.setVisible(fade > 0).setPosition(Math.round(at.x), Math.round(at.y + 4))
        .setFrame(Math.floor(this.elapsed / (sheet.ms / sheet.frames)) % sheet.frames)
        .setScale(s, s * .42).setAlpha(grow * fade * .9);
    }
    if (!this.burst) return;
    if (this.burstAt === undefined) {
      if (this.impactPoint) {
        this.burstAt = this.elapsed;
        this.burstPoint = this.impactPoint;
      } else if (this.impactAt !== undefined) this.burstAt = this.impactAt;
      // 弾が映像の後半まで落ちない技は、待ちきれない所で発動者の前に出す。
      else if (t >= beat && !this.breathShot && (!this.inFlight() || t >= .6)) this.burstAt = this.elapsed;
      if (this.burstAt !== undefined && !this.burstPoint && this.caster) this.burstPoint = { x: this.caster.x, y: this.caster.y - 18 };
    }
    const { sprite, sheet } = this.burst;
    if (this.burstAt === undefined || !this.burstPoint) return;
    // 映像が終わる前に炸裂も終える（長い素材は速めて収める）。
    const span = Math.max(240, Math.min(sheet.ms, duration - this.burstAt - 60));
    const p = (this.elapsed - this.burstAt) / span;
    const at = local(this.burstPoint);
    sprite.setVisible(p < 1).setPosition(Math.round(at.x), Math.round(at.y))
      .setFrame(Math.min(sheet.frames - 1, Math.floor(p * sheet.frames)))
      .setAlpha(1 - unit((p - .8) / .2));
  }

  update(cam: Phaser.Cameras.Scene2D.Camera, delta: number, bloom: number | null, hailSeconds: number | null = null): boolean {
    this.elapsed += delta;
    const accent = typeof this.kind === 'object' ? this.kind : undefined;
    const night = this.kind === 'night';
    const flower = this.kind === 'flower';
    if (flower && bloom === null) this.release += delta;
    // 開花と一閃の時刻は固定刻みの戦闘が基準。端末の速度設定に依存しない。
    const cone = this.breathShot?.breath;
    const beat = castBeat(this.motif);
    const duration = accent?.duration ?? NIGHT_MS;
    let t = flower ? .72 * (bloom ?? 1) + .28 * unit(this.release / 460) : unit(this.elapsed / duration);
    if (cone && this.breathShot) {
      // 放射中は固定刻みの戦闘の先端に合わせる。同時行動では溜めを省く。
      const shot = this.breathShot;
      const progress = beat + shot.t * 1000 / duration;
      t = shot.alive ? (shot.t ? progress : Math.min(t, beat)) : Math.max(t, progress);
      this.elapsed = t * duration;
    }
    if (this.hailRadius && hailSeconds !== null) {
      t = hailSeconds ? beat + hailSeconds * 1000 / duration : Math.min(t, beat);
      this.elapsed = t * duration;
    }
    const alpha = unit(t * 9) * (1 - unit((t - .72) / .28) ** 1.6);
    const color = accent?.color ?? (night ? 0xff8947 : 0xff649c);
    const sky = accent?.sky ?? (night ? 0x030519 : 0x180625);
    const focus = this.shared ? 370 : 100;
    let dx = 0, dy = 0;
    if (this.caster && this.motif !== 'curtain') {
      dx = Math.max(-focus, Math.min(focus, (this.caster.x - cam.scrollX - cam.width / 2) * cam.zoom));
      dy = Math.max(-106, Math.min(106, (this.caster.y - 30 - cam.scrollY - cam.height / 2) * cam.zoom));
    }
    if (this.hailRadius && this.caster) {
      dx = (this.caster.x - cam.scrollX - cam.width / 2) * cam.zoom;
      dy = (this.caster.y - 8 - cam.scrollY - cam.height / 2) * cam.zoom;
    }
    if (cone) {
      dx = (cone.x - cam.scrollX - cam.width / 2) * cam.zoom;
      dy = (cone.y - cam.scrollY - cam.height / 2) * cam.zoom;
    }
    this.root.setPosition(cam.width / 2 + dx / cam.zoom, cam.height / 2 + dy / cam.zoom).setScale(1 / cam.zoom);
    if (!this.sound && t >= beat) {
      this.sound = true;
      if (night) audio.fireworkBoom();
      else if (this.motif === 'drake' || this.motif === 'wolf') audio.fx(this.motif === 'drake' ? 'fire' : 'ice');
      else if (flower) audio.impactBass(98);
      else if (accent) audio.impactBass(accent.chord[0], this.shared ? .58 : 1);
    }
    if (this.hailRadius && this.landed < HAIL.waves && t >= beat + (this.landed + 1) * HAIL.interval * 1000 / duration) {
      this.landed++;
      audio.impact('hit_ice', this.landed === HAIL.waves ? .95 : .55);
      this.impactAt = this.elapsed;
    }
    this.pixels(cam, t, beat, duration, dx, dy);
    const kick = this.impactAt === undefined ? 0 : unit(1 - (this.elapsed - this.impactAt) / 200);
    const pulse = Math.max(kick, unit(1 - Math.abs(t - beat) * 10));
    this.shade.clear().fillStyle(sky, alpha * (this.shared ? .28 : night ? .95 : .86)).fillRect(-1600, -900, 3200, 1800);
    if (pulse > 0 && !this.shared) {
      const bright = this.motif === 'wings' || this.motif === 'banner' || this.motif === 'lyre';
      this.shade.fillStyle(accent?.light ?? 0xffd5e6, (bright ? .36 : .13) * pulse).fillRect(-1600, -900, 3200, 1800);
    }
    const r = this.shared ? 245 : 460;
    this.halo.setTint(color).setDisplaySize(r * (1 + pulse),r * (.85 + pulse)).setAlpha((.29 + .46 * pulse) * alpha);
    if (cone) {
      // Blenderの16×9画角で口は左から2.3、半径12、半角15°。口を軸に回転させる。
      const width = cone.reach * cam.zoom * 16 / 12;
      const angle = cone.angle;
      const frame = filmFrame(t);
      // 素材は24コマ。火が伸びる途中は1コマの間も実際の射程に合わせる。
      const front = unit((t - beat) * duration / (1000 * cone.duration));
      const rendered = unit(((frame + .5) / 24 - beat) * duration / (1000 * cone.duration));
      const length = width * (rendered > 0 && front < 1 ? front / rendered : 1);
      this.film?.setFrame(frame).setOrigin(2.3 / 16, .5).setRotation(angle)
        .setDisplaySize(length, length * 9 / 16 * Math.tan(cone.half) / Math.tan(Math.PI / 12)).setAlpha(alpha);
      return t < 1;
    }
    const width = this.hailRadius ? this.hailRadius * cam.zoom * 16 / 6.5
      : this.shared ? (this.motif === 'prism' ? 624 : 520) : 1280;
    if (accent?.mark && this.markLayer && this.caster) {
      const x = (this.caster.x - cam.scrollX - cam.width / 2) * cam.zoom - dx;
      const y = (this.caster.y - cam.scrollY - cam.height / 2) * cam.zoom - dy;
      this.markLayer.setPosition(x, y - 14).setScale(this.caster.facing < 0 ? -1.22 : 1.22, 1.22);
      drawHeroMark(this.markLayer, accent.mark, t, beat);
      this.halo.setPosition(x, y - 88);
      // 既存の小型映像は、本人の図案を引き立てる背景光だけに使う。
      this.film?.setTint(color).setPosition(x, y - 70).setFrame(filmFrame(t))
        .setDisplaySize(width, width * 9 / 16).setAlpha(alpha * .32);
      return t < 1;
    }
    this.film?.setFrame(filmFrame(t)).setDisplaySize(width, width * 9 / 16).setAlpha(alpha);
    return t < 1;
  }
}
