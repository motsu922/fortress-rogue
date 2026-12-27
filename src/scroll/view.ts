import { pixelText } from './pixelDigits';
import { clamp, type Body, type Enemy, type Point, type ScrollBattle, type ScrollEvent } from '../core/scrollBattle';
import { animDefOf, type AnimName } from '../rendering/spriteSheets';
import { type MeadowArt } from './assets';
import type { EnemyOutline } from './enemyOutline';
import { DamagePopups } from './damagePopups';

const { round, sin, cos, PI } = Math;
const tau = PI * 2;
interface Fx extends ScrollEvent { age: number }
export class MeadowView {
  protected fx: Fx[] = [];
  /** 戦場に描く文字の書体。$ は大きさ */
  protected face = '900 $px "Arial Black", "Yu Gothic UI", sans-serif';
  protected numbers = new DamagePopups();
  protected readonly enemyOutline?: EnemyOutline;
  protected clock = 0;
  camera = 0;
  ground = 0;
  constructor(readonly ctx: CanvasRenderingContext2D, readonly art: MeadowArt) {}

  reset() {
    this.fx.length = 0;
    this.numbers.reset();
    this.camera = this.clock = 0;
  }

  screenToWorld(x: number, y: number): Point { return { x: this.camera + x, z: this.ground - y }; }
  pick(g: ScrollBattle, x: number, y: number) {
    const p = this.screenToWorld(x, y);
    return g.heroes.find(h => h.hp && Math.abs(p.x - h.x) < 51 && Math.abs(p.z - h.z - 37) < 51);
  }

  protected text(str: string, x: number, y: number, size: number, color = '#fff', edge = '#291b32') {
    const c = this.ctx;
    c.font = this.face.replace('$', String(size));
    c.lineJoin = 'round';
    c.lineWidth = 5; c.textAlign = 'center'; c.strokeStyle = edge; c.fillStyle = color;
    c.strokeText(str, round(x), round(y)); c.fillText(str, round(x), round(y));
  }

  private backdrop(height: number) {
    const { ctx: c, ground: y, camera: x, art: { images: a } } = this;
    const farWidth = 1550;
    for (let j = -round(x * .084) % farWidth; j < 1280; j += farWidth) {
      c.drawImage(a.far, j, y - 736, farWidth, 740);
    }
    const wide = 1240;
    const fog = c.createLinearGradient(0, y - 240, 0, y);
    fog.addColorStop(0, '#fff5d200'); fog.addColorStop(1, '#fff5d26b');
    c.fillStyle = fog; c.fillRect(0, 0, 1280, y);
    for (let j = -round(x * .36 + 90) % wide; j < 1280; j += wide) {
      c.drawImage(a.near, j, y - 380, wide, 422);
    }
    // 飛んでいく葉と、近景の小さな花。
    for (let i = 0; i < 28; i++) {
      const u = (i * 293 - this.clock * 32 - x * .65) % 1320;
      const v = y - 68 - (i * 127 % 386) + 25 * sin(this.clock + i);
      c.fillStyle = i % 3 ? '#fdffd5d0' : '#78af36';
      c.fillRect(round(u < 0 ? u + 1320 : u), round(v), 6, 3);
    }
    for (let j = -(round(x) % 128); j < 1280; j += 128) {
      for (let h = y + 46; h < height; h += 112) c.drawImage(a.soil, 0, 0, 64, 56, j, h, 128, 112);
      c.drawImage(a.soil, 192, 0, 64, 77, j, y - 52, 128, 154);
    }
    for (let i = 0; i < 48; i++) {
      const u = (i * 317 - round(x)) % 1370;
      const px = u < 0 ? u + 1370 : u;
      const py = y - 5 - i * 7 % 21;
      c.fillStyle = '#428726'; c.fillRect(px, py, 3, y - py + 5);
      c.fillStyle = ['#fff9df', '#ff8c9c', '#ffde75'][i % 3];
      c.fillRect(px - 4, py, 11, 4); c.fillRect(px, py - 3, 4, 10);
      c.fillStyle = '#ffb739'; c.fillRect(px, py, 3, 3);
    }
    const shade = c.createLinearGradient(0, y + 25, 0, height);
    shade.addColorStop(0, '#220e2400'); shade.addColorStop(1, '#160f20cf');
    c.fillStyle = shade; c.fillRect(0, y + 25, 1280, height - y);
  }

