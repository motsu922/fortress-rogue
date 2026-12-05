import { ShotSearch } from '../ai/ai';
import { isSwordUnit, planSwordStep } from '../ai/swordAi';
import { isSwordMove, WEAPONS } from '../data/weapons';
import type { Battle } from '../core/battle';
import type { Difficulty } from '../core/types';
import type { WeaponId } from '../data/weapons';

/**
 * 人が操作しているくらいの速さにする（DECISIONS 210）。
 * THINK：撃ってから次の狙いを考え始めるまで（秒）。AIM：狙いを決めてから、向き・角度をゆっくり合わせて放つまで（秒）。
 * 今までは考え終わった瞬間に撃っていた（普通で約1.5秒ごと）ので、プレイヤーが状況を追えなかった。
 */
const THINK: Record<Difficulty, number> = { easy: 4.2, normal: 3.4, hard: 2.6 };
const AIM: Record<Difficulty, number> = { easy: 1.8, normal: 1.4, hard: 1.0 };
/** 同じ陣営のAIが続けて撃つときの、最低の間（秒）。同時に何発も飛んでこないように */
const TEAM_GAP = 1.1;
/** 剣士の考え直す間隔（秒）。斬る前に一呼吸おく */
const SWORD_THINK = 0.75;
/** 1フレームに使う計算時間（ミリ秒） */
const BUDGET_MS = 5;
/** これより遠い敵しかいなければ、撃つ前に歩いて詰める（px） */
const FAR = 480;
/** 「攻めろ」のときは、ここまで詰めてから撃つ（px） */
const FAR_ATTACK = 260;
/** 「守れ」：操作中のキャラからこれより離れたら戻る（px） */
const GUARD_DIST = 150;
/** 「隠れろ」：いちばん近い敵からこれだけ離れる（px） */
const HIDE_DIST = 520;

/** 敵を撃たないわざ（回復・守り・強化）：隠れている間も使ってよい */
function supportOnly(w: WeaponId): boolean {
  const d = WEAPONS[w];
  const wh = d.warhead;
  return !!(wh.heal || wh.buff || wh.shield || wh.zone?.kind === 'heal' || (d.guard && !d.decoy));
}

/** プレイヤーが仲間に出す指示（DECISIONS 216）。free＝いつもどおり */
export type AllyOrder = 'free' | 'attack' | 'defend' | 'hide';
export const ORDER_LABEL: Record<AllyOrder, string> = { free: '自由', attack: '攻めろ', defend: '守れ', hide: '隠れろ' };

interface UnitBrain {
  next: number;
  moveUntil: number;
  lastX: number;
  stuck: number;
  /** 狙っている最中：放つ時刻と、合わせていく角度・強さ */
  aim: { until: number; total: number; weaponId: WeaponId; facing: 1 | -1; angle: number; power: number; angle0: number } | null;
  /** 跳んでも越えられなかった回数と、跳んだ位置（越えられない壁はフックで登る） */
  jumpFails?: number;
  jumpX?: number;
}

/**
 * リアルタイム戦闘のAI：プレイヤーが操作していない全ユニット（味方の仲間・敵）を動かす。
 * クールタイムが明けたわざから、射撃を数フレームかけて探し（ShotSearch）、見つかれば撃つ。
 * 撃てる狙いが無ければ、近い敵へ少し歩く（引っかかったら跳ぶ）。命令はプレイヤーと同じコマンドで出す。
 */
export class RealtimeAi {
  private brains = new Map<number, UnitBrain>();
  private search: ShotSearch | null = null;
  private time = 0;
  /** 陣営ごとの、最後にAIが撃った時刻 */
  private teamFired = new Map<number, number>();
  lastThinkMs = 0;
  /** 仲間への指示（ユニットid → 指示）。無ければ free */
  orders = new Map<number, AllyOrder>();
  /** 守る相手（操作中のキャラ）。update の playerId */
  private leaderId = -1;

