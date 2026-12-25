import { FIXED_DT as DT, COLLISION_SUBSTEP } from '../data/balance';
import { FOES, GATES, PARTY, VALLEY, meadowRoute, type Foe } from '../data/scroll';
import { Rng } from './rng';
import { inSlash, planBasic, type DrawnAttack } from './drawnAttack';

export interface Point { x: number; z: number; depth?: number }
export interface Body extends Point {
  depth: number;
  hp: number; maxHp: number; face: number; walking: boolean; hit: number;
  swing: number; casting: boolean; cooldown: number; dead: number;
}
export interface Hero extends Body {
  pending?: DrawnAttack;
  index: number; vz: number; grounded: boolean; skill: number; damage: number;
  hurt: number; kills: number; evade: number; dash: number; skills: number; dashX: number; dashDepth: number;
}
export interface Enemy extends Body {
  id: Foe; boss: boolean; awake: boolean; knock: number; tell: number; aim: Point;
}
export interface Shot extends Point {
  limited?: boolean;
  vx: number; vz: number; vd: number; depth: number; owner: number; power: number; time: number;
  kind: 'arrow' | 'bolt' | 'wind' | 'stone' | 'bomb'; hit: Enemy[];
}
type Effect = 'slash' | 'fire' | 'magic' | 'spark' | 'gold' | 'meteor' | 'moon' | 'dirt' | 'holy'
  | 'cut' | 'number' | 'coin' | 'level' | 'blast' | 'evade' | 'boss' | 'perk';
export interface ScrollEvent extends Point {
  kind: Effect; n: number; color: string; from?: Point;
  damage?: { target: Hero | Enemy; critical: boolean };
}
interface Impact extends Point { delay: number; owner: number; power: number; radius: number; orb?: DrawnAttack }
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const body = (x: number, z: number, hp: number, face: number): Body => ({
  x, z, depth: 0, hp, maxHp: hp, face, walking: false, hit: 0, swing: 0, casting: false, cooldown: .2, dead: 0,
});
const middle = (e: Enemy) => e.z + FOES[e.id].radius;
const gap = (a: Point, b: Point) => (a.depth ?? 0) - (b.depth ?? 0);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, gap(a, b));
const near = (a: Point, b: Point) => distance(a, b) + Math.abs(a.z - b.z) * .75;
const raised = (b: Body, dz: number): Point => ({ x: b.x, z: b.z + dz, depth: b.depth });
const alive = (b: Body) => b.hp > 0;
function tick(b: Body) {
  b.walking = false;
  b.cooldown -= DT;
  b.hit = Math.max(0, b.hit - DT);
  b.swing = Math.max(0, b.swing - DT);
  if (!alive(b)) b.dead += DT;
}

/** リアルタイム試作。座標は右・上が正。描画の速度やフレーム落ちに依存しない。 */
export class ScrollBattle {
  readonly heroes: Hero[] = PARTY.map((p, index) => ({
    ...body(386 - 114 * index, 0, p.hp, 1), index, vz: 0, grounded: true, skill: index * 1.4,
    damage: 0, hurt: 0, kills: 0, evade: 0, dash: 0, skills: 0, dashX: 0, dashDepth: 0,
  }));
  readonly route = meadowRoute();
  readonly enemies: Enemy[] = this.route.foes.map(f => ({
    ...body(f.x, f.z, FOES[f.id].hp, -1), id: f.id, boss: GATES.some(g => g.id === f.id),
    awake: false, knock: 0, tell: 0, aim: { x: 0, z: 0 },
  }));
  readonly events: ScrollEvent[] = [];
  readonly shots: Shot[] = [];
  readonly impacts: Impact[] = [];
  readonly random = new Rng(700);
  sight?: DrawnAttack;
  selected = 0;
  manual = false;
  axis = 0;
  depthAxis = 0;
  attacking = false;
  private queuedAttack = 0;
  time = 0;
  travel = 386;
  kills = 0;
  coins = 0;
  level = 1;
  xp = 0;
  goal = 88;
  combo = 0;
  best = 0;
  chain = 0;
  gate = 0;
  boss?: Enemy;
  warning = 0;
  nextWarning = 0;
  zones: number[] = [];
  marks: Point[] = [];
  perk = -1;
  choosing = 0;
  state: 'play' | 'won' | 'lost' = 'play';
  get hero() { return this.heroes[this.selected]; }
  get edge() { return GATES[Math.min(this.gate, GATES.length - 1)].x; }

