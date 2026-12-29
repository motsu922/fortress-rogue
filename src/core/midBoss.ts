import { FIXED_DT as DT } from '../data/balance';
import { MID_BOSS, MID_RULE as R, midMove, type MidFloor, type MidId, type MidMove } from '../data/midBosses';
import { VALLEY } from '../data/scroll';
import { roleOf } from '../data/valleyEnergy';
import type { ValleyMove } from '../data/valleyKit';
import { alive, clamp, distance, type Enemy, type Hero, type ScrollBattle } from './scrollBattle';

type Spot = { x: number; depth: number };
type Position = Spot & { z:number };
/** 技の届く所。to があれば帯、なければ円（hole より内側は安全） */
export interface MidArea extends Spot { r: number; to?: Spot; hole?: number }
export interface MidState { id: MidId; wait: number; turn: number; angry: boolean }
export interface MidCast {
  e: Enemy; move: MidMove; step: number; left: number; max: number; got: number; need: number;
  target: Hero; locked: boolean; hits: number; areas: MidArea[];
  /** 跳ぶ・斬り抜ける間の移動 */
  go?: { from: Spot; to: Spot; t: number; time: number; height: number };
}
export interface MidPool extends Spot { r: number; left: number; wait: number; power: number; e: Enemy; move: MidMove; floor: MidFloor }

const inside = (p: Spot, a: MidArea) => {
  if (!a.to) { const d = Math.hypot(p.x - a.x, p.depth - a.depth); return d < a.r && d >= (a.hole ?? 0); }
  const dx = a.to.x - a.x, dd = a.to.depth - a.depth, n = dx * dx + dd * dd || 1;
  const t = clamp(((p.x - a.x) * dx + (p.depth - a.depth) * dd) / n, 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.depth - a.depth - dd * t) < a.r;
};

const threatened=(c:MidCast,p:Position)=>p.z<70 && c.areas.some(a=>inside(p,a));

/** 床が残る所。帯は円を並べて表す */
const beads = (a: MidArea): (Spot & { r: number })[] => {
  if (!a.to) return [{ x: a.x, depth: a.depth, r: a.r }];
  const dx = a.to.x - a.x, dd = a.to.depth - a.depth, n = Math.max(1, Math.floor(Math.hypot(dx, dd) / (a.r * 2.4)));
  return Array.from({ length: n }, (_, i) => ({ x: a.x + dx * (i + 1) / n, depth: a.depth + dd * (i + 1) / n, r: a.r * 1.15 }));
};

/** 中ボスの技（DECISIONS 730）。構え→（狙いが決まる）→当たる、を技ごとの形で繰り返す。 */
export class MidBosses {
  now?: MidCast;
  readonly pools: MidPool[] = [];
  private readonly called: Enemy[] = [];
  readonly count = { cast: 0, broken: 0, hit: 0 };
  constructor(private readonly g: ScrollBattle) {}

  /** 戦っている中ボス */
  get foe() { return this.g.enemies.find(e => e.mid && e.awake && alive(e)); }

  impactIn(h: Hero) {
    const c=this.now;
    if (!c || !threatened(c,h)) return Infinity;
    const d=midMove(c.move);
    if (d.shape.kind==='call' || !d.power) return Infinity;
    if (d.shape.kind==='leap') return c.go ? c.go.time-c.go.t : c.left+d.shape.time;
    return c.go ? Infinity : c.left;
  }

  wake(e: Enemy) {
    e.mid!.wait = R.first;
    this.g.emit('mid', e, 0, midMove(MID_BOSS[e.mid!.id].moves[0]).color);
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
    const shape = midMove(c.move).shape;
    if (shape.kind === 'around' && shape.pull) this.pull(c.e, shape.radius * 1.9, shape.pull);
    if (!c.locked) {
      if (!alive(c.target)) c.target = this.pick(c.e, c.move, c.step) ?? c.target;
      c.areas = this.areas(c);
      c.e.face = Math.sign(c.target.x - c.e.x) || c.e.face;
      if (c.left <= midMove(c.move).lock) c.locked = true;
    }
    if (c.left > 0) return;
    if (shape.kind === 'leap' || shape.kind === 'dash') {
      const a = c.areas[0], to = a.to ?? a;
      c.go = { from: { x: c.e.x, depth: c.e.depth }, to: { x: to.x, depth: to.depth }, t: 0, time: shape.time, height: shape.kind === 'leap' ? shape.height : 0 };
      if (shape.kind === 'dash') this.land(c);
    } else { this.land(c); this.after(c); }
  }