  orderOf(id: number): AllyOrder {
    return this.orders.get(id) ?? 'free';
  }
  /** 指示を出す：考え中・歩き中のことをやめ、すぐ新しい指示で考え直す */
  setOrder(id: number, order: AllyOrder) {
    this.orders.set(id, order);
    if (this.search?.unitId === id) this.search = null;
    const br = this.brains.get(id);
    if (br) {
      br.aim = null;
      br.moveUntil = 0;
      br.next = Math.min(br.next, this.time + 0.25);
    }
    this.battle.apply({ type: 'move', dir: 0 }, id);
  }

  constructor(private battle: Battle) {}

  /** いま考え中のユニット（HUD表示用） */
  get thinkingId(): number {
    return this.search?.unitId ?? -1;
  }

  update(dt: number, playerId: number) {
    const b = this.battle;
    if (b.phase !== 'live') return;
    this.time += dt;
    this.leaderId = playerId;
    for (const t of b.tanks) {
      if (!t.alive || t.id === playerId || t.controller === 'dummy') continue;
      let br = this.brains.get(t.id);
      if (!br) {
        // 始まってすぐ一斉に撃たないよう、ばらして待つ
        br = { next: this.time + 1.8 + (t.id % 5) * 0.7 + b.aiRng.next() * 0.6, moveUntil: 0, lastX: t.x, stuck: 0, aim: null };
        this.brains.set(t.id, br);
      }
      // 歩いている：時間が来たら止まる。引っかかったら跳ぶ
      if (br.moveUntil > 0) {
        if (Math.abs(t.x - br.lastX) < 0.02 && t.grounded) br.stuck += dt;
        else br.stuck = 0;
        br.lastX = t.x;
        if (br.stuck > 0.35) {
          b.apply({ type: 'jump' }, t.id);
          br.stuck = 0;
        }
        if (this.time >= br.moveUntil) {
          br.moveUntil = 0;
          b.apply({ type: 'move', dir: 0 }, t.id);
        }
      }
      if (br.aim) this.aimStep(t.id, br);
    }
    // 射撃の探索（同時に1体ずつ、少しずつ）
    if (!this.search) {
      const due = b.tanks.find((t) => {
        const br = this.brains.get(t.id);
        return t.alive && t.id !== playerId && t.controller !== 'dummy' && !!br && !br.aim && br.next <= this.time && t.grounded && (t.stun ?? 0) <= 0 && !t.asleep && !t.guardHold;
      });
      if (due) {
        const br = this.brains.get(due.id)!;
        const diff: Difficulty = due.difficulty ?? 'normal';
        br.next = this.time + THINK[diff] * (0.8 + b.aiRng.next() * 0.4);
        const order = this.orderOf(due.id);
        // 隠れろ：敵から離れて物陰へ。撃たない（回復・守りのわざだけ使う）
        if (order === 'hide' && this.hideStep(due.id, br)) return;
        // 守れ：操作中のキャラのそばへ戻る（離れすぎていたら撃つ前に歩く）
        if (order === 'defend' && this.followLeader(due.id, br)) return;
        if (isSwordUnit(b, due)) {
          this.sword(due.id, diff, br);
          if (order === 'attack') br.next -= SWORD_THINK * 0.3;
          return;
        }
        const ready = b.defOf(due).weapons.filter((w: WeaponId) => b.cooldownLeft(due, w) <= 0 && !isSwordMove(WEAPONS[w]));
        // 敵が遠すぎる：人なら歩いて間合いを詰めてから撃つ（遠撃ちはほぼ外れる）
        if (order === 'attack') br.next = this.time + THINK[diff] * 0.7 * (0.8 + b.aiRng.next() * 0.4);
        if (order !== 'defend' && this.tooFar(due.id, order === 'attack' ? FAR_ATTACK : FAR) && (order === 'attack' || b.aiRng.next() < 0.7)) {
          this.wander(due.id, 1.1);
          br.next = this.time + 1.3;
          return;
        }
        const usable = order === 'hide' ? ready.filter((w) => supportOnly(w)) : ready;
        if (usable.length > 0) this.search = new ShotSearch(b, due.id, diff, b.aiRng, usable);
        else this.wander(due.id);
      }
    }
    if (this.search) {
      const t0 = performance.now();
      this.search.run(BUDGET_MS);
      this.lastThinkMs = performance.now() - t0;
      if (this.search.done) {
        const s = this.search;
        this.search = null;
        const t = b.tanks[s.unitId];
        if (!t.alive || s.unitId === playerId) return;
        const shot = s.result;
        if (shot && b.cooldownLeft(t, shot.weaponId) <= 0) {
          // すぐには撃たない：立ち止まって向きを変え、角度を少しずつ合わせてから放つ（人が狙うのと同じくらい）
          const br = this.brains.get(t.id)!;
          b.apply({ type: 'move', dir: 0 }, t.id);
          br.moveUntil = 0;
          b.apply({ type: 'weapon', weaponId: shot.weaponId }, t.id);
          b.apply({ type: 'face', facing: shot.facing }, t.id);
          const diff: Difficulty = t.difficulty ?? 'normal';
          const total = AIM[diff] * (0.85 + b.aiRng.next() * 0.4);
          br.aim = { until: this.time + total, total, weaponId: shot.weaponId, facing: shot.facing, angle: shot.angle, power: shot.power, angle0: t.angle };
        } else this.wander(t.id);
      }
    }
  }

