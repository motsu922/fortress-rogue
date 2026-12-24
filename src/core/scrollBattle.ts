import { FIXED_DT as DT, COLLISION_SUBSTEP } from '../data/balance';
import { FOES, GATES, PARTY, meadowRoute, type Foe } from '../data/scroll';
import { Rng } from './rng';

export interface Point { x: number; z: number }
export interface Body extends Point {
  hp: number; maxHp: number; face: number; walking: boolean; hit: number;
  swing: number; casting: boolean; cooldown: number; dead: number;
}
export interface Hero extends Body {
  index: number; vz: number; grounded: boolean; skill: number; damage: number;
  hurt: number; kills: number; evade: number; dash: number; skills: number;
}
export interface Enemy extends Body {
  id: Foe; boss: boolean; awake: boolean; knock: number; tell: number; aim: Point;
}
export interface Shot extends Point {
  vx: number; vz: number; owner: number; power: number; time: number;
  kind: 'arrow' | 'bolt' | 'wind' | 'stone' | 'bomb'; hit: Enemy[];
}
type Effect = 'slash' | 'fire' | 'magic' | 'spark' | 'gold' | 'meteor' | 'moon' | 'dirt' | 'holy'
  | 'cut' | 'number' | 'coin' | 'level' | 'blast' | 'evade' | 'boss' | 'perk';
