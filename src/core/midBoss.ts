import { FIXED_DT as DT } from '../data/balance';
import { MID_BOSS, MID_MOVE, MID_RULE as R, type MidId, type MidMove } from '../data/midBosses';
import { VALLEY } from '../data/scroll';
import { roleOf } from '../data/valleyEnergy';
import type { ValleyMove } from '../data/valleyKit';
import { alive, clamp, distance, type Enemy, type Hero, type ScrollBattle } from './scrollBattle';

type Spot = { x: number; depth: number };
/** 技の届く所。to があれば帯、なければ円 */
export interface MidArea extends Spot { r: number; to?: Spot }
export interface MidState { id: MidId; wait: number; turn: number; angry: boolean }
export interface MidCast {
  e: Enemy; move: MidMove; step: number; left: number; max: number; got: number; need: number;
  target: Hero; locked: boolean; areas: MidArea[];
  /** 跳ぶ・斬り抜ける間の移動 */
  go?: { from: Spot; to: Spot; t: number; time: number; height: number };
}
export interface MidPool extends Spot { r: number; left: number; wait: number; power: number; e: Enemy }

const inside = (p: Spot, a: MidArea) => {
  if (!a.to) return Math.hypot(p.x - a.x, p.depth - a.depth) < a.r;
  const dx = a.to.x - a.x, dd = a.to.depth - a.depth, n = dx * dx + dd * dd || 1;
  const t = clamp(((p.x - a.x) * dx + (p.depth - a.depth) * dd) / n, 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.depth - a.depth - dd * t) < a.r;
};

/** 中ボスの技（DECISIONS 730）。構え→（狙いが決まる）→当たる、を技ごとの形で繰り返す。 */
export class MidBosses {
  now?: MidCast;
  readonly pools: MidPool[] = [];
  readonly count = { cast: 0, broken: 0, hit: 0 };
  constructor(private readonly g: ScrollBattle) {}

  /** 戦っている中ボス */
  get foe() { return this.g.enemies.find(e => e.mid && e.awake && alive(e)); }

  wake(e: Enemy) {
    e.mid!.wait = R.first;
    this.g.emit('mid', e, 0, MID_MOVE[MID_BOSS[e.mid!.id].moves[0]].color);
  }

  tick() {
    for (const e of this.g.enemies) if (e.broken > 0) e.broken = Math.max(0, e.broken - DT);
    this.pool();
    if (this.g.state !== 'play') return;
    const c = this.now;
    if (!c) { this.next(); return; }
    if (!alive(c.e)) { this.now = undefined; return; }
    if (c.go) { this.move(c); return; }
    if (c.e.frozen > 0 || c.e.fx.sleep > 0) { this.crack(); return; }
    c.left -= DT;
    if (!c.locked) {
      if (!alive(c.target)) c.target = this.pick(c.e, c.move, c.step) ?? c.target;
      c.areas = this.areas(c);
      c.e.face = Math.sign(c.target.x - c.e.x) || c.e.face;
      if (c.left <= MID_MOVE[c.move].lock) c.locked = true;
    }
    if (c.left > 0) return;
    if (c.move === 'leap' || c.move === 'dashes') {
      const a = c.areas[0], leap = c.move === 'leap', to = leap ? a : a.to!;
      c.go = { from: { x: c.e.x, depth: c.e.depth }, to: { x: to.x, depth: to.depth }, t: 0,
        time: leap ? R.leap.time : R.dashes.time, height: leap ? R.leap.height : 0 };
      if (!leap) this.land(c);
    } else { this.land(c); this.after(c); }
  }

  private next() {
    for (const e of this.g.enemies) {
      if (!e.mid || !e.awake || !alive(e) || e.frozen > 0 || e.fx.sleep > 0 || e.broken > 0) continue;
      if ((e.mid.wait -= DT) > 0 || e.tell > 0 || e.swing > 0) continue;
      const moves = MID_BOSS[e.mid.id].moves, move = moves[e.mid.turn % moves.length];
      const target = this.pick(e, move, 0);
      if (!target || distance(target, e) > 560) continue;
      if (!e.mid.angry && e.hp <= e.maxHp / 2) { e.mid.angry = true; this.g.emit('rage', e, 0, '#ff3b30'); }
      e.mid.turn++;
      this.count.cast++;
      this.begin(e, move, 0, target, 0);
      this.g.emit('omen', e, 0, MID_MOVE[move].color);
      return;
    }
  }

  private begin(e: Enemy, move: MidMove, step: number, target: Hero, got: number) {
    const d = MID_MOVE[move], max = step ? d.again : d.windup;
    const c: MidCast = { e, move, step, left: max, max, got, need: Math.max(1, e.maxHp * R.need), target, locked: false, areas: [] };
    c.areas = this.areas(c);
    this.now = c;
  }

  /** 大跳びは一番遠い仲間、三連斬りは順番に、ほかは一番近い仲間を狙う */
  private pick(e: Enemy, move: MidMove, step: number): Hero | undefined {
    const near = this.g.heroes.filter(h => alive(h) && !h.fx.hidden).sort((a, b) => distance(a, e) - distance(b, e));
    return move === 'leap' ? near[near.length - 1] : near[move === 'dashes' ? step % Math.max(1, near.length) : 0];
  }