  /** 狙っている最中：角度を少しずつ目標へ。時間が来たら放つ（味方のAIが撃った直後なら少し待つ） */
  private aimStep(id: number, br: UnitBrain) {
    const b = this.battle;
    const t = b.tanks[id];
    const a = br.aim!;
    if (!t.alive || !t.grounded || (t.stun ?? 0) > 0 || t.asleep) {
      br.aim = null;
      br.next = this.time + 0.8;
      return;
    }
    const k = Math.min(1, 1 - (a.until - this.time) / a.total);
    const ease = k * k * (3 - 2 * k);
    b.apply({ type: 'aim', angle: a.angle0 + (a.angle - a.angle0) * Math.min(1, ease * 1.15) }, id);
    if (this.time < a.until) return;
    const last = this.teamFired.get(t.team) ?? -Infinity;
    if (this.time - last < TEAM_GAP) {
      a.until = last + TEAM_GAP + b.aiRng.next() * 0.4;
      return;
    }
    br.aim = null;
    if (b.cooldownLeft(t, a.weaponId) > 0) return;
    b.apply({ type: 'weapon', weaponId: a.weaponId }, id);
    b.apply({ type: 'face', facing: a.facing }, id);
    b.apply({ type: 'aim', angle: a.angle }, id);
    b.apply({ type: 'power', power: a.power }, id);
    b.apply({ type: 'fire' }, id);
    this.teamFired.set(t.team, this.time);
  }