  constructor(readonly valley = false) {
    if (!valley) return;
    this.route.ledges.length = 0;
    for (const h of this.heroes) {
      h.depth = VALLEY.formation[h.index];
      if (h.index === 2) h.x += 78;
    }
    // 元の上段の敵を奥と手前に振り分け、前衛のすき間から射線を通す。
    const ranks = [36, -117, 166, -46, 97, -164, 12, 178, -83, 93, -159, 18, 121, -90];
    this.enemies.forEach((e, i) => {
      e.z = 0;
      if (!e.boss) e.depth = ranks[i % ranks.length];
    });
  }

  private emit(kind: Effect, at: Point, n = 0, color = '#fff', from?: Point) {
    this.events.push({ kind, x: at.x, z: at.z, depth: at.depth, n, color, from });
  }

  select(index: number) {
    if (this.state !== 'play' || (index >= 0 && !this.heroes[index]?.hp)) return;
    this.sight = undefined;
    this.manual = index >= 0;
    if (this.manual) this.selected = index;
    this.axis = 0;
    this.depthAxis = 0;
    this.attacking = false;
    this.queuedAttack = 0;
  }

  pressAttack() { this.queuedAttack = .12; }

  drawBasic(index: number, angle: number, power: number) {
    const h = this.heroes[index];
    this.sight = this.valley && !this.choosing && this.state === 'play' && h && alive(h) &&
      Number.isFinite(angle) && Number.isFinite(power) && power > 0
      ? planBasic(h,angle,power,this.travel,this.edge) : undefined;
  }

  releaseBasic() {
    const s = this.sight;
    this.sight = undefined;
    if (!s || this.state !== 'play' || this.choosing) return;
    const h = this.heroes[s.owner];
    // 通常攻撃と同じ待ち時間を使う。連続入力でも次の一撃だけを予約する。
    if (alive(h)) h.pending = s;
  }

  choose(i: number) {
    if (this.choosing <= 0 || ![0, 1, 2].includes(i)) return;
    this.perk = i;
    this.choosing = 0;
    for (const h of this.heroes) this.emit('holy', h, 102);
    this.emit('perk', this.hero, i);
  }

  jump(h = this.hero, down = false) {
    if (!alive(h) || !h.grounded || this.state !== 'play') return;
    if (down && h.z > 0) { h.z -= 2; h.vz = -180; }
    else { h.vz = 835; this.emit('dirt', h, 74); }
    h.grounded = false;
  }

  dodge() {
    const h = this.hero;
    if (!alive(h) || h.dash > 0 || this.state !== 'play') return;
    h.pending = undefined;
    h.dash = 2.1;
    h.evade = .4;
    h.face = Math.sign(this.axis) || h.face;
    const speed = Math.hypot(this.axis, this.depthAxis);
    h.dashX = speed ? this.axis / speed : h.face;
    h.dashDepth = speed ? this.depthAxis / speed : 0;
    this.emit('evade', h, h.face);
  }

  private land(h: Hero) {
    const old = h.z;
    h.vz -= 1870 * DT;
    h.z += h.vz * DT;
    let floor = 0;
    if (h.vz <= 0) for (const p of this.route.ledges) {
      if (h.x >= p.x && h.x <= p.end && old >= p.z && h.z <= p.z) floor = Math.max(floor, p.z);
    }
    h.grounded = h.z <= floor;
    if (h.grounded) { h.z = floor; h.vz = 0; }
  }