  private next() {
    for (const e of this.g.enemies) {
      if (!e.mid || !e.awake || !alive(e) || e.frozen > 0 || e.fx.sleep > 0 || e.broken > 0) continue;
      if ((e.mid.wait -= DT) > 0 || e.tell > 0 || e.swing > 0) continue;
      const moves = MID_BOSS[e.mid.id].moves;
      let move: MidMove = moves[e.mid.turn % moves.length];
      const call = midMove(move).shape;
      if (call.kind === 'call' && this.called.filter(alive).length >= call.max) move = moves[++e.mid.turn % moves.length];
      const target = this.pick(e, move, 0);
      if (!target || distance(target, e) > 560) continue;
      if (!e.mid.angry && e.hp <= e.maxHp / 2) { e.mid.angry = true; this.g.emit('rage', e, 0, '#ff3b30'); }
      e.mid.turn++;
      this.count.cast++;
      this.begin(e, move, 0, target, 0);
      this.g.emit('omen', e, 0, midMove(move).color);
      return;
    }
  }

  private begin(e: Enemy, move: MidMove, step: number, target: Hero, got: number) {
    const d = midMove(move), max = step ? d.again : d.windup;
    const c: MidCast = { e, move, step, left: max, max, got, need: Math.max(1, e.maxHp * R.need), target, locked: false, hits: 0, areas: [] };
    c.areas = this.areas(c);
    this.now = c;
  }

  private pick(e: Enemy, move: MidMove, step: number): Hero | undefined {
    const near = this.g.heroes.filter(h => alive(h) && !h.fx.hidden).sort((a, b) => distance(a, e) - distance(b, e)), aim = midMove(move).aim;
    return near[aim === 'far' ? near.length - 1 : aim === 'turn' ? step % Math.max(1, near.length) : 0];
  }

  private areas(c: MidCast): MidArea[] {
    const { e, target: t } = c, s = midMove(c.move).shape;
    const spot = (x: number, depth: number) => ({ x: clamp(x, 36, this.g.edge + 72), depth: clamp(depth, VALLEY.front, VALLEY.back) });
    const line = (from: Spot, a: number, length: number, r: number) => ({ x: from.x, depth: from.depth, r, to: { x: from.x + Math.cos(a) * length, depth: from.depth + Math.sin(a) * length } });
    switch (s.kind) {
      case 'leap': return [{ ...spot(t.x, t.depth), r: s.radius }];
      case 'rain': {
        // 回ごとに向きを変え、同じ所に落ち続けないようにする。
        const at = this.g.heroes.filter(alive).map(h => spot(h.x, h.depth));
        for (let i = 0; i < s.count; i++) {
          const a = -.63 + c.step * 1.1 + i * Math.PI * 2 / s.count;
          at.push(spot(t.x + Math.cos(a) * s.far, t.depth + Math.sin(a) * s.far));
        }
        return at.map(p => ({ ...p, r: s.radius }));
      }
      case 'fan': {
        const a = Math.atan2(t.depth - e.depth, t.x - e.x);
        return s.turns[c.step % s.turns.length].map(k => line(e, a + k, s.length, s.radius));
      }
      case 'around': return [{ x: e.x, depth: e.depth, r: s.radius, ...(s.hole ? { hole: s.hole } : {}) }];
      case 'cross': return [0, 1].map(i => {
        const a = c.step % 2 * Math.PI / 4 + i * Math.PI / 2;
        return line({ x: t.x - Math.cos(a) * s.length, depth: t.depth - Math.sin(a) * s.length }, a, s.length * 2, s.radius);
      });
      case 'dash': {
        const dx = t.x - e.x, dd = t.depth - e.depth, n = Math.hypot(dx, dd) || 1, far = n + s.over;
        return [{ x: e.x, depth: e.depth, r: s.radius, to: spot(e.x + dx / n * far, e.depth + dd / n * far) }];
      }
      case 'call': return [];
    }
  }