  /** 剣士：斬る・跳ぶ・歩く（考える間隔は短め） */
  private sword(id: number, diff: Difficulty, br: UnitBrain) {
    const b = this.battle;
    const t = b.tanks[id];
    br.next = this.time + SWORD_THINK * (0.8 + b.aiRng.next() * 0.5);
    const step = planSwordStep(b, id, diff, b.aiRng);
    if (step.kind === 'slash') {
      if (b.cooldownLeft(t, step.weaponId) > 0) return;
      b.apply({ type: 'move', dir: 0 }, id);
      br.moveUntil = 0;
      b.apply({ type: 'weapon', weaponId: step.weaponId }, id);
      b.apply({ type: 'face', facing: step.facing }, id);
      b.apply({ type: 'fire' }, id);
    } else if (step.kind === 'leap') {
      if (b.cooldownLeft(t, step.weaponId) > 0) return;
      b.apply({ type: 'move', dir: 0 }, id);
      br.moveUntil = 0;
      b.apply({ type: 'weapon', weaponId: step.weaponId }, id);
      b.apply({ type: 'face', facing: step.facing }, id);
      b.apply({ type: 'aim', angle: step.angle }, id);
      b.apply({ type: 'power', power: step.power }, id);
      b.apply({ type: 'fire' }, id);
      br.next = this.time + 1.2;
    } else if (step.kind === 'guard') {
      const gid = step.weaponId ?? 'guard';
      if (b.cooldownLeft(t, gid) > 0) return;
      b.apply({ type: 'weapon', weaponId: gid }, id);
      b.apply({ type: 'fire' }, id);
      br.next = this.time + 2;
    } else if (step.kind === 'hook') {
      b.apply({ type: 'move', dir: 0 }, id);
      br.moveUntil = 0;
      b.apply({ type: 'hook', x: step.x, y: step.y }, id);
      br.next = this.time + 0.9;
    } else if (step.kind === 'move') {
      b.apply({ type: 'move', dir: step.dir }, id);
      br.moveUntil = this.time + 0.5;
      br.lastX = t.x;
      br.stuck = 0;
    } else if (step.kind === 'jump') {
      // 段差・壁で歩けない：その向きへ跳んで越える（着地後も少し歩く）。跳んでも進めない壁はフックで登る
      if (br.jumpX !== undefined && Math.abs(t.x - br.jumpX) < 10) br.jumpFails = (br.jumpFails ?? 0) + 1;
      else br.jumpFails = 0;
      br.jumpX = t.x;
      if ((br.jumpFails ?? 0) >= 2) {
        br.jumpFails = 0;
        br.next = this.time + 1.2;
        // フックで登る → 特攻の跳躍で越える → だめなら少し下がって助走
        if ((t.hookCd ?? 0) <= 0 && this.hookOver(id, step.dir)) return;
        const lw = b.defOf(t).weapons.find((w) => WEAPONS[w].leap && !WEAPONS[w].leap!.hide && b.cooldownLeft(t, w) <= 0 && (t.stamina ?? 0) >= (WEAPONS[w].leap!.stamina ?? 0));
        if (lw) {
          b.apply({ type: 'move', dir: 0 }, id);
          b.apply({ type: 'weapon', weaponId: lw }, id);
          b.apply({ type: 'face', facing: step.dir }, id);
          b.apply({ type: 'aim', angle: 55 }, id);
          b.apply({ type: 'power', power: 60 }, id);
          if (b.apply({ type: 'fire' }, id)) return;
        }
        b.apply({ type: 'move', dir: -step.dir as -1 | 1 }, id);
        br.moveUntil = this.time + 0.5;
        br.next = this.time + 0.6;
        return;
      }
      b.apply({ type: 'move', dir: step.dir }, id);
      b.apply({ type: 'jump', dir: step.dir }, id);
      br.moveUntil = this.time + 0.7;
      br.lastX = t.x;
      br.stuck = 0;
      br.next = this.time + 0.9;
    } else if (step.kind === 'shoot') {
      const ready = b.defOf(t).weapons.filter((w: WeaponId) => b.cooldownLeft(t, w) <= 0 && !isSwordMove(WEAPONS[w]));
      if (ready.length > 0 && !this.search) this.search = new ShotSearch(b, id, diff, b.aiRng, ready);
    }
  }

  /** 越えられない壁：前の上の方へフックを撃って登る（刺さる・前へ進める向きを探す） */
  private hookOver(id: number, dir: -1 | 1): boolean {
    const b = this.battle;
    const t = b.tanks[id];
    let best: { x: number; y: number; gain: number } | null = null;
    for (let deg = -35; deg <= 85; deg += 5) {
      const r = (deg * Math.PI) / 180;
      const x = t.x + dir * Math.cos(r) * 100;
      const y = t.y - 12 - Math.sin(r) * 100;
      const c = b.hookCast(t, x, y);
      if (!c.hit) continue;
      const gain = (c.ax - t.x) * dir + (t.y - c.ay) * 0.3;
      if (gain > 12 && (!best || gain > best.gain)) best = { x, y, gain };
    }
    if (!best) return false;
    b.apply({ type: 'move', dir: 0 }, id);
    return b.apply({ type: 'hook', x: best.x, y: best.y }, id);
  }