  private target(h: Hero, ranged: boolean) {
    let score = Infinity, target: Enemy | undefined;
    for (const e of this.enemies) {
      if (!alive(e) || !e.awake) continue;
      const d = near(h, e) + (e.x + 36 < h.x ? 100 : 0)
        + (!ranged && e.z > h.z + 85 ? 360 : 0) - (ranged && e.z > 0 ? 122 : 0);
      if (d < score) { score = d; target = e; }
    }
    return target;
  }

  private damageEvent(target: Hero | Enemy, n: number, critical: boolean) {
    this.events.push({ kind: 'number', n, color: '', ...raised(target, 0), damage: { target, critical } });
  }

  private strike(e: Enemy, h: Hero, raw: number, strong = false) {
    if (!alive(e)) return;
    const crit = this.random.next() < .13;
    const amount = Math.round(raw * (1 + (this.level - 1) * .085) * (crit ? 1.6 : 1));
    h.damage += Math.min(e.hp, amount);
    e.hp = Math.max(0, e.hp - amount);
    e.hit = .105;
    if (!e.boss) e.knock = h.face * (strong ? 240 : 72);
    this.chain = 2;
    this.best = Math.max(this.best, ++this.combo);
    this.damageEvent(e, amount, crit);
    if (alive(e)) return;
    e.tell = 0;
    this.kills++; h.kills++;
    this.xp += FOES[e.id].exp;
    const gold = e.boss ? 75 : this.random.int(2, 6);
    this.coins += gold;
    this.emit('coin', e, gold);
    if (this.xp >= this.goal) {
      this.xp -= this.goal;
      this.goal += 38;
      this.level++;
      for (const hero of this.heroes) if (alive(hero)) {
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * .13));
        this.emit('holy', hero, 125);
      }
      this.emit('level', h, this.level);
    }
    if (e.boss) {
      this.boss = undefined;
      for (const member of this.heroes) member.pending = undefined;
      this.impacts.length = 0;
      this.warning = 0;
      this.gate++;
      this.shots.length = 0;
      if (this.gate === GATES.length) { this.state = 'won'; return; }
      for (const hero of this.heroes) {
        hero.dead = 0;
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * .45));
        hero.skill = 0;
      }
      this.choosing = 6;
    }
  }

  private hurt(h: Hero, value: number) {
    if (!alive(h) || h.evade > 0 || h.hit > 0 || this.state !== 'play') return;
    const amount = Math.min(h.hp, Math.round(value * (this.perk === 2 ? .6 : 1)));
    h.hurt += amount;
    h.hp -= amount;
    if (!h.hp) h.pending = undefined;
    h.hit = .23;
    this.damageEvent(h, amount, false);
    if (!alive(h) && this.hero === h) {
      const next = this.heroes.find(alive);
      if (!next) this.state = 'lost';
      else {
        const controlled = this.manual;
        this.select(next.index);
        this.manual = controlled;
      }
    }
  }

  private fire(from: Point, to: Point, owner: number, kind: Shot['kind'], power: number, speed: number, duration?: number) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const dd = gap(to, from);
    const f = speed / (Math.hypot(dx, dz, dd) || 1);
    this.shots.push({ ...from, depth: from.depth ?? 0, vx: dx * f, vz: dz * f, vd: dd * f, owner, kind, time: duration ?? 1.28, limited: duration !== undefined, power, hit: [] });
  }

  private area(at: Point, radius: number, h: Hero, power: number, strong: boolean) {
    for (const e of this.enemies) {
      if (alive(e) && e.awake && Math.hypot(e.x - at.x, middle(e) - at.z, gap(at, e)) < radius + FOES[e.id].radius) this.strike(e, h, power, strong);
    }
  }

  // 指を離すまで着弾点を修正。タップなら最寄りを狙う。
  aim(h: Hero, at?: Point): Point {
    const e = this.target(h, true);
    const spot = at ?? (e ? raised(e, FOES[e.id].radius) : { x: h.x + h.face * 300, z: h.z + 36, depth: h.depth });
    const reach = h.index === 0 ? 340 : 635;
    if (this.valley) {
      const frac = Math.min(1, reach / (distance(spot, h) || 1));
      return {
        x: clamp(h.x + (spot.x - h.x) * frac, 36, this.edge + 85),
        depth: clamp(h.depth + gap(spot, h) * frac, VALLEY.front, VALLEY.back),
        z: 34,
      };
    }
    return { x: clamp(spot.x, Math.max(40, h.x - reach), Math.min(this.edge + 85, h.x + reach)), z: clamp(spot.z, 0, 342) };
  }

  skill(h = this.hero, at?: Point) {
    if (h.skill > 0 || !alive(h) || this.state !== 'play') return;
    h.pending = undefined;
    const to = this.aim(h, at), from = raised(h, 40);
    h.face = Math.sign(to.x - h.x) || h.face;
    h.skill = PARTY[h.index].cd * (this.perk === 1 ? .6 : 1);
    h.skills++;
    h.swing = .44; h.casting = true; h.cooldown = .34;
    if (h.index === 0) {
      const x = clamp(to.x + 55 * h.face, Math.max(40, this.travel - 440), this.edge + 85);
      this.emit('cut', { ...to, x }, 0, '#ff4d8d', from);
      h.evade = .34;
      for (const e of this.enemies) {
        if (!alive(e) || !e.awake) continue;
        const dx = x - from.x, dz = to.z - from.z, dd = gap(to, from);
        const t = clamp(((e.x - from.x) * dx + (middle(e) - from.z) * dz + gap(e, from) * dd) / (dx * dx + dz * dz + dd * dd || 1), 0, 1);
        if (Math.hypot(e.x - from.x - t * dx, middle(e) - from.z - t * dz, gap(e, from) - t * dd) < 98 + FOES[e.id].radius) this.strike(e, h, 220, true);
      }
      // 大型の敵は通り抜けたあと元の側に戻り、絵が重なるのを避ける。
      if (!this.boss || Math.abs(x - this.boss.x) > 132) {
        h.x = x; h.z = this.valley ? 0 : Math.max(0, to.z - 32); h.vz = 0; h.depth = to.depth ?? 0;
      }
      this.emit('moon', h, 168);
    } else if (h.index === 1) {
      const angle = Math.atan2(this.valley ? gap(to, from) : to.z - from.z, to.x - from.x);
      for (const d of [-.24, -.12, 0, .12, .24]) {
        const ray = this.valley
          ? { x: from.x + Math.cos(angle + d), depth: h.depth + Math.sin(angle + d), z: from.z + (to.z - from.z) / Math.max(60, distance(from, to)) }
          : { x: from.x + Math.cos(angle + d), z: from.z + Math.sin(angle + d) };
        this.fire(from, ray, h.index, 'wind', 78, 810);
      }
      this.emit('spark', from, 94);
    } else {
      this.impacts.push({ ...to, delay: .42, radius: 185, power: 275, owner: h.index });
    }
  }

  private attack(h: Hero, target?: Enemy, draw?: DrawnAttack) {
    const cfg = PARTY[h.index];
    h.cooldown = draw?.recovery ?? cfg.interval;
    h.swing = Math.min(h.cooldown,.29); h.casting = false;
    const power = (draw?.damage ?? cfg.power) * (this.perk === 0 ? 1.4 : 1);
    const from = raised(h, 37);
    if (draw) {
      const {to, strength, duration} = draw;
      h.face = Math.sign(to.x - h.x) || h.face;
      if (draw.kind === 'slash') {
        this.emit('cut', { ...to, z:37 }, 0, cfg.color, from);
        for (const e of this.enemies) {
          if (e.awake && alive(e) && inSlash(draw, e)) this.strike(e,h,power);
        }
        h.x = to.x; h.depth = to.depth; h.z = h.vz = 0; h.grounded = true;
      } else if (draw.kind === 'arrow') {
        this.fire(from,to,h.index,'arrow',power,distance(from,to)/duration,duration);
        this.emit('spark',from,48+strength*30);
      } else {
        this.impacts.push({ ...to, owner:h.index, delay:duration, power, radius:draw.radius, orb:draw });
      }
      return;
    }
    if (!h.index) {
      this.emit('slash', { ...from, x: h.x + h.face * 74 }, 160);
      for (const e of this.enemies) {
        const d = (e.x - h.x) * h.face;
        if (e.awake && d >= -35 && distance(h, e) <= cfg.reach + FOES[e.id].radius && Math.abs(middle(e) - from.z) < 65 + FOES[e.id].radius) this.strike(e, h, power);
      }
    } else {
      const to = target ? raised(target, FOES[target.id].radius) : { x: h.x + h.face * 360, z: from.z, depth: h.depth };
      this.fire(from, to, h.index, h.index === 1 ? 'arrow' : 'bolt', power, h.index === 1 ? 790 : 590);
    }
  }

  private updateHero(h: Hero, lead: number) {
    tick(h);
    if (!alive(h)) return;
    h.skill = Math.max(0, h.skill - DT);
    h.evade = Math.max(0, h.evade - DT);
    h.dash = Math.max(0, h.dash - DT);
    if (h.pending) {
      // 発射まで足元を動かさない。オートの行動で引いた一撃を上書きしない。
      this.land(h);
      if (h.cooldown <= 0) {
        const draw = h.pending;
        h.pending = undefined;
        draw.from.z = h.z + 37;
        if (draw.kind === 'arrow') draw.to.z = draw.from.z;
        this.attack(h,undefined,draw);
      }
      return;
    }
    const controlled = this.manual && h === this.hero;
    const target = this.target(h, h.index !== 0);
    const cfg = PARTY[h.index];
    const range = target ? distance(target, h) - FOES[target.id].radius : Infinity;
    const inRange = target && range < cfg.reach && (h.index || Math.abs(middle(target) - h.z - 37) < 60 + FOES[target.id].radius);
    let move = 0;
    if (controlled) {
      move = this.axis;
      if ((this.attacking || this.queuedAttack > 0) && h.cooldown <= 0) {
        this.queuedAttack = 0;
        if (target && !move) h.face = Math.sign(target.x - h.x) || 1;
        this.attack(h, target && (!move || (target.x - h.x) * move > 0) ? target : undefined);
      }
    } else {
      const offset = this.heroes.filter(ally => alive(ally) && ally.index < h.index).length * 110;
      const goal = Math.min(this.edge, lead + (offset ? 0 : 40) - offset, this.manual ? this.hero.x + 350 : Infinity);
      if (target) h.face = Math.sign(target.x - h.x) || 1;
      if (this.warning > .23 && this.warning < .43 && h.index !== 0 && this.gate === 0) this.jump(h);
      if (h.index === 0 && target && target.z - h.z > 78 && range < 135 && target.z <= h.z + 180) this.jump(h);
      if (target && range < (h.index === 0 ? 254 : 454) && h.skill <= 0 && h.swing <= 0 &&
          (target.boss || this.enemies.filter(e => e.awake && alive(e) && Math.abs(e.x - target.x) < 250).length >= 3)) {
        this.skill(h);
      } else if (inRange && h.cooldown <= 0) this.attack(h, target);
      if (this.boss && offset && h.x > goal + 60) move = -1;
      else if (inRange && (h.index === 0 || h.x >= goal - 18)) move = 0;
      else if (h.x < goal - 3) move = 1;
      else if (target && !inRange && h.x < target.x && h.x < lead && (!this.manual || h.x < this.hero.x + 345)) move = 1;
    }
    const dashing = h.dash > 1.88;
    if (move && h.swing === 0 && !dashing) h.face = Math.sign(move);
    const speed = controlled ? 290 : (h.x < lead - 260 ? 282 : 194);
    if (this.valley) {
      const lane = target && (h.index === 0 || (h.x > target.x - 120 && !inRange)) ? target.depth : VALLEY.formation[h.index];
      const forward = controlled ? this.depthAxis : clamp((lane - h.depth) / 28, -1, 1);
      const pace = speed / Math.max(1, Math.hypot(move, forward));
      h.x += (dashing ? 810 * h.dashX : move * pace) * DT;
      h.depth = clamp(h.depth + (dashing ? 810 * h.dashDepth : forward * pace) * DT, VALLEY.front, VALLEY.back);
      h.walking = !!move || Math.abs(forward) > .12;
    } else {
      h.walking = !!move;
      h.x += (dashing ? 810 * h.face : move * speed) * DT;
    }
    h.x = clamp(h.x, Math.max(36, this.travel - 520), this.edge + 85);
    this.land(h);
  }

  private bossSkill(e: Enemy) {
    if (!this.warning) {
      this.nextWarning -= DT;
      if (this.nextWarning > 0) return;
      this.warning = 1.55;
      this.marks = (this.gate === 0 ? [e] : this.heroes.filter(alive)).map(b => ({ x: b.x, depth: b.depth, z: 0 }));
      this.zones = this.marks.map(p => p.x);
      e.tell = 0;
    }
    this.warning -= DT;
    if (this.warning > 0) return;
    this.warning = 0;
    e.swing = .55; e.casting = true; e.cooldown = 1.25;
    this.nextWarning = 3.2;
    if (!this.gate) {
      const radius = this.valley ? VALLEY.sweep : 495;
      for (const h of this.heroes) if (distance(e, h) <= radius && h.z < 92) this.hurt(h, 225);
      this.emit('blast', e, radius);
    } else {
      for (const mark of this.marks) this.emit('meteor', mark, 205);
      for (const h of this.heroes) if (this.marks.some(mark => distance(mark, h) < (this.valley ? VALLEY.flame : 78))) this.hurt(h, 265);
    }
  }

  private updateEnemy(e: Enemy, lead: number) {
    tick(e);
    if (!alive(e) || e.x > this.edge + 99 || e.x < this.travel - 665) { e.awake = false; return; }
    if (!e.awake) {
      if (e.x - lead > (e.boss ? 630 : 715)) return;
      e.awake = true;
      if (e.boss) {
        this.boss = e; this.nextWarning = 2.25;
        this.emit('boss', e, this.gate);
      }
    }
    const cfg = FOES[e.id];
    const target = this.heroes.filter(alive).sort((a, b) => near(a, e) - near(b, e))[0];
    if (!target) return;
    if (e.boss) {
      this.bossSkill(e);
      if (this.warning > 0) return;
    }
    const dist = distance(target, e);
    const ranged = cfg.reach >= 300;
    if (e.tell > 0) {
      e.tell -= DT;
      if (e.tell > 0) return;
      e.swing = e.boss ? .5 : .26;
      e.casting = false;
      if (ranged) {
        this.fire(raised(e, cfg.radius), e.aim, -1, e.id === 'goblin_bomber' ? 'bomb' : 'stone', cfg.power, 316);
      } else if (dist <= cfg.reach + 22 && Math.abs(target.z - e.z) < (e.boss ? 120 : 72)) {
        this.hurt(target, cfg.power);
      }
      e.cooldown = e.boss ? 1.05 : this.random.range(1, 1.9);
    }
    e.face = Math.sign(target.x - e.x) || -1;
    if (e.z === 0) {
      e.x += e.knock * DT;
      e.knock *= .92;
    }
    if (e.swing > 0 || e.hit > 0) return;
    if (dist <= cfg.reach && (ranged || Math.abs(target.z - e.z) < (e.boss ? 120 : 72))) {
      if (e.cooldown <= 0) {
        e.tell = e.boss ? .45 : .28;
        e.aim = raised(target, 34);
      }
    } else if (e.z === 0 && dist > cfg.reach - 10) {
      if (this.valley) {
        let dx = (target.x - e.x) / dist, dd = (target.depth - e.depth) / dist;
        if (!e.boss) for (const o of this.enemies) {
          if (o === e || !o.awake || !o.hp || Math.abs(o.x - e.x) > 72) continue;
          const r = distance(o, e);
          if (r > 0 && r < 72) {
            dx += (e.x - o.x) / r * (72 - r) / 38;
            dd += (e.depth - o.depth) / r * (72 - r) / 38;
          }
        }
        const pace = cfg.speed * DT / Math.max(1, Math.hypot(dx, dd));
        e.x += dx * pace;
        e.depth = clamp(e.depth + dd * pace, VALLEY.front, VALLEY.back);
        e.walking = true;
      } else {
        const blocked = !e.boss && this.enemies.some(o => o !== e && o.awake && alive(o) && !o.z && (o.x - e.x) * e.face > 0 && (o.x - e.x) * e.face < 52);
        if (!blocked) { e.x += cfg.speed * e.face * DT; e.walking = true; }
      }
    }
  }

  private fly(s: Shot) {
    const dt = s.limited ? Math.min(DT,s.time) : DT;
    s.time -= dt;
    const steps = Math.ceil(Math.hypot(s.vx, s.vz, s.vd) * dt / COLLISION_SUBSTEP);
    for (let n = 0; n < steps; n++) {
      s.x += s.vx * dt / steps;
      s.z += s.vz * dt / steps;
      s.depth += s.vd * dt / steps;
      if (s.z < -12 || (!s.limited && s.time <= 0)) return false;
      if (s.owner < 0) {
        for (const h of this.heroes) if (alive(h) && distance(s, h) < 21 && Math.abs(s.z - h.z - 34) < 34) {
          this.hurt(h, s.power);
          this.emit(s.kind === 'bomb' ? 'fire' : 'spark', s, 76);
          return false;
        }
      } else for (const e of this.enemies) {
        if (!e.awake || !alive(e) || s.hit.includes(e)) continue;
        const r = FOES[e.id].radius;
        if (distance(e, s) > r + 4 || Math.abs(middle(e) - s.z) > r + 4) continue;
        const h = this.heroes[s.owner];
        if (s.kind === 'bolt') {
          this.emit('magic', s, 124);
          this.area(s, 76, h, s.power, false);
        } else {
          this.strike(e, h, s.power, s.kind === 'wind');
          if (s.kind === 'wind') { s.hit.push(e); continue; }
          this.emit('spark', s, 80);
        }
        return false;
      }
    }
    return s.time > 0;
  }

  step() {
    if (this.state !== 'play' || this.sight) return;
    this.time += DT;
    if (this.choosing > 0) {
      if (this.choosing <= DT) this.choose(0);
      else this.choosing -= DT;
      return;
    }
    if ((this.chain -= DT) <= 0) this.combo = 0;
    this.queuedAttack = Math.max(0, this.queuedAttack - DT);
    const lead = Math.max(...this.heroes.filter(alive).map(h => h.x));
    this.travel = Math.max(this.travel, lead);
    for (const e of this.enemies) this.updateEnemy(e, lead);
    if (this.state !== 'play') return;
    for (const h of this.heroes) {
      this.updateHero(h, lead);
      if (this.choosing || this.state !== 'play') return;
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      if (!this.fly(this.shots[i])) this.shots.splice(i, 1);
      if (this.choosing > 0 || this.state !== 'play') return;
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const s = this.impacts[i];
      s.delay -= DT;
      if (s.delay > 0) continue;
      this.impacts.splice(i, 1);
      if (s.orb) this.emit('magic',s,s.radius*2);
      else this.emit('meteor', { x: s.x, depth: s.depth, z: Math.max(0, s.z - 60) }, 304);
      this.area(s, s.radius, this.heroes[s.owner], s.power, !s.orb);
      if (this.choosing || this.state !== 'play') return;
    }
  }
}
