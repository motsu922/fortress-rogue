import { FIXED_DT as DT } from '../data/balance';
import { OMEN, OMEN_RULE as R, type OmenKind } from '../data/foeOmen';
import { roleOf } from '../data/valleyEnergy';
import type { ValleyMove } from '../data/valleyKit';
import { alive, distance, type Enemy, type Hero, type Point, type ScrollBattle } from './scrollBattle';

export interface Omen { e: Enemy; kind: OmenKind; left: number; max: number; got: number; need: number; target?: Hero; at?: Point }

/** 敵の大技：構えている間に「崩す・よける・受ける」の答えを求める（DECISIONS 724）。同時に構えるのは1体だけ。 */
export class FoeOmens {
  now?: Omen;
  /** 結果の数（測定と結果の表示用） */
  readonly count = { broken: 0, dodged: 0, hit: 0 };
  private wait: number = R.first;
  private turn = 0;
  constructor(private readonly g: ScrollBattle) {}

  tick() {
    const g = this.g, o = this.now;
    if (!o) {
      if (g.boss || g.mids.foe) return;
      const foes = g.enemies.filter(e => alive(e) && e.awake && !e.boss && e.rewardIndex !== undefined);
      if (!foes.length || (this.wait -= DT) > 0) return;
      const e = foes.find(f => !f.broken && !f.frozen && !f.fx.sleep && !f.rush && !f.rushTell && !f.tell &&
        g.heroes.some(h => alive(h) && distance(h, f) < 520));
      if (!e) return;
      const kind: OmenKind = this.turn++ % 2 ? 'roar' : 'mark';
      // 狙うのは「守る」以外で一番近い仲間。守る人が居ても、必ず答えが要る。
      const target = kind === 'mark' ? g.heroes.filter(h => alive(h) && !h.fx.hidden)
        .sort((a, b) => Number(a.style === 'guard') - Number(b.style === 'guard') || distance(a, e) - distance(b, e))[0] : undefined;
      if (kind === 'mark' && !target) return;
      this.begin(e, kind, OMEN[kind].time, target);
      return;
    }
    if (!alive(o.e)) { this.end(); return; }
    if (o.kind === 'boss') { o.left = g.warning; if (!g.warning) this.end(); return; }
    // 眠り・凍結も崩したことになる。
    if (o.e.frozen > 0 || o.e.fx.sleep > 0) { this.crack(); return; }
    o.left -= DT;
    if (o.target) {
      if (!alive(o.target)) { this.end(); return; }
      if (!o.at && o.left <= R.lock) o.at = { x: o.target.x, depth: o.target.depth, z: 0 };
      o.e.face = Math.sign(o.target.x - o.e.x) || o.e.face;
    }
    if (o.left <= 0) this.land(o);
  }

  begin(e: Enemy, kind: OmenKind, time: number, target?: Hero) {
    this.now = { e, kind, left: time, max: time, got: 0, need: Math.max(1, e.maxHp * OMEN[kind].need), target };
    this.g.emit('omen', e, 0, OMEN[kind].color);
  }

  /** 構えている敵に技が当たった */
  hit(e: Enemy, h: Hero, move: ValleyMove, damage: number) {
    const o = this.now;
    if (o?.e !== e) return;
    const bind = roleOf(h.def.id, move) === 'bind' || !!move.w.warhead.snare || !!move.w.warhead.freeze;
    o.got += damage + (bind ? o.need * (o.kind === 'boss' ? R.bindBoss : R.bind) : 0);
    if (o.got >= o.need) this.crack();
  }

  /** スタンで構えだけを止める。崩したときのごほうびは無い（DECISIONS 731） */
  stop(e: Enemy) { if (this.now?.e === e) this.end(); }

  private crack() {
    const g = this.g, e = this.now!.e, boss = this.now!.kind === 'boss';
    this.end();
    this.count.broken++;
    e.broken = e.frozen = R.stun;
    if (boss) g.calmBoss();
    g.gainEnergy(R.reward);
    g.emit('break', e, R.reward, '#ffe15c');
  }

  private land(o: Omen) {
    const g = this.g, d = OMEN[o.kind], by = { sprite: o.e.sprite, how: o.kind as 'mark' | 'roar', boss: false };
    const danger = (p:Point) => !o.at || distance(p,o.at)<R.radius;
    const near = g.heroes.filter(h => alive(h) && danger(h));
    const hit = near.filter(h => h.evade <= 0);
    this.end();
    o.e.swing = .5; o.e.casting = true;
    g.emit('omenHit', o.at ?? o.e, o.at ? R.radius : 300, d.color);
    const perfect=g.perfectEvade(danger);
    if (!hit.length) {
      this.count.dodged++;
      if (!perfect) g.emit('dodged', o.target ?? o.e, 0, '#98faff');
      return;
    }
    this.count.hit++;
    // 直前の小さな被弾の無敵で、大技を受け流せないようにする。
    for (const h of g.heroes) h.hit = 0;
    for (const h of hit) {
      h.lastHit = by;
      g.powers.damage([h], h.maxHp * d.hit, o.e);
      if (g.state !== 'play') return;
    }
  }

  private end() { this.now = undefined; this.wait = R.gap; }
}
