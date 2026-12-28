import type { Enemy, Hero, Point, ScrollBattle, ScrollEvent } from '../core/scrollBattle';
import type { Area } from '../core/valleyPowers';
import { StudioImpacts } from './studioImpacts';
import { ENERGY } from '../data/valleyEnergy';
import { AREA_INK, drawArea } from './areaMarks';

type Ctx = CanvasRenderingContext2D;
type Screen = { x: number; y: number; k: number };
const { sin, cos, PI, min, max, round } = Math, TAU = PI * 2;
const ease = (v: number) => { const k = min(1, max(0, v)); return k * k * (3 - 2 * k); };
const out = (v: number) => 1 - (1 - min(1, max(0, v))) ** 3;
function glow(c: Ctx, x: number, y: number, r: number, ink: string) {
  const a = c.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, ink); a.addColorStop(1, ink.slice(0, 7) + '00');
  c.fillStyle = a; c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** 技のときの体の動き。dx は地面に沿った踏み込み、残りは足元を軸にした伸び縮みと傾き（DECISIONS 737） */
export interface Pose { dx: number; sx: number; sy: number; tilt: number }
const melee = (h: Hero) => { const w = h.def.kit?.moves[h.charge?.slot ?? h.castSlot]?.w; return !!(w?.melee || w?.leap); };
export function castPose(h: Hero): Pose | undefined {
  const close = melee(h);
  if (h.charge) {
    // 溜めでは足元を固定して重心を下げる。
    const u = ease(1 - h.charge.left / h.charge.max);
    return close ? { dx: -34 * u, sx: 1 + .22 * u, sy: 1 - .08 * u, tilt: -.2 * u }
      : { dx: -16 * u, sx: 1 + .16 * u, sy: 1 - .05 * u, tilt: -.1 * u };
  }
  if (!h.casting || h.swing <= 0 || !h.castSlot) return;
  // 放つ：一気に踏み込み、少し残してから戻る
  const v = 1 - h.swing / ENERGY.cast.swing, go = out(v * 4), back = 1 - ease((v - .55) / .45);
  return close ? { dx: (-34 + 154 * go) * back, sx: 1 + .22 * back, sy: 1 + (.16 * go - .08) * back, tilt: (.44 * go - .2) * back }
    : { dx: (-16 + 60 * go) * back, sx: 1 + (.16 + .04 * go) * back, sy: 1 + (.19 * go - .05) * back, tilt: (.26 * go - .1) * back };
}

interface Flight { from: Point; to: Point; foe?: Enemy; color: string; t: number; time: number; radius: number; drop: boolean }
interface Burst { at: Point; color: string; t: number; r: number; ground: boolean }
/** 効果を渡した仲間 by から、受け取った仲間 to へ。gone は放ってからの秒数 */
interface Chain { by: number[]; to: number; t: number; gone: number }
/** 放った（着弾した）後、効いた範囲を見せておく秒数 */
const AREA_SEC = .8;
const CHAIN = { grow: .24, fade: .9 };
interface Label { on: Hero | Enemy; text: string; color: string; t: number; row: number }

/** 技の「溜め→発射→着弾→効果」を、通常攻撃より前に出して見せる（DECISIONS 725）。戦いの結果には触れない。 */
export class SkillShow {
  readonly impacts = new StudioImpacts();
  private flights: Flight[] = [];
  private bursts: Burst[] = [];
  private labels: Label[] = [];
  private chains: Chain[] = [];
  /** 放った技が効いた範囲。残る技（回復の陣など）は場の表示にまかせる */
  private areas: { area: Area; t: number; wait: number }[] = [];
  private seen = new WeakMap<object, Record<string, number>>();
  private shade = 0;
  private clock = 0;
  private ink = '#ffe15c';
  /** 盾と回復の文字は、技を放った直後だけ（通常攻撃の小さな盾では出さない） */
  private aidUntil = 0;
  constructor(private readonly surface: (p: Point) => Screen) {}
  reset() { this.impacts.reset(); this.flights = []; this.bursts = []; this.labels = []; this.chains = []; this.areas = []; this.seen = new WeakMap(); this.shade = 0; }