  private ledge(x: number, y: number, width: number) {
    const { ctx: c, art: { images: a } } = this;
    c.save();
    c.beginPath();
    c.moveTo(x, y - 50); c.lineTo(x + width, y - 50);
    for (let n = 0; n < 4; n++) {
      c.lineTo(x + width - n * 10, y + 10 + n * 10);
      c.lineTo(x + width - n * 10 - 10, y + 10 + n * 10);
    }
    for (let n = 3; n >= 0; n--) {
      c.lineTo(x + n * 10, y + 10 + n * 10);
      c.lineTo(x + n * 10, y + n * 10);
    }
    c.closePath(); c.clip();
    c.fillStyle = '#382031'; c.fillRect(x, y + 6, width, 38);
    for (let j = x; j < x + width; j += 96) c.drawImage(a.soil, 192, 0, 64, 77, j, y - 39, 96, 116);
    c.fillStyle = '#2a1229aa'; c.fillRect(x, y + 31, width, 12);
    c.restore();
    for (const dx of [33, 54, width - 69]) {
      c.fillStyle = '#435825'; c.fillRect(x + dx, y + 9, 4, dx % 24 + 32);
      for (let n = 0; n < 4; n++) {
        c.fillStyle = n % 2 ? '#5d992f' : '#9dbb34';
        c.fillRect(x + dx + (n % 2 ? -5 : 2), y + 16 + n * 7, 7, 6);
      }
    }
  }