  /** 隠れろ：敵から遠ざかる（敵のいない側へ歩く）。十分離れていれば false（回復などは撃ってよい） */
  private hideStep(id: number, br: UnitBrain): boolean {
    const b = this.battle;
    const t = b.tanks[id];
    const foes = b.tanks.filter((o) => o.alive && o.team !== t.team);
    if (foes.length === 0) return false;
    const near = foes.reduce((a, c) => (Math.abs(a.x - t.x) < Math.abs(c.x - t.x) ? a : c));
    if (Math.abs(near.x - t.x) >= HIDE_DIST) {
      b.apply({ type: 'move', dir: 0 }, id);
      return false;
    }
    // 敵の反対側へ。端に着いたら止まる
    const dir: -1 | 1 = near.x > t.x ? -1 : 1;
    if ((dir < 0 && t.x < 40) || (dir > 0 && t.x > b.terrain.width - 40)) return false;
    b.apply({ type: 'move', dir }, id);
    br.moveUntil = this.time + 0.9;
    br.lastX = t.x;
    br.stuck = 0;
    br.next = this.time + 0.8;
    return true;
  }

  /** 守れ：操作中のキャラから離れすぎていたらそばへ歩く（歩いたら true） */
  private followLeader(id: number, br: UnitBrain): boolean {
    const b = this.battle;
    const t = b.tanks[id];
    const lead = b.tanks[this.leaderId];
    if (!lead || !lead.alive || lead.id === id) return false;
    const d = lead.x - t.x;
    if (Math.abs(d) <= GUARD_DIST) return false;
    const dir: -1 | 1 = d > 0 ? 1 : -1;
    b.apply({ type: 'move', dir }, id);
    br.moveUntil = this.time + Math.min(1.2, Math.abs(d) / 90);
    br.lastX = t.x;
    br.stuck = 0;
    br.next = this.time + 0.6;
    return true;
  }

  /** いちばん近い敵が、狙って当てにくいほど遠い */
  private tooFar(id: number, far = FAR): boolean {
    const b = this.battle;
    const t = b.tanks[id];
    const foes = b.tanks.filter((o) => o.alive && o.team !== t.team);
    if (foes.length === 0) return false;
    return Math.min(...foes.map((o) => Math.abs(o.x - t.x))) > far;
  }

  /** 撃てる狙いが無い：近い敵の方へ少し歩く */
  private wander(id: number, extra = 0) {
    const b = this.battle;
    const t = b.tanks[id];
    // 隠れている・守っている仲間は、敵の方へふらふら出ていかない
    const order = this.orderOf(id);
    if (order === 'hide') return;
    if (order === 'defend') {
      this.followLeader(id, this.brains.get(id)!);
      return;
    }
    const foes = b.tanks.filter((o) => o.alive && o.team !== t.team);
    if (foes.length === 0) return;
    const near = foes.reduce((a, c) => (Math.abs(a.x - t.x) < Math.abs(c.x - t.x) ? a : c));
    const dist = Math.abs(near.x - t.x);
    // 近すぎるときは少し離れる
    const dir: -1 | 1 = dist < 120 ? (near.x > t.x ? -1 : 1) : near.x > t.x ? 1 : -1;
    b.apply({ type: 'move', dir }, id);
    const br = this.brains.get(id)!;
    br.moveUntil = this.time + 0.6 + extra + b.aiRng.next() * 0.8;
    br.lastX = t.x;
    br.stuck = 0;
  }

  /** プレイヤーが操作を引き継いだユニットの考え中・移動を止める */
  release(id: number) {
    if (this.search?.unitId === id) this.search = null;
    const br = this.brains.get(id);
    if (br) {
      br.moveUntil = 0;
      br.aim = null;
    }
  }
}