  receive(events: ScrollEvent[], g?: ScrollBattle) {
    this.impacts.receive(events);
    for (const e of events) {
      if (e.kind === 'cast' && g?.heroes[e.helper!].charge?.by.length) {
        this.chains = this.chains.filter(c => c.to !== e.helper);
        this.chains.push({ by: g.heroes[e.helper!].charge!.by, to: e.helper!, t: 0, gone: 0 });
      }
      if (e.kind === 'launch') {
        this.ink = e.color.slice(0, 7); this.aidUntil = this.clock + e.n + .9;
        const w = e.helper === undefined ? undefined : g?.heroes[e.helper].def.kit?.moves[g.heroes[e.helper].castSlot]?.w;
        for (const area of e.areas ?? []) if (!area.stay) this.areas.push({ area, t: 0, wait: e.n });
        this.bursts.push({ at: e.from!, color: this.ink, t: 0, r: 62, ground: false });
        const to = { x: e.x, z: 0, depth: e.depth };
        if (e.n) this.flights.push({ from: e.from!, to, foe: e.foe, color: this.ink, t: 0, time: e.n, radius: max(46, e.radius ?? 60), drop: !!(w?.meteor || w?.airstrike) });
        else if (['heal', 'shield', 'rally'].includes(e.heroArt ?? '')) this.bursts.push({ at: to, color: this.ink, t: 0, r: e.radius ?? 90, ground: true });
      } else if (e.damage?.skill && e.n) {
        const b = e.damage.target;
        if (!this.bursts.some(q => q.at === b && q.t < .12)) this.bursts.push({ at: b, color: e.damage.impact?.color ?? this.ink, t: 0, r: 'boss' in b && b.boss ? 120 : 74, ground: false });
      }
    }
  }

  private say(on: Hero | Enemy, text: string, color: string) {
    const key = text.replace(/[\d＋ ]/g, '');
    if (this.labels.some(l => l.on === on && l.t < 1 && l.text.replace(/[\d＋ ]/g, '') === key)) return;
    this.labels.push({ on, text, color, t: 0, row: this.labels.filter(l => l.on === on && l.t < .9).length % 3 });
  }

  /** 状態の変わり目を見て、付いた効果を文字にする。どの英雄の技でも同じように出る */
  private watch(g: ScrollBattle) {
    const turn = (b: Hero | Enemy, on: Hero | Enemy, now: Record<string, number>, names: Record<string, [string, string]>) => {
      const was = this.seen.get(b);
      if (was) for (const k in names) if (now[k] > 0 && !(was[k] > 0)) this.say(on, ...names[k]);
      this.seen.set(b, now);
      return was;
    };
    // 対戦では、掛かった効果は写しが持つ。文字は本人の頭上に出す（DECISIONS 751）
    const bodies = g.held ? g.heroes.filter(h => h.hp).map(h => ({ ...g.held!(h), on: h as Hero | Enemy })) : g.enemies.filter(e => e.hp && e.awake).map(e => ({ e, links: g.links, on: e as Hero | Enemy }));
    for (const { e, links, on } of bodies) turn(e, on, { slow: e.slow, vuln: e.vuln, poison: +links.poisoned(e), ice: e.broken || e.stun ? 0 : e.frozen, stun: e.stun ?? 0,
      sleep: e.fx.sleep, root: e.fx.root, magnet: e.fx.magnet, mark: e.fx.mark, fling: +!!e.fling, soul: +!!e.fx.soul, hunt: +g.heroes.some(h => h.fx.hunt === e), bare: e.stats.armor ? e.fx.bare : 0 }, {
      slow: ['鈍足', '#8fd8ff'], vuln: ['防御ダウン', '#ff9ad5'], poison: ['毒', '#d98aff'], ice: ['動けない', '#9fe8ff'], stun: ['スタン', '#ffe15c'], sleep: ['眠り', '#c9b6ff'],
      root: ['拘束', '#8fe39a'], magnet: ['磁力', '#ff9a9a'], mark: ['狙いの印', '#ffd27a'], fling: ['吹き飛ばし', '#ffd27a'], soul: ['魂の印', '#c58cff'], hunt: ['獲物', '#b589ff'], bare: ['防御破壊', '#ffb35c'] });
    for (const h of g.heroes) if (h.hp) {
      const was = turn(h, h, { boost: h.fx.actions, hide: h.fx.hidden, ammo: +!!h.fx.ammo, meal: h.fx.meal, bless: +!!h.fx.undying, flag: g.powers.flagged(h) - 1, brace: h.fx.brace, wrath: +(h.fx.wrath >= h.maxHp * .4), barrier: h.fx.barrier, hp: h.hp }, {
        boost: ['攻撃アップ', '#ffc653'], hide: ['身を隠す', '#c9d2e8'], ammo: ['次の技を改造', '#ffb35c'], meal: ['次の技のコスト−' + h.fx.meal, '#ffe15c'], flag: ['軍旗で攻撃アップ', '#ffd23f'], bless: ['加護', '#fff0a8'], brace: ['仲間をかばう', '#ffb35c'], wrath: ['逆鱗が高まる', '#ff7a5c'] });
      if (!was || this.clock > this.aidUntil) continue;
      if (h.fx.barrier > was.barrier + 1) this.say(h, '盾 ' + round(h.fx.barrier), '#7fdcff');
    }
  }