  private areas(c: MidCast): MidArea[] {
    const { e, target: t } = c, spot = (x: number, depth: number) => ({ x: clamp(x, 36, this.g.edge + 72), depth: clamp(depth, VALLEY.front, VALLEY.back) });
    switch (c.move) {
      case 'leap': return [{ ...spot(t.x, t.depth), r: R.leap.radius }];
      case 'spores': {
        const at = this.g.heroes.filter(alive).map(h => spot(h.x, h.depth));
        return [...at, spot(t.x + 130, t.depth - 95), spot(t.x - 130, t.depth + 95)].map(p => ({ ...p, r: R.spores.radius }));
      }
      case 'blades': {
        const a = Math.atan2(t.depth - e.depth, t.x - e.x), turns = c.step % 2 ? [-1.5, -.5, .5, 1.5] : [-1, 0, 1];
        return turns.map(k => ({ x: e.x, depth: e.depth, r: R.blades.radius,
          to: { x: e.x + Math.cos(a + k * R.blades.spread) * R.blades.length, depth: e.depth + Math.sin(a + k * R.blades.spread) * R.blades.length } }));
      }
      case 'dashes': {
        const dx = t.x - e.x, dd = t.depth - e.depth, n = Math.hypot(dx, dd) || 1, far = n + R.dashes.over;
        return [{ x: e.x, depth: e.depth, r: R.dashes.radius, to: spot(e.x + dx / n * far, e.depth + dd / n * far) }];
      }
    }
  }

  private move(c: MidCast) {
    const m = c.go!, u = Math.min(1, (m.t += DT) / m.time);
    c.e.x = m.from.x + (m.to.x - m.from.x) * u;
    c.e.depth = m.from.depth + (m.to.depth - m.from.depth) * u;
    c.e.z = m.height * 4 * u * (1 - u);
    if (u < 1) return;
    c.e.z = 0;
    if (c.move === 'leap') this.land(c);
    if (this.now === c) this.after(c);
  }

  private land(c: MidCast) {
    const g = this.g, e = c.e, d = MID_MOVE[c.move];
    e.swing = .6; e.casting = d.anim === 'cast';
    g.events.push({ kind: 'midHit', x: e.x, depth: e.depth, z: 0, n: 0, color: d.color, mid: { move: c.move, areas: c.areas } });
    const hit = g.heroes.filter(h => alive(h) && h.z < 70 && c.areas.some(a => inside(h, a)));
    if (hit.some(h => h.evade <= 0)) this.count.hit++;
    for (const h of hit) h.lastHit = { sprite: e.sprite, how: 'mid', boss: false, move: c.move };
    g.powers.damage(hit, e.stats.power * d.power, e);
    if (c.move === 'spores') for (const a of c.areas) this.pools.push({ x: a.x, depth: a.depth, r: a.r, left: R.spores.stay, wait: R.spores.tick, power: e.stats.power * R.spores.power, e });
  }

  private after(c: MidCast) {
    const s = c.e.mid!, next = c.step + 1, target = this.pick(c.e, c.move, next);
    this.now = undefined;
    if (next < MID_MOVE[c.move].steps && target && !c.e.frozen) { this.begin(c.e, c.move, next, target, c.got); return; }
    s.wait = s.angry ? R.angry : R.gap;
    c.e.cooldown = Math.max(c.e.cooldown, .8);
  }

  /** 残る毒の床 */
  private pool() {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      if ((p.left -= DT) <= 0 || !alive(p.e)) { this.pools.splice(i, 1); continue; }
      if ((p.wait -= DT) > 0) continue;
      p.wait = R.spores.tick;
      const hit = this.g.heroes.filter(h => alive(h) && h.z < 40 && inside(h, p));
      for (const h of hit) h.lastHit = { sprite: p.e.sprite, how: 'mid', boss: false, move: 'spores' };
      this.g.powers.damage(hit, p.power, p.e);
      if (this.g.state !== 'play') return;
    }
  }

  /** 構えている中ボスに技が当たった。ためると崩れる */
  hit(e: Enemy, h: Hero, move: ValleyMove, damage: number) {
    const c = this.now;
    if (c?.e !== e || c.go) return;
    const bind = roleOf(h.def.id, move) === 'bind' || !!move.w.warhead.snare || !!move.w.warhead.freeze;
    c.got += damage + (bind ? c.need * R.bind : 0);
    if (c.got >= c.need) this.crack();
  }

  /** スタンで構えだけを止める。跳んでいる・斬り抜けている途中なら、終わってから動けなくなる */
  stop(e: Enemy) {
    if (this.now?.e !== e || this.now.go) return;
    this.now = undefined;
    e.mid!.wait = R.gap;
  }

  private crack() {
    const e = this.now!.e;
    this.now = undefined;
    this.count.broken++;
    e.broken = e.frozen = R.stun;
    e.mid!.wait = R.gap;
    this.g.gainEnergy(R.reward);
    this.g.emit('break', e, R.reward, '#ffe15c');
  }

  /** オートの仲間が逃げる向き（予告の外へ、帯なら真横へ） */
  escape(h: Hero): { x: number; d: number } | undefined {
    const pad = 22, areas: MidArea[] = [...(this.now?.areas ?? []), ...this.pools];
    const a = areas.find(o => inside(h, { ...o, r: o.r + pad }));
    if (!a) return;
    let x = h.x - a.x, d = h.depth - a.depth;
    if (a.to) {
      const dx = a.to.x - a.x, dd = a.to.depth - a.depth, side = Math.sign(dx * d - dd * x) || 1;
      x = -dd * side; d = dx * side;
    }
    // 道の端なら反対へ抜ける。
    if ((d > 0 && h.depth > VALLEY.back - 12) || (d < 0 && h.depth < VALLEY.front + 12)) { if (a.to) x = -x; d = -d; }
    const n = Math.hypot(x, d);
    return n < 1 ? { x: 0, d: h.depth > 0 ? -1 : 1 } : { x: x / n, d: d / n };
  }
}
