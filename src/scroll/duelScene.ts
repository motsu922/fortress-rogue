import type { Enemy, Hero, Point, ScrollBattle, ScrollEvent, Shot } from '../core/scrollBattle';
import type { Area } from '../core/valleyPowers';
import type { DrawnAttack } from '../core/drawnAttack';
import { DUEL } from '../data/duel';

/**
 * 対戦の2つの戦場（自分側と、左右を裏返した相手側）を、1つの戦場として描けるようにまとめる（DECISIONS 751）。
 * 相手の英雄は、左右を戻した姿で heroes の4人目からに並べる。計算には使わない。
 */
export class DuelScene {
  readonly view: ScrollBattle;
  private readonly shadows: Hero[];
  private readonly count: number;

  constructor(private readonly mine: ScrollBattle) {
    const foe = mine.rival!, n = this.count = mine.heroes.length;
    this.shadows = foe.heroes.map(h => ({ ...h, foe: true }));
    const heroes = [...mine.heroes, ...this.shadows];
    const own = (h: Hero) => h.index < n;
    const powers = Object.create(mine.powers, {
      fields: { get: () => [...mine.powers.fields, ...foe.powers.fields.map(f => ({ ...f, x: this.flip(f.x), h: this.shadows[f.h.index] }))] },
      pets: { get: () => [...mine.powers.pets, ...foe.powers.pets.map(p => ({ ...p, x: this.flip(p.x), h: this.shadows[p.h.index] }))] },
      picks: { value: (h: Hero) => own(h) ? mine.powers.picks(h) : foe.powers.picks(foe.heroes[h.index - n]) },
      goal: { value: (h: Hero) => own(h) ? mine.powers.goal(h) : this.at(foe.powers.goal(foe.heroes[h.index - n])) },
      areas: { value: (h: Hero, slot: number) => own(h) ? mine.powers.areas(h, slot, mine.powers.goal(h)) : foe.powers.areas(foe.heroes[h.index - n], slot, foe.powers.goal(foe.heroes[h.index - n])).map(a => this.area(a)) },
      price: { value: (h: Hero, slot: number) => own(h) ? mine.powers.price(h, slot) : foe.powers.price(foe.heroes[h.index - n], slot) },
    });
    const links = Object.create(mine.links, {
      zones: { get: () => [...mine.links.zones, ...foe.links.zones.map(z => ({ ...z, at: this.at(z.at) }))] },
    });
    this.view = Object.create(mine, {
      heroes: { value: heroes }, enemies: { value: [] }, powers: { value: powers }, links: { value: links },
      shots: { get: () => [...mine.shots, ...foe.shots.map(s => this.shot(s))] },
      impacts: { get: () => [...mine.impacts, ...foe.impacts.map(s => ({ ...s, x: this.flip(s.x), owner: s.owner + n, orb: s.orb && this.attack(s.orb) }))] },
      arena: { get: () => { const xs = heroes.filter(h => h.hp).map(h => h.x); return (Math.min(...xs) + Math.max(...xs)) / 2; } },
      going: { value: false },
      held: { value: (h: Hero) => own(h) ? { e: foe.enemies[h.index], links: foe.links } : { e: mine.enemies[h.index - n], links: mine.links } },
    }) as ScrollBattle;
  }

  private flip(x: number) { return DUEL.field - x; }
  private at<T extends Point>(p: T): T { return { ...p, x: this.flip(p.x) }; }
  private area(a: Area): Area { return { ...this.at(a), cone: a.cone && { ...a.cone, dir: Math.PI - a.cone.dir } }; }
  private attack(s: DrawnAttack): DrawnAttack { return { ...s, owner: s.owner + this.count, from: this.at(s.from), to: this.at(s.to) }; }
  private shot(s: Shot): Shot { return { ...s, x: this.flip(s.x), vx: -s.vx, owner: s.owner + this.count }; }

  /** 相手の英雄の今の姿を写す */
  sync(): ScrollBattle {
    const n = this.count;
    this.mine.rival!.heroes.forEach((h, i) => {
      const { cover } = h.fx, q = h.charge;
      Object.assign(this.shadows[i], h, {
        index: i + n, x: this.flip(h.x), face: -h.face, dashX: -h.dashX,
        fx: { ...h.fx, cover: cover && this.at(cover) },
        charge: q && { ...q, at: q.at && this.at(q.at), foe: q.foe && this.target(q.foe), mate: q.mate === undefined ? undefined : q.mate + n, by: q.by.map(k => k + n) },
        pending: h.pending && this.attack(h.pending),
      });
    });
    return this.view;
  }
  /** 相手から見た敵（＝こちらの英雄の写し）を、こちらの英雄へ */
  private target(e: Enemy) { return this.mine.heroes[this.mine.rival!.enemies.indexOf(e)] as unknown as Enemy; }

  /** 相手側の出来事。回復のほかの数字は自分側の出来事に入っているので、二重に出さない */
  rivalEvents(): ScrollEvent[] {
    const n = this.count, foe = this.mine.rival!;
    const out = foe.events.filter(e => (!e.damage || e.kind === 'mend') && e.kind !== 'energy' && e.kind !== 'down').map(e => ({
      ...e, x: this.flip(e.x), from: e.from && (foe.heroes.includes(e.from as Hero) ? this.shadows[(e.from as Hero).index] : this.at(e.from)),
      helper: e.helper === undefined ? undefined : e.helper + n, foe: e.foe && this.target(e.foe), areas: e.areas?.map(a => this.area(a)),
      // 相手が回復した量は、相手の英雄の写しの上に出す
      damage: e.damage && { ...e.damage, target: this.shadows[(e.damage.target as Hero).index] },
    }));
    foe.events.length = 0;
    return out;
  }
}