export interface ScrollEvent extends Point {
  kind: Effect; n: number; color: string; from?: Point;
}
interface Impact extends Point { delay: number; owner: number; power: number; radius: number }
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const body = (x: number, z: number, hp: number, face: number): Body => ({
  x, z, hp, maxHp: hp, face, walking: false, hit: 0, swing: 0, casting: false, cooldown: .2, dead: 0,
});
const middle = (e: Enemy) => e.z + FOES[e.id].radius;
const near = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) * .75;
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
    damage: 0, hurt: 0, kills: 0, evade: 0, dash: 0, skills: 0,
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
  selected = 0;
  manual = false;
  axis = 0;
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
  perk = -1;
  choosing = 0;
  state: 'play' | 'won' | 'lost' = 'play';
  get hero() { return this.heroes[this.selected]; }
  get edge() { return GATES[Math.min(this.gate, GATES.length - 1)].x; }

  private emit(kind: Effect, at: Point, n = 0, color = '#fff', from?: Point) {
    this.events.push({ kind, x: at.x, z: at.z, n, color, from });
  }

  select(index: number) {
    if (this.state !== 'play' || (index >= 0 && !this.heroes[index]?.hp)) return;
    this.manual = index >= 0;
    if (this.manual) this.selected = index;
    this.axis = 0;
    this.attacking = false;
    this.queuedAttack = 0;
  }

  pressAttack() { this.queuedAttack = .12; }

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
    h.dash = 2.1;
    h.evade = .4;
    h.face = Math.sign(this.axis) || h.face;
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
    this.emit('number', { x: e.x, z: middle(e) + FOES[e.id].radius }, amount, crit ? '#ffe154' : strong ? '#a9fafa' : '#fffbee');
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
    h.hit = .23;
    this.emit('number', { x: h.x, z: h.z + 80 }, amount, '#ff827e');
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

  private fire(from: Point, to: Point, owner: number, kind: Shot['kind'], power: number, speed: number) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const f = speed / (Math.hypot(dx, dz) || 1);
    this.shots.push({ ...from, vx: dx * f, vz: dz * f, owner, kind, time: 1.28, power, hit: [] });
  }

  private area(x: number, z: number, radius: number, h: Hero, power: number, strong: boolean) {
    for (const e of this.enemies) {
      if (alive(e) && e.awake && Math.hypot(e.x - x, middle(e) - z) < radius + FOES[e.id].radius) this.strike(e, h, power, strong);
    }
  }

  // 指を離すまで着弾点を修正。タップなら最寄りを狙う。
  aim(h: Hero, at?: Point): Point {
    const e = this.target(h, true);
    const spot = at ?? (e ? { x: e.x, z: middle(e) } : { x: h.x + h.face * 300, z: h.z + 36 });
    const reach = h.index === 0 ? 340 : 635;
    return { x: clamp(spot.x, Math.max(40, h.x - reach), Math.min(this.edge + 85, h.x + reach)), z: clamp(spot.z, 0, 342) };
  }

  skill(h = this.hero, at?: Point) {
    if (h.skill > 0 || !alive(h) || this.state !== 'play') return;
    const to = this.aim(h, at), from = { x: h.x, z: h.z + 40 };
    h.face = Math.sign(to.x - h.x) || h.face;
    h.skill = PARTY[h.index].cd * (this.perk === 1 ? .6 : 1);
    h.skills++;
    h.swing = .44; h.casting = true; h.cooldown = .34;
    if (h.index === 0) {
      const x = clamp(to.x + 55 * h.face, Math.max(40, this.travel - 440), this.edge + 85);
      this.emit('cut', { x, z: to.z }, 0, '#ff4d8d', from);
      h.evade = .34;
      for (const e of this.enemies) {
        if (!alive(e) || !e.awake) continue;
        const dx = x - from.x, dz = to.z - from.z;
        const t = clamp(((e.x - from.x) * dx + (middle(e) - from.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        if (Math.hypot(e.x - from.x - t * dx, middle(e) - from.z - t * dz) < 98 + FOES[e.id].radius) this.strike(e, h, 220, true);
      }
      // 大型の敵は通り抜けたあと元の側に戻り、絵が重なるのを避ける。
      if (!this.boss || Math.abs(x - this.boss.x) > 132) {
        h.x = x; h.z = Math.max(0, to.z - 32); h.vz = 0;
      }
      this.emit('moon', h, 168);
    } else if (h.index === 1) {
      const angle = Math.atan2(to.z - from.z, to.x - from.x);
      for (const d of [-.24, -.12, 0, .12, .24]) {
        this.fire(from, { x: from.x + Math.cos(angle + d), z: from.z + Math.sin(angle + d) }, h.index, 'wind', 78, 810);
      }
      this.emit('spark', from, 94);
    } else {
      this.impacts.push({ ...to, delay: .42, radius: 185, power: 275, owner: h.index });
    }
  }

  private attack(h: Hero, target?: Enemy) {
    const cfg = PARTY[h.index];
    h.cooldown = cfg.interval;
    h.swing = .29; h.casting = false;
    const power = cfg.power * (this.perk === 0 ? 1.4 : 1);
    const from = { x: h.x, z: h.z + 37 };
    if (!h.index) {
      this.emit('slash', { ...from, x: h.x + h.face * 74 }, 160);
      for (const e of this.enemies) {
        const d = (e.x - h.x) * h.face;
        if (e.awake && d >= -35 && d <= cfg.reach + FOES[e.id].radius && Math.abs(middle(e) - from.z) < 65 + FOES[e.id].radius) this.strike(e, h, power);
      }
    } else {
      const to = target ? { x: target.x, z: middle(target) } : { x: h.x + h.face * 360, z: from.z };
      this.fire(from, to, h.index, h.index === 1 ? 'arrow' : 'bolt', power, h.index === 1 ? 790 : 590);
    }
  }

  private updateHero(h: Hero, lead: number) {
    tick(h);
    if (!alive(h)) return;
    h.skill = Math.max(0, h.skill - DT);
    h.evade = Math.max(0, h.evade - DT);
    h.dash = Math.max(0, h.dash - DT);
    const controlled = this.manual && h === this.hero;
    const target = this.target(h, h.index !== 0);
    const cfg = PARTY[h.index];
    const range = target ? Math.abs(target.x - h.x) - FOES[target.id].radius : Infinity;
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
    h.walking = !!move;
    const speed = controlled ? 290 : (h.x < lead - 260 ? 282 : 194);
    h.x += (dashing ? 810 * h.face : move * speed) * DT;
    h.x = clamp(h.x, Math.max(36, this.travel - 520), this.edge + 85);
    this.land(h);
  }

  private bossSkill(e: Enemy) {
    if (!this.warning) {
      this.nextWarning -= DT;
      if (this.nextWarning > 0) return;
      this.warning = 1.55;
      this.zones = this.gate === 0 ? [e.x] : this.heroes.filter(alive).map(h => h.x);
      e.tell = 0;
    }
    this.warning -= DT;
    if (this.warning > 0) return;
    this.warning = 0;
    e.swing = .55; e.casting = true; e.cooldown = 1.25;
    this.nextWarning = 3.2;
    if (!this.gate) {
      for (const h of this.heroes) if (Math.abs(e.x - h.x) <= 495 && h.z < 92) this.hurt(h, 225);
      this.emit('blast', e, 495);
    } else {
      for (const x of this.zones) this.emit('meteor', { x, z: 0 }, 205);
      for (const h of this.heroes) if (this.zones.some(x => Math.abs(x - h.x) < 78)) this.hurt(h, 265);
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
    const dist = Math.abs(target.x - e.x);
    const ranged = cfg.reach >= 300;
    if (e.tell > 0) {
      e.tell -= DT;
      if (e.tell > 0) return;
      e.swing = e.boss ? .5 : .26;
      e.casting = false;
      if (ranged) {
        this.fire({ x: e.x, z: middle(e) }, e.aim, -1, e.id === 'goblin_bomber' ? 'bomb' : 'stone', cfg.power, 316);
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
        e.aim = { x: target.x, z: target.z + 34 };
      }
    } else if (e.z === 0 && dist > cfg.reach - 10) {
      const blocked = !e.boss && this.enemies.some(o => o !== e && o.awake && alive(o) && !o.z && (o.x - e.x) * e.face > 0 && (o.x - e.x) * e.face < 52);
      if (!blocked) { e.x += cfg.speed * e.face * DT; e.walking = true; }
    }
  }

  private fly(s: Shot) {
    s.time -= DT;
    const steps = Math.ceil(Math.hypot(s.vx, s.vz) * DT / COLLISION_SUBSTEP);
    for (let n = 0; n < steps; n++) {
      s.x += s.vx * DT / steps;
      s.z += s.vz * DT / steps;
      if (s.z < -12 || s.time <= 0) return false;
      if (s.owner < 0) {
        for (const h of this.heroes) if (alive(h) && Math.abs(s.x - h.x) < 21 && Math.abs(s.z - h.z - 34) < 34) {
          this.hurt(h, s.power);
          this.emit(s.kind === 'bomb' ? 'fire' : 'spark', s, 76);
          return false;
        }
      } else for (const e of this.enemies) {
        if (!e.awake || !alive(e) || s.hit.includes(e)) continue;
        const r = FOES[e.id].radius;
        if (Math.abs(e.x - s.x) > r + 4 || Math.abs(middle(e) - s.z) > r + 4) continue;
        const h = this.heroes[s.owner];
        if (s.kind === 'bolt') {
          this.emit('magic', s, 124);
          this.area(s.x, s.z, 76, h, s.power, false);
        } else {
          this.strike(e, h, s.power, s.kind === 'wind');
          if (s.kind === 'wind') { s.hit.push(e); continue; }
          this.emit('spark', s, 80);
        }
        return false;
      }
    }
    return true;
  }

  step() {
    if (this.state !== 'play') return;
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
    for (const h of this.heroes) this.updateHero(h, lead);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      if (!this.fly(this.shots[i])) this.shots.splice(i, 1);
      if (this.choosing > 0 || this.state !== 'play') return;
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const s = this.impacts[i];
      s.delay -= DT;
      if (s.delay > 0) continue;
      this.emit('meteor', { x: s.x, z: Math.max(0, s.z - 60) }, 304);
      this.area(s.x, s.z, s.radius, this.heroes[s.owner], s.power, true);
      this.impacts.splice(i, 1);
    }
  }
}