  /** 渦：近くの仲間をじわじわ引き寄せる */
  private pull(e: Enemy, far: number, speed: number) {
    for (const h of this.g.heroes) {
      const n = distance(h, e);
      if (!alive(h) || h.evade > 0 || n > far || n < e.stats.radius + 24) continue;
      h.x += (e.x - h.x) / n * speed * DT; h.depth += (e.depth - h.depth) / n * speed * DT;
    }
  }

  private move(c: MidCast) {
    const m = c.go!, u = Math.min(1, (m.t += DT) / m.time);
    c.e.x = m.from.x + (m.to.x - m.from.x) * u;
    c.e.depth = m.from.depth + (m.to.depth - m.from.depth) * u;
    c.e.z = m.height * 4 * u * (1 - u);
    if (u < 1) return;
    c.e.z = 0;
    if (midMove(c.move).shape.kind === 'leap') this.land(c);
    if (this.now === c) this.after(c);
  }

  private land(c: MidCast) {
    const g = this.g, e = c.e, d = midMove(c.move);
    e.swing = .6; e.casting = d.anim === 'cast';
    g.events.push({ kind: 'midHit', x: e.x, depth: e.depth, z: 0, n: 0, color: d.color, mid: { move: c.move, areas: c.areas } });
    const danger = (p:Position) => threatened(c,p);
    const hit = g.heroes.filter(h => alive(h) && danger(h));
    const struck = hit.filter(h => h.evade <= 0).length;
    if (struck) { this.count.hit++; c.hits += struck; }
    for (const h of hit) h.lastHit = { sprite: e.sprite, how: 'mid', boss: false, move: c.move };
    if (d.shape.kind === 'call') { this.called.push(...g.callFoes(e)); return; }
    if (d.power>0) g.perfectEvade(danger);
    g.powers.damage(hit, e.stats.power * d.power, e);
    if (d.floor) for (const a of c.areas) for (const p of beads(a)) this.pools.push({ ...p, left: d.floor.stay, wait: d.floor.tick, power: e.stats.power * d.floor.power, e, move: c.move, floor: d.floor });
  }

  private after(c: MidCast) {
    const s = c.e.mid!, next = c.step + 1, target = this.pick(c.e, c.move, next);
    this.now = undefined;
    if (next < midMove(c.move).steps && target && !c.e.frozen) { this.begin(c.e, c.move, next, target, c.got); return; }
    s.wait = s.angry ? R.angry : R.gap;
    const shape = midMove(c.move).shape;
    if (shape.kind === 'dash' && shape.daze && !c.hits && alive(c.e)) {
      c.e.broken = c.e.frozen = shape.daze;
      this.g.emit('dazed', c.e, 0, '#ffe15c');
    }
    c.e.cooldown = Math.max(c.e.cooldown, .8);
  }

  /** 残る毒の床 */
  private pool() {
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i];
      if ((p.left -= DT) <= 0 || !alive(p.e)) { this.pools.splice(i, 1); continue; }
      if ((p.wait -= DT) > 0) continue;
      p.wait = p.floor.tick;
      const hit = this.g.heroes.filter(h => alive(h) && h.z < 40 && inside(h, p));
      for (const h of hit) h.lastHit = { sprite: p.e.sprite, how: 'mid', boss: false, move: p.move };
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
    const a = areas.find(o => inside(h, { ...o, r: o.r + pad, hole: o.hole ? o.hole - pad : 0 }));
    if (!a) return;
    let x = h.x - a.x, d = h.depth - a.depth;
    if (a.to) {
      const dx = a.to.x - a.x, dd = a.to.depth - a.depth, side = Math.sign(dx * d - dd * x) || 1;
      x = -dd * side; d = dx * side;
    }
    // 輪の技は、近いほうがふところなら中へ入る。
    if (a.hole && Math.hypot(x, d) - a.hole < a.r - Math.hypot(x, d)) { x = -x; d = -d; }
    // 道の端なら反対へ抜ける。
    if (!a.hole && ((d > 0 && h.depth > VALLEY.back - 12) || (d < 0 && h.depth < VALLEY.front + 12))) { if (a.to) x = -x; d = -d; }
    const n = Math.hypot(x, d);
    return n < 1 ? { x: 0, d: h.depth > 0 ? -1 : 1 } : { x: x / n, d: d / n };
  }
}
