import { ShotSearch } from '../ai/ai';
import { isSwordUnit, planSwordStep } from '../ai/swordAi';
import { isSwordMove, WEAPONS } from '../data/weapons';
import type { Battle } from '../core/battle';
import type { Difficulty } from '../core/types';
import type { WeaponId } from '../data/weapons';

/** 難易度ごとの考え直す間隔（秒） */
const THINK: Record<Difficulty, number> = { easy: 2.4, normal: 1.5, hard: 0.9 };
/** 1フレームに使う計算時間（ミリ秒） */
const BUDGET_MS = 5;

interface UnitBrain {
  next: number;
  moveUntil: number;
  lastX: number;
  stuck: number;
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
  lastThinkMs = 0;

  constructor(private battle: Battle) {}

  /** いま考え中のユニット（HUD表示用） */
  get thinkingId(): number {
    return this.search?.unitId ?? -1;
  }

  update(dt: number, playerId: number) {
    const b = this.battle;
    if (b.phase !== 'live') return;
    this.time += dt;
    for (const t of b.tanks) {
      if (!t.alive || t.id === playerId || t.controller === 'dummy') continue;
      let br = this.brains.get(t.id);
      if (!br) {
        br = { next: this.time + 0.6 + (t.id % 4) * 0.35, moveUntil: 0, lastX: t.x, stuck: 0 };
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
    }
    // 射撃の探索（同時に1体ずつ、少しずつ）
    if (!this.search) {
      const due = b.tanks.find((t) => t.alive && t.id !== playerId && t.controller !== 'dummy' && (this.brains.get(t.id)?.next ?? Infinity) <= this.time && t.grounded && (t.stun ?? 0) <= 0);
      if (due) {
        const br = this.brains.get(due.id)!;
        const diff: Difficulty = due.difficulty ?? 'normal';
        br.next = this.time + THINK[diff] * (0.8 + b.aiRng.next() * 0.4);
        if (isSwordUnit(b, due)) {
          this.sword(due.id, diff, br);
          return;
        }
        const ready = b.defOf(due).weapons.filter((w: WeaponId) => b.cooldownLeft(due, w) <= 0 && !isSwordMove(WEAPONS[w]));
        if (ready.length > 0) this.search = new ShotSearch(b, due.id, diff, b.aiRng, ready);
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
          b.apply({ type: 'move', dir: 0 }, t.id);
          this.brains.get(t.id)!.moveUntil = 0;
          b.apply({ type: 'weapon', weaponId: shot.weaponId }, t.id);
          b.apply({ type: 'face', facing: shot.facing }, t.id);
          b.apply({ type: 'aim', angle: shot.angle }, t.id);
          b.apply({ type: 'power', power: shot.power }, t.id);
          b.apply({ type: 'fire' }, t.id);
        } else this.wander(t.id);
      }
    }
  }

  /** 剣士：斬る・跳ぶ・歩く（考える間隔は短め） */
  private sword(id: number, diff: Difficulty, br: UnitBrain) {
    const b = this.battle;
    const t = b.tanks[id];
    br.next = this.time + 0.35;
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
    }
  }

  /** 撃てる狙いが無い：近い敵の方へ少し歩く */
  private wander(id: number) {
    const b = this.battle;
    const t = b.tanks[id];
    const foes = b.tanks.filter((o) => o.alive && o.team !== t.team);
    if (foes.length === 0) return;
    const near = foes.reduce((a, c) => (Math.abs(a.x - t.x) < Math.abs(c.x - t.x) ? a : c));
    const dist = Math.abs(near.x - t.x);
    // 近すぎるときは少し離れる
    const dir: -1 | 1 = dist < 120 ? (near.x > t.x ? -1 : 1) : near.x > t.x ? 1 : -1;
    b.apply({ type: 'move', dir }, id);
    const br = this.brains.get(id)!;
    br.moveUntil = this.time + 0.6 + b.aiRng.next() * 0.8;
    br.lastX = t.x;
    br.stuck = 0;
  }

  /** プレイヤーが操作を引き継いだユニットの考え中・移動を止める */
  release(id: number) {
    if (this.search?.unitId === id) this.search = null;
    const br = this.brains.get(id);
    if (br) br.moveUntil = 0;
  }
}