  private oval(c: Ctx, p: Screen, r: number, from = 0, to = TAU) { c.beginPath(); c.ellipse(p.x, p.y, r * p.k, r * p.k * .42, 0, from, to); }

  /** 仲間と敵の後ろ：溜めの間は戦場を暗くし、足元に陣を描く */
  under(c: Ctx, g: ScrollBattle, dt: number) {
    this.clock += dt;
    this.watch(g);
    const busy = g.heroes.filter(h => h.hp && h.charge);
    const goal = busy.length ? .56 : this.flights.length ? .34 : 0;
    this.shade += (goal - this.shade) * (1 - Math.exp(-dt * 13));
    if (this.shade > .01) { c.save(); c.globalAlpha = this.shade; c.fillStyle = '#0b0724'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); }
    for (const h of busy) {
      const p = this.surface(h), u = 1 - h.charge!.left / h.charge!.max, ink = h.def.kit!.moves[h.charge!.slot].color.slice(0, 7);
      c.save();
      glow(c, p.x, p.y, 130 * p.k * (.5 + .5 * u), ink + 'aa');
      c.strokeStyle = ink; c.lineWidth = 5; this.oval(c, p, 74 * out(u * 2)); c.stroke();
      c.strokeStyle = '#fff8e0'; c.lineWidth = 3;
      for (let i = 0; i < 3; i++) { const a = this.clock * 6 + i * TAU / 3; this.oval(c, p, 58 * out(u * 2), a, a + 1.1); c.stroke(); }
      c.restore();
    }
    // 溜めの間は、いまの狙いで効果が届く範囲を予告する
    for (const h of busy) for (const a of g.powers.areas(h, h.charge!.slot, g.powers.goal(h)))
      drawArea(c, this.surface, a, a.r * out((1 - h.charge!.left / h.charge!.max) * 2.5), this.clock, { color: AREA_INK[a.tone], foe: h.foe, quiet: a.r > 400 });
    for (const s of this.areas) {
      s.t += dt;
      const u = (s.t - s.wait) / AREA_SEC;
      drawArea(c, this.surface, s.area, s.area.r, this.clock, { color: AREA_INK[s.area.tone], alpha: min(1, max(0, (1 - u) / .5)), quiet: s.area.r > 400 });
    }
    this.areas = this.areas.filter(s => s.t < s.wait + AREA_SEC);
    this.impacts.draw(c,this.surface,dt);
    for (const h of busy) this.aims(c, g, h);
    // 着弾する所を先に見せる
    for (const f of this.flights) {
      const p = this.surface(this.goal(f)), u = f.t / f.time;
      c.save(); c.fillStyle = f.color + '33'; c.strokeStyle = f.color; c.lineWidth = 4;
      this.oval(c, p, f.radius); c.fill(); c.stroke();
      c.strokeStyle = '#fff8e0'; c.lineWidth = 3; this.oval(c, p, f.radius * (2 - u)); c.stroke(); c.restore();
    }
  }
  /** 溜めの間、いまの狙いに照準を出す（DECISIONS 728） */
  private aims(c: Ctx, g: ScrollBattle, h: Hero) {
    const kind = g.powers.picks(h);
    if (!kind) return;
    const q = h.charge!, ink = kind === 'foe' ? '#ff6a5c' : '#7dffab', to = g.powers.goal(h);
    const on = kind === 'foe' ? q.foe : g.heroes[q.mate ?? -1];
    c.save(); c.strokeStyle = ink; c.lineWidth = 3;
    const p = this.surface(on ? { x: on.x, depth: on.depth, z: 0 } : { ...to, z: 0 }), from = this.surface({ x: h.x, depth: h.depth, z: 0 });
    c.setLineDash([12, 9]); c.lineDashOffset = -this.clock * 60; c.lineWidth = 4;
    c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(p.x, p.y); c.stroke(); c.setLineDash([]);
    const r = (on && 'stats' in on ? on.stats.radius + 22 : 50);
    c.strokeStyle = '#fff8e0'; c.lineWidth = 9; for (let i = 0; i < 4; i++) { this.oval(c, p, r, i * TAU / 4 + .25, (i + 1) * TAU / 4 - .25); c.stroke(); }
    c.strokeStyle = ink; c.lineWidth = 5; for (let i = 0; i < 4; i++) { this.oval(c, p, r, i * TAU / 4 + .25, (i + 1) * TAU / 4 - .25); c.stroke(); }
    c.restore();
  }
  private goal(f: Flight): Point { return f.foe?.hp && Math.hypot(f.foe.x - f.to.x, f.foe.depth - (f.to.depth ?? 0)) < 130 ? { x: f.foe.x, depth: f.foe.depth, z: 0 } : f.to; }

  /** 仲間と敵の前：集まる光、飛ぶ弾、着弾、付いた効果 */
  over(c: Ctx, g: ScrollBattle, dt: number, face: string) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const h of g.heroes) if (h.hp && h.charge) {
      const p = this.surface({ x: h.x, depth: h.depth, z: 44 }), u = 1 - h.charge.left / h.charge.max, ink = h.def.kit!.moves[h.charge.slot].color.slice(0, 7);
      c.fillStyle = ink;
      for (let i = 0; i < 14; i++) {
        const v = (u * 1.7 + i * .37) % 1, a = i * 2.4 + v, r = 120 * (1 - v) * p.k, s = round(3 + 5 * v);
        c.fillRect(round(p.x + cos(a) * r), round(p.y + sin(a) * r * .75), s, s);
      }
      glow(c, p.x, p.y, 74 * u * p.k, ink + '55');
    }
    // 弾として飛ぶ技は、通常の弾より大きく光らせる
    for (const s of g.shots) if (s.owner >= 0 && s.flight?.move && s.flight.move !== g.heroes[s.owner].def.kit?.moves[0]) {
      const p = this.surface(s), q = this.surface({ x: s.x - s.vx * .16, depth: s.depth - s.vd * .16, z: s.z - s.vz * .16 }), ink = s.flight.move.color.slice(0, 7);
      this.trail(c, q, p, ink, 15); glow(c, p.x, p.y, 46, ink + 'dd');
    }
    for (const f of this.flights) {
      f.t += dt;
      const at = (u: number) => {
        const v = max(0, min(1, u)), to = this.goal(f);
        return f.drop ? this.surface({ x: to.x - 210 * (1 - v), depth: to.depth, z: 30 + 560 * (1 - v) })
          : this.surface({ x: f.from.x + (to.x - f.from.x) * v, depth: (f.from.depth ?? 0) + ((to.depth ?? 0) - (f.from.depth ?? 0)) * v, z: 38 + 70 * sin(PI * v) });
      };
      const u = f.t / f.time, p = at(u), size = f.drop ? 34 : 22;
      for (let i = 5; i > 0; i--) { c.globalAlpha = .75 - i * .12; this.trail(c, at(u - i * .06), at(u - (i - 1) * .06), f.color, size - i * 2.5); }
      c.globalAlpha = 1;
      glow(c, p.x, p.y, size * 3, f.color + 'ee');
      c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(p.x, p.y, size * .5, 0, TAU); c.fill();
      if (f.t >= f.time) this.bursts.push({ at: { ...this.goal(f) }, color: f.color, t: 0, r: max(110, f.radius * 1.5), ground: true });
    }
    this.flights = this.flights.filter(f => f.t < f.time);
    for (const b of this.bursts) {
      b.t += dt;
      const u = b.t / .5, e = out(u), body = 'hp' in b.at, z = b.ground ? 0 : body ? ('stats' in b.at ? (b.at as Enemy).stats.radius + (b.at as Enemy).air : 38) : b.at.z;
      const p = this.surface({ x: b.at.x, depth: b.at.depth, z }), r = b.r * p.k;
      c.globalAlpha = max(0, 1 - u);
      glow(c, p.x, p.y, r * (1.2 - .4 * e), b.color + '66');
      c.strokeStyle = b.color; c.lineWidth = 14 * (1 - e) + 2;
      if (b.ground) { this.oval(c, p, b.r * e); c.stroke(); }
      else { c.beginPath(); c.arc(p.x, p.y, r * e, 0, TAU); c.stroke(); }
      c.strokeStyle = '#fffbe8'; c.lineWidth = 5 * (1 - e) + 1; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + b.r; c.moveTo(p.x + cos(a) * r * e * .55, p.y + sin(a) * r * e * .5); c.lineTo(p.x + cos(a) * r * (.35 + e), p.y + sin(a) * r * (.3 + e * .85)); }
      c.stroke();
    }
    this.bursts = this.bursts.filter(b => b.t < .5);
    c.restore();
    this.drawChains(c, g, dt);
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const l of this.labels) {
      l.t += dt;
      const b = l.on, p = this.surface({ x: b.x, depth: b.depth, z: 'stats' in b ? b.stats.radius * 2 + b.air : 72 });
      const pop = l.t < .1 ? .5 + l.t * 8 : l.t < .2 ? 1.3 - (l.t - .1) * 3 : 1;
      c.save(); c.globalAlpha = min(1, (1.5 - l.t) / .3);
      c.translate(round(p.x), round(p.y - 82 - l.row * 27 - 18 * out(l.t))); c.scale(pop, pop);
      c.font = face.replace('$', '25'); c.lineWidth = 7; c.strokeStyle = '#26142e'; c.fillStyle = l.color;
      c.strokeText(l.text, 0, 0); c.fillText(l.text, 0, 0); c.restore();
    }
    this.labels = this.labels.filter(l => l.t < 1.5);
    c.restore();
  }
  /** コンボ：効果を渡した仲間から、受け取った仲間へ緑の鎖を伸ばす。光の粒が渡る向きに流れる（DECISIONS 727） */
  private drawChains(c: Ctx, g: ScrollBattle, dt: number) {
    for (const s of this.chains) {
      s.t += dt;
      const to = g.heroes[s.to];
      if (!to.hp) s.gone = CHAIN.fade;
      else if (!to.charge) s.gone += dt;
      const b = this.surface({ x: to.x, depth: to.depth, z: 40 }), reach = ease(s.t / CHAIN.grow);
      c.save(); c.globalAlpha = min(1, max(0, (CHAIN.fade - s.gone) / .3)); c.lineCap = 'round';
      for (const i of s.by) {
        const h = g.heroes[i], a = this.surface({ x: h.x, depth: h.depth, z: 40 });
        const len = Math.hypot(b.x - a.x, b.y - a.y), sag = min(46, len * .16), n = max(3, round(len / 17));
        const at = (u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u + sag * 4 * u * (1 - u) });
        // 輪と、横から見た輪を交互に並べる
        const pass = (ink: string, w: number) => {
          c.strokeStyle = ink; c.lineWidth = w;
          for (let k = 0; k < n && (k + 1) / n <= reach + .001; k++) {
            const p = at((k + .5) / n), q = at((k + 1) / n), o = at(k / n);
            c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(q.y - o.y, q.x - o.x)); c.beginPath();
            if (k % 2) { c.moveTo(-8, 0); c.lineTo(8, 0); } else c.ellipse(0, 0, 12, 7, 0, 0, TAU);
            c.stroke(); c.restore();
          }
        };
        pass('#0b3a22', 9); pass('#35e07a', 5); pass('#d8ffe2', 1.5);
        c.save(); c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 3; k++) { const u = (s.t * 1.8 + k / 3) % 1; if (u <= reach) { const p = at(u); glow(c, p.x, p.y, 24, '#6dffa5'); } }
        c.restore();
      }
      if (reach >= 1) {
        c.globalCompositeOperation = 'lighter';
        glow(c, b.x, b.y, 66 + 8 * sin(this.clock * 12), '#35e07a99');
      }
      c.restore();
    }
    this.chains = this.chains.filter(s => s.gone < CHAIN.fade);
  }
  private trail(c: Ctx, a: Screen, b: Screen, ink: string, w: number) {
    c.strokeStyle = ink; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
}