  /** progress（0〜1）を渡すと、その割合のコマを出す（回避・溜め・のけぞり・決めポーズ。DECISIONS 718） */
  protected unit(b: Body, id: string, anim: AnimName, hero: boolean, selected: boolean, boss: boolean, phase: number, sequence?: readonly number[], progress?: number) {
    const c = this.ctx, image = this.art.images[id], d = this.art.manifest.units![id];
    const x = round(b.x), y = round(this.ground - b.z);
    if (b.dead > .62 || x < this.camera - 180 || x > this.camera + 1450) return;
    const def = animDefOf(d.animations, anim)!;
    const t = progress !== undefined ? progress : anim === 'death' ? b.dead / .62 : anim === 'attack' || anim === 'cast' ? 1 - b.swing / (boss ? .55 : b.casting ? .44 : .3) : undefined;
    const k = t === undefined ? Math.floor((this.clock + phase) * def.fps) % def.frames : clamp(Math.floor(t * def.frames), 0, def.frames - 1);
    const cols = image.width / d.frameWidth, frame = (def.start ?? def.row * cols) + (sequence?.[k] ?? k);
    const w = d.frameWidth, h = d.frameHeight;
    const flying = hero && !(b as ScrollBattle['hero']).grounded;
    c.save();
    if (b.dead > 0) c.globalAlpha = 1 - b.dead / .62;
    c.fillStyle = '#180c27aa'; c.beginPath();
    c.ellipse(x, flying ? this.ground : y + 2, boss ? 84 : (b as Enemy).mid ? 54 : hero ? 32 : 26, boss ? 13 : 7, 0, 0, tau); c.fill();
    if (selected) {
      c.strokeStyle = '#fff491'; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y + 1, 40, 8, 0, 0, tau); c.stroke();
      const top = y - h - 20 + round(sin(this.clock * 6) * 4);
      c.beginPath(); c.moveTo(x - 12, top); c.lineTo(x + 12, top); c.lineTo(x, top + 12); c.closePath();
      c.strokeStyle = '#773317'; c.stroke(); c.fillStyle = '#ffdf49'; c.fill();
    }
    const foe = hero && !!(b as ScrollBattle['hero']).foe;
    if (!boss && (!hero || foe) && !(b as Enemy).mid && b.hp > 0 && (foe || b.hp < b.maxHp)) {
      c.fillStyle = '#321b23'; c.fillRect(x - 21, y - h, 42, 7);
      c.fillStyle = '#ff6262'; c.fillRect(x - 19, y - h + 2, round(38 * b.hp / b.maxHp), 3);
    }
    c.translate(x, y); c.scale(b.face, 1);
    const sx = frame % cols * w, sy = Math.floor(frame / cols) * h;
    const dx = -w / 2, dy = -round(h * (d.anchorY ?? 1));
    const outline = (!hero || foe) && b.hp > 0 && c.globalAlpha > 0 ? this.enemyOutline : undefined;
    outline?.draw(c, id, frame, image, sx, sy, w, h, dx, dy);
    // 被弾時も輪郭は赤いまま、元の絵だけを明るくする。
    if (b.hit > .055) c.filter = 'brightness(1.9)';
    if (!outline || b.hit > .055) c.drawImage(image, sx, sy, w, h, dx, dy, w, h);
    c.restore();
  }

  /** 影も枠も無い、姿だけ（残像用） */
  protected image(id: string, anim: AnimName, x: number, y: number, face: number, t: number) {
    const c = this.ctx, image = this.art.images[id], d = this.art.manifest.units![id], def = animDefOf(d.animations, anim)!;
    const cols = image.width / d.frameWidth, frame = (def.start ?? def.row * cols) + clamp(Math.floor(t * def.frames), 0, def.frames - 1), w = d.frameWidth, h = d.frameHeight;
    c.save(); c.translate(x, y); c.scale(face, 1);
    c.drawImage(image, frame % cols * w, Math.floor(frame / cols) * h, w, h, -w / 2, -round(h * (d.anchorY ?? 1)), w, h);
    c.restore();
  }

  private warn(g: ScrollBattle) {
    if (!g.warning) return;
    const c = this.ctx, floor = this.ground;
    for (const x of g.zones) {
      const w = g.gate ? 78 : 495, h = g.gate ? floor : 92;
      const grad = c.createLinearGradient(0, floor, 0, floor - h);
      grad.addColorStop(0, '#fc1642c4'); grad.addColorStop(1, '#ff00221a');
      c.fillStyle = grad; c.fillRect(x - w, floor - h, 2 * w, h);
      c.fillStyle = '#ffebc6';
      c.fillRect(x - w, floor - 4, 2 * w, 5);
      c.fillStyle = '#ff2935';
      c.fillRect(x - w, floor - 4, 2 * w * (1 - g.warning / 1.55), 5);
      this.text('!', x, floor - (g.gate ? 132 : 220), 46, '#ffe582', '#8b1332');
    }
  }

  protected effect(f: Fx, g: ScrollBattle) {
    const c = this.ctx, t = f.age, x = round(f.x), y = round(this.ground - f.z);
    c.save();
    if (f.kind === 'coin') {
      const a = clamp((t - .24) * 2, 0, 1) ** 2;
      const px = x + (g.hero.x - x) * a, py = y - 23 - sin(Math.min(t * 5, PI)) * 60;
      c.globalAlpha = 1 - a;
      c.fillStyle = '#ffae26'; c.strokeStyle = '#fff690'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(px, py, Math.abs(cos(t * 15)) * 8 + 1, 11, 0, 0, tau); c.fill(); c.stroke();
      c.fillStyle = 'white'; c.fillRect(px - 1, py - 6, 3, 8);
    } else if ((f.kind === 'cut' || f.kind === 'evade') && t < .38) {
      c.globalAlpha = 1 - t / .38;
      const x1 = f.from?.x ?? (x + f.n * 165), y1 = this.ground - (f.from?.z ?? (f.z + 52));
      for (let j = -1; j < 2; j++) {
        c.lineWidth = j ? 4 : 13; c.strokeStyle = j ? '#ffe790' : f.color;
        c.beginPath(); c.moveTo(x1, y1 + j * 33); c.lineTo(x, y - j * 23); c.stroke();
      }
      c.lineWidth = 4; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x, y); c.stroke();
    } else if (f.kind === 'blast') {
      c.globalAlpha = clamp(1 - t * 2, 0, 1);
      for (let j = -5; j <= 5; j++) this.spriteFx('dirt', x + j * 98, y, 150, t);
      c.strokeStyle = '#ffed92'; c.lineWidth = 11;
      c.beginPath(); c.ellipse(x, y - 55, f.n, 42, -.03, 0, tau); c.stroke();
    } else if (this.art.manifest.effects![f.kind]) {
      this.spriteFx(f.kind, x, y, f.n, t);
    }
    c.restore();
  }

  private spriteFx(id: string, x: number, y: number, w: number, t: number) {
    const d = this.art.manifest.effects![id], img = this.art.images[id], k = Math.floor(t * d.fps);
    if (k >= d.frames) return;
    const h = round(d.frameHeight * w / d.frameWidth);
    this.ctx.drawImage(img, k * d.frameWidth, 0, d.frameWidth, d.frameHeight, x - w / 2, y - round(h * (d.anchorY ?? .5)), w, h);
  }

  receive(events: ScrollEvent[]) {
    for (const e of events) {
      if (e.kind === 'energy') this.numbers.gain(e.from ?? e, e.n);
      else if (e.damage) this.numbers.add(e.damage.target, e.n, e.damage.critical, e.damage.skill, e.damage.tone);
      else this.fx.push({ ...e, age: 0 });
    }
  }

  draw(g: ScrollBattle, dt: number, aim?: Point) {
    const c = this.ctx, height = c.canvas.height;
    this.clock += dt;
    this.ground = height - 155;
    const focus = g.manual ? g.hero.x : g.travel;
    const cam = clamp(focus - 417, 0, g.edge - 925);
    this.camera += (cam - this.camera) * (1 - Math.exp(-dt * 7));
    c.imageSmoothingEnabled = false;
    this.backdrop(height);
    c.save();
    c.translate(-round(this.camera), 0);
    for (const p of g.route.ledges) if (p.end > this.camera && p.x < this.camera + 1280) {
      this.ledge(p.x - 10, this.ground - p.z, p.end - p.x + 20);
    }
    this.warn(g);
    for (const [i, e] of g.enemies.entries()) {
      const anim = this.anim(e, e.tell > 0 || (e.boss && !!g.warning));
      this.unit(e, e.id, anim, false, false, e.boss, i * .17);
    }
    for (const h of g.heroes) {
      const anim = this.anim(h, !h.grounded);
      this.unit(h, h.def.id, anim, true, g.manual && h === g.hero, false, h.index * .15);
    }
    for (const s of g.shots) {
      const arrow = s.kind === 'arrow' || s.kind === 'wind' || s.kind === 'stone';
      const img = this.art.images[arrow ? 'arrow' : s.kind === 'bomb' ? 'bomb' : 'orb'];
      c.save(); c.translate(round(s.x), round(this.ground - s.z)); c.rotate(Math.atan2(-s.vz, s.vx));
      const trail = c.createLinearGradient(-82, 0, 0, 0);
      trail.addColorStop(0, 'transparent');
      trail.addColorStop(1, s.owner < 0 ? '#ff4234' : s.kind === 'bolt' ? '#bd56ff' : '#9affd9');
      c.fillStyle = trail; c.fillRect(-82, -4, 82, 8);
      if (arrow) c.drawImage(img, -29, -7, 58, 14);
      else c.drawImage(img, -18, -18, 36, 36);
      c.restore();
    }
    for (const s of g.impacts) {
      const x = s.x + 370 * s.delay, y = this.ground - s.z - 1200 * s.delay;
      c.fillStyle = '#ffb339'; c.beginPath(); c.moveTo(x + 55, y - 165); c.lineTo(x - 27, y); c.lineTo(x + 31, y + 5); c.fill();
      c.fillStyle = '#ffe692'; c.beginPath(); c.arc(x, y, 33, 0, tau); c.fill();
    }
    for (const f of this.fx) { this.effect(f, g); f.age += dt; }
    this.fx = this.fx.filter(f => f.age < .76);
    if (aim) {
      const from = g.hero, y = this.ground - aim.z;
      c.lineWidth = 4; c.strokeStyle = '#fff6aa'; c.fillStyle = '#ffde692f';
      c.beginPath(); c.moveTo(from.x, this.ground - from.z - 40); c.lineTo(aim.x, y); c.stroke();
      c.beginPath(); c.arc(aim.x, y, from.def.art === 'meteor' ? 185 : 38, 0, tau); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.fillRect(aim.x - 15, y - 2, 30, 4); c.fillRect(aim.x - 2, y - 15, 4, 30);
    }
    c.restore();
    this.numbers.draw(c, dt, p => ({ x: p.x - this.camera, y: this.ground - p.z }));
    if (g.combo >= 5) pixelText(this.ctx, g.combo + ' HIT', 1173, 160, 3, 'yellow');
  }
  protected anim(b: Body | Enemy, aim: boolean): AnimName {
    if (!b.hp) return 'death';
    if (b.swing > 0) return b.casting ? 'cast' : 'attack';
    if (b.hit > 0) return 'hit';
    if (aim) return 'aim';
    return b.walking ? 'walk' : 'idle';
  }
}
