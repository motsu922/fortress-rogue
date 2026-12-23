import { planAiActionGen, simulateMove } from '../ai/ai';
import type { AiPlan } from '../ai/ai';
import { isSwordUnit, planSwordStep, swordWalkLeft } from '../ai/swordAi';
import type { SwordNav } from '../ai/swordAi';
import { wantsFlap } from '../ai/traverse';
import type { ShotCandidate } from '../ai/ai';
import type { Battle } from '../core/battle';
import type { BattleCommand } from '../core/types';

type Stage = 'wait' | 'move' | 'aim' | 'fire' | 'sword' | 'done';

/** 剣士が歩く・跳ぶで、これより進めなければその向きは壁とみなす（ドット。DECISIONS 673） */
const SWORD_MIN_PROGRESS = 6;
/** 歩いている間、地面にいてこれだけ進めなければ止まる（秒。DECISIONS 673） */
const SWORD_STILL_SEC = 0.15;

/** AI の1つの手番の長さの上限（秒、AI の時間）。考える・歩く・狙う・撃つを足しても普通は数秒（DECISIONS 492） */
export const AI_TURN_LIMIT = 20;

/**
 * AIの行動を、プレイヤーと同じコマンド経由で段階的に実行する（思考→移動→照準→発射）。
 * 照準は見た目のために少しずつ動かす。
 */
export class AiController {
  private battle: Battle;
  private unitId = -1;
  private stage: Stage = 'done';
  private timer = 0;
  private target: ShotCandidate | null = null;
  private moveTarget: number | null = null;
  private moveStuck = 0;
  /** 歩いている間の、目標までのいちばん近かった距離（近づけていないのを見分ける。DECISIONS 492） */
  private moveBest = Infinity;
  /** この手番で使った時間（秒）。長すぎたら手番を終える（固まり防止。DECISIONS 492） */
  private turnClock = 0;
  lastThinkMs = 0;
  thinking = false;
  /** 考えている途中の計画（数フレームに分けて進める。DECISIONS 322） */
  private planGen: Generator<void, AiPlan> | null = null;
  private planFor: 'start' | 'move' | 'sword' | null = null;
  /**
   * 1回の update で考える時間の上限（ミリ秒）。残りは次のフレームへ（DECISIONS 322）。
   * 画面（BattleScene）では数ミリ秒にする。シミュレーション・テストは上限なし（一度に考え終わり、結果が時間に左右されない）
   */
  thinkBudgetMs = Infinity;

  constructor(battle: Battle) {
    this.battle = battle;
  }

  /** 手番が終わらずに狙いへ戻った回数の、最後に見た値（星門。DECISIONS 382） */
  private seenResume = 0;
  begin(unitId: number) {
    this.unitId = unitId;
    this.seenResume = this.battle.resumeSeq;
    this.stage = 'wait';
    // 攻撃のあとの続き（スタミナ制。DECISIONS 407）は短く間を置く。考える時間もかかるので、間は短め（DECISIONS 433）
    this.timer = (this.battle.tanks[unitId]?.actSpent ?? 0) > 0 ? 0.2 : 0.4;
    this.target = null;
    this.moveTarget = null;
    this.thinking = true;
    this.planGen = null;
    this.planFor = null;
    this.turnClock = 0;
    this.swordHooked = false;
    this.swordFrom = null;
    // 越えられなかった壁の覚えは、そのキャラの手番2回分だけ残す（壁が壊れたら、また近づきに行く。DECISIONS 673）
    const w = this.wallMemo.get(unitId);
    if (w && --w.turns <= 0) this.wallMemo.delete(unitId);
  }

  /** 考えた手が進められないとき：歩くのをやめて手番を終える（DECISIONS 492） */
  private giveUp() {
    this.stage = 'done';
    this.thinking = false;
    this.planGen = null;
    this.planFor = null;
    this.cmd({ type: 'move', dir: 0 });
    this.cmd({ type: 'endTurn' });
  }

  /**
   * 考えるのを1フレームに THINK_BUDGET_MS だけ進める（画面を止めない。DECISIONS 322）。
   * 考え終わったら計画を返し、まだなら null。
   */
  private stepPlan(): AiPlan | null {
    const g = this.planGen;
    if (!g) return null;
    const t0 = performance.now();
    for (let i = 0; ; i++) {
      const r = g.next();
      if (r.done) {
        this.lastThinkMs += performance.now() - t0;
        this.planGen = null;
        this.planFor = null;
        return r.value;
      }
      if ((i & 3) === 3 && performance.now() - t0 > this.thinkBudgetMs) break;
    }
    this.lastThinkMs += performance.now() - t0;
    return null;
  }

  private afterStartPlan(plan: AiPlan, x: number) {
    // スタミナ制（DECISIONS 407）：攻撃したあとの続き。当たる見込みのある一手が無ければ手番を終える
    const me = this.battle.tanks[this.unitId];
    if (!this.battle.realtime && !this.battle.mustShoot && (me.actSpent ?? 0) > 0) {
      const s = plan.shot;
      const worth = !!s && (s.expectedDamage > 0 || s.score >= 60);
      if (!worth) {
        this.stage = 'done';
        this.thinking = false;
        this.cmd({ type: 'endTurn' });
        return;
      }
    }
    if (plan.moveTargetX !== null) {
      this.moveTarget = plan.moveTargetX;
      this.stage = 'move';
      this.moveStuck = 0;
      this.moveBest = Math.abs(plan.moveTargetX - x);
      this.cmd({ type: 'move', dir: plan.moveTargetX > x ? 1 : -1 });
    } else {
      this.target = plan.shot;
      this.beginAim();
    }
  }

  private afterSwordPlan(plan: AiPlan) {
    // 壁と影渡りは直接ダメージがなくても、有効な設置先・着地点なら使う。
    const shot = plan.shot;
    const w = shot && this.battle.weaponFor(this.battle.tanks[this.unitId], shot.weaponId);
    const setup = w && (w.warhead.wall || (w.smoke && 'boost' in w.smoke));
    if (shot && (shot.expectedDamage > 0 || (setup && shot.score > 0))) {
      this.target = shot;
      this.beginAim();
      return;
    }
    this.swordEnd();
  }

  private startPlan(kind: 'start' | 'move' | 'sword', allowMove: boolean) {
    const me = this.battle.tanks[this.unitId];
    // こもる敵（DECISIONS 426）は歩く手を考えない
    this.planGen = planAiActionGen(this.battle, this.unitId, me.difficulty ?? 'normal', this.battle.aiRng, allowMove && !me.hold);
    this.planFor = kind;
    if (kind !== 'move') this.lastThinkMs = 0;
  }

  private cmd(c: BattleCommand): boolean {
    return this.battle.apply(c);
  }

  /** 実時間 dt（秒）で進める */
  update(dt: number) {
    const b = this.battle;
    // 星門の1つ目を開いたあと、同じ手番で狙いへ戻った：考え直してもう1発撃つ
    if (b.resumeSeq !== this.seenResume) {
      this.seenResume = b.resumeSeq;
      if (b.phase === 'aiming' && b.activeId === this.unitId) this.begin(this.unitId);
    }
    if (this.stage === 'done' || b.phase !== 'aiming' || b.activeId !== this.unitId) return;
    const me = b.tanks[this.unitId];
    // 見張り（DECISIONS 492）：1つの手番が長すぎる（歩きが終わらない・照準が合わない等）なら手番を終える。画面が固まって見えるのを防ぐ
    // 考えている途中（数フレームに分けて考える）は数えない：考える速さは端末と戦闘速度で変わり、考え終われば必ず先へ進むため
    if (!this.planGen) this.turnClock += dt;
    if (this.turnClock > AI_TURN_LIMIT) {
      this.giveUp();
      return;
    }
    if (me.controller === 'dummy') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.thinking = false;
        this.stage = 'done';
        this.cmd({ type: 'endTurn' });
      }
      return;
    }
    const difficulty = me.difficulty ?? 'normal';
    switch (this.stage) {
      case 'wait': {
        this.timer -= dt;
        if (this.timer > 0) return;
        if (this.planFor === 'start') {
          const plan = this.stepPlan();
          if (plan) this.afterStartPlan(plan, me.x);
          return;
        }
        if (isSwordUnit(b, me)) {
          this.stage = 'sword';
          this.swordSteps = 0;
          this.swordMoveUntil = 0;
          this.timer = 0;
          this.thinking = false;
          return;
        }
        // 溜め魔法：2段溜まるまでは撃たずに待つ（敵がすぐそばにいる時は撃つ）
        const cmg = b.defOf(me).chargeMagic;
        if (cmg && (me.charge ?? 0) < 2 && !b.tanks.some((o) => o.alive && o.team !== me.team && Math.abs(o.x - me.x) < 90)) {
          this.stage = 'done';
          this.thinking = false;
          this.cmd({ type: 'endTurn' });
          return;
        }
        // 復活の祈り：倒れた仲間がいれば先に起こす（手番は終わらない）
        const md = b.defOf(me);
        if (md.weapons.includes('revive') && !me.reviveUsed && b.tanks.some((o) => !o.alive && o.team === me.team && o.deathCause === 'hp' && o.reviveTurn === undefined)) {
          this.cmd({ type: 'weapon', weaponId: 'revive' });
          this.cmd({ type: 'fire' });
        }
        this.startPlan('start', true);
        const plan = this.stepPlan();
        if (plan) this.afterStartPlan(plan, me.x);
        return;
      }
      case 'move': {
        const dx = (this.moveTarget ?? me.x) - me.x;
        // 目標へ近づけていなければ「引っかかった」とみなす（動く島・突風で押されて x だけ動き続ける場合も。DECISIONS 492）
        if (Math.abs(dx) < this.moveBest - 0.05) {
          this.moveBest = Math.abs(dx);
          this.moveStuck = 0;
        } else this.moveStuck += dt;
        if (Math.abs(dx) < 1.2 || b.moveLeft(me) <= 0.01 || this.moveStuck > 0.3 || Math.sign(dx) !== b.moveInput) {
          this.cmd({ type: 'move', dir: 0 });
          if (!me.grounded) return;
          if (this.planFor !== 'move') this.startPlan('move', false);
          const plan = this.stepPlan();
          if (!plan) return;
          this.target = plan.shot;
          this.beginAim();
        }
        return;
      }
      case 'aim': {
        const t = this.target;
        if (!t) {
          this.stage = 'done';
          this.thinking = false;
          this.cmd({ type: 'endTurn' });
          return;
        }
        const da = t.angle - me.angle;
        const dp = t.power - me.power;
        // 照準を合わせる速さ（DECISIONS 433 で速くした：角度 70→130°/秒、強さ 90→160/秒）
        const AV = 130;
        const PV = 160;
        const stepA = Math.sign(da) * Math.min(Math.abs(da), AV * dt);
        const stepP = Math.sign(dp) * Math.min(Math.abs(dp), PV * dt);
        const a0 = me.angle;
        const p0 = me.power;
        if (Math.abs(da) > 0.05) this.cmd({ type: 'aim', angle: Math.abs(da) <= AV * dt ? t.angle : me.angle + stepA });
        if (Math.abs(dp) > 0.05) this.cmd({ type: 'power', power: Math.abs(dp) <= PV * dt ? t.power : me.power + stepP });
        if (Math.abs(t.angle - me.angle) < 0.06 && Math.abs(t.power - me.power) < 0.06) {
          this.stage = 'fire';
          this.timer = 0.25;
        } else if ((Math.abs(da) <= 0.05 && Math.abs(dp) <= 0.05) || (dt > 0 && me.angle === a0 && me.power === p0)) {
          // 丸めで最後の 0.06 に届かない時・角度や強さの端で止まってもう動かない時は、そのまま撃つ（DECISIONS 492：照準が合わず手番が終わらなかった）
          this.stage = 'fire';
          this.timer = 0.25;
        }
        return;
      }
      case 'sword':
        this.updateSword(dt, me, difficulty);
        return;
      case 'fire':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.stage = 'done';
          const ok = this.cmd({ type: 'fire' });
          // 星門の2発目で撃てなかった：手番を終える命令で、いまの狙いのまま撃たせる（DECISIONS 383）
          if (this.battle.mustShoot && this.battle.phase === 'aiming') this.cmd({ type: 'endTurn' });
          // 撃てなかった（スタミナ・クールダウン・宙にいる 等）：手番を終える。終えないと誰も動かず固まる（DECISIONS 492）
          else if (!ok && this.battle.phase === 'aiming' && this.battle.activeId === this.unitId) this.giveUp();
        }
        return;
    }
  }

  // ── 剣士：斬る・跳ぶ・歩くを、プレイヤーと同じコマンドで少しずつ ──
  private swordSteps = 0;
  private swordMoveUntil = 0;
  private swordClock = 0;
  /** 歩いている向き（跳びながら歩くときは 0：崖の手前で止めない） */
  private swordMoveDir: -1 | 0 | 1 = 0;
  /** 歩く・跳ぶを始めた位置と向き（進めたかを見る。DECISIONS 673） */
  private swordFrom: { x: number; dir: -1 | 1 } | null = null;
  /** 歩いている間の、前のフレームの位置と、進めていない時間 */
  private swordLastX = 0;
  private swordStill = 0;
  /** この手番でフックで登ろうとした */
  private swordHooked = false;
  /** キャラごとの、越えられなかった壁（その位置と向き）。手番2回分残す（DECISIONS 673） */
  private wallMemo = new Map<number, { x: number; dir: -1 | 1; turns: number }>();

  /** いまの位置で、歩いて近づけない向き（覚えた位置から 12 ドット以内なら同じ壁の前） */
  private swordNav(me: import('../core/types').TankState): SwordNav {
    const w = this.wallMemo.get(me.id);
    if (w && Math.abs(me.x - w.x) > 12) this.wallMemo.delete(me.id);
    const live = this.wallMemo.get(me.id);
    return { blocked: live ? live.dir : 0, hooked: this.swordHooked };
  }

  /** 歩く・跳ぶが終わった：ほとんど進めていなければ、その向きは壁とみなして覚える（DECISIONS 673） */
  private swordSettle(me: import('../core/types').TankState) {
    const f = this.swordFrom;
    this.swordFrom = null;
    if (!f) return;
    if ((me.x - f.x) * f.dir < SWORD_MIN_PROGRESS) this.wallMemo.set(me.id, { x: me.x, dir: f.dir, turns: 2 });
    else if (this.wallMemo.get(me.id)?.dir === f.dir) this.wallMemo.delete(me.id);
  }

  private updateSword(dt: number, me: import('../core/types').TankState, difficulty: import('../core/types').Difficulty) {
    const b = this.battle;
    this.swordClock += dt;
    // 歩いている間：時間が来たら止まって考え直す
    if (this.swordMoveUntil > 0) {
      const def = b.defOf(me);
      // 歩いている途中で崖の手前に来たら止まる（DECISIONS 256：歩き続けて落ちない）
      const edge = this.swordMoveDir !== 0 && me.grounded && !simulateMove(b.terrain, me, this.swordMoveDir * 6, def).ok;
      // 地面にいて進めていない（壁・急な坂に押し当てている）なら、時間が残っていても止まる（DECISIONS 673）
      if (me.grounded && Math.abs(me.x - this.swordLastX) < 0.05) this.swordStill += dt;
      else this.swordStill = 0;
      this.swordLastX = me.x;
      const pressing = this.swordStill > SWORD_STILL_SEC;
      if (!edge && !pressing && this.swordClock < this.swordMoveUntil && swordWalkLeft(b, me) > 0.01) return;
      // 跳んでいる途中は止めない（着地してから進めたかを見る）
      if (!me.grounded && !edge) return;
      this.swordMoveUntil = 0;
      this.cmd({ type: 'move', dir: 0 });
      this.swordSettle(me);
      this.timer = pressing ? 0.1 : 0.25;
    }
    this.timer -= dt;
    // 飛翔（DECISIONS 395）：跳んで越えきれない壁・奈落の上では空中でもう一度羽ばたく
    if (!me.grounded && wantsFlap(b, me, me.moveDir ?? 0)) this.cmd({ type: 'jump', dir: me.moveDir, power: 100 });
    if (this.timer > 0 || !me.grounded) return;
    // 撃つと決めて考えている途中（数フレームに分けて考える。DECISIONS 322）
    if (this.planFor === 'sword') {
      const plan = this.stepPlan();
      if (plan) this.afterSwordPlan(plan);
      return;
    }
    if (++this.swordSteps > 14) return this.swordEnd();
    const step = planSwordStep(b, this.unitId, difficulty, b.aiRng, this.swordNav(me));
    switch (step.kind) {
      case 'slash':
        this.cmd({ type: 'weapon', weaponId: step.weaponId });
        if (me.facing !== step.facing) this.cmd({ type: 'face', facing: step.facing });
        this.cmd({ type: 'fire' });
        this.timer = 0.45;
        return;
      case 'leap':
        this.cmd({ type: 'weapon', weaponId: step.weaponId });
        this.cmd({ type: 'face', facing: step.facing });
        this.cmd({ type: 'aim', angle: step.angle });
        this.cmd({ type: 'power', power: step.power });
        this.cmd({ type: 'fire' });
        this.timer = 0.5;
        return;
      case 'guard':
        this.cmd({ type: 'weapon', weaponId: step.weaponId ?? 'guard' });
        this.cmd({ type: 'fire' });
        this.timer = 0.4;
        return;
      case 'move':
        this.cmd({ type: 'move', dir: step.dir });
        this.swordMoveDir = step.dir;
        this.swordMoveUntil = this.swordClock + 0.6;
        this.swordFrom = { x: me.x, dir: step.dir };
        this.swordLastX = me.x;
        this.swordStill = 0;
        return;
      case 'shoot': {
        this.startPlan('sword', false);
        const plan = this.stepPlan();
        if (plan) this.afterSwordPlan(plan);
        return;
      }
      case 'jump':
        // 跳ぶ方向へ歩きながら跳ぶ（着地後もそのまま少し歩く）
        this.cmd({ type: 'move', dir: step.dir });
        this.cmd({ type: 'jump', dir: step.dir, power: 100 });
        this.swordMoveDir = 0;
        this.swordMoveUntil = this.swordClock + 0.9;
        this.swordFrom = { x: me.x, dir: step.dir };
        this.swordLastX = me.x;
        this.swordStill = 0;
        return;
      case 'hook':
        this.swordHooked = true;
        this.cmd({ type: 'hook', x: step.x, y: step.y });
        this.timer = 0.5;
        return;
      case 'end':
        return this.swordEnd();
    }
  }
  private swordEnd() {
    this.stage = 'done';
    this.thinking = false;
    this.cmd({ type: 'move', dir: 0 });
    this.cmd({ type: 'endTurn' });
  }

  private beginAim() {
    const t = this.target;
    this.thinking = false;
    this.stage = 'aim';
    if (!t) return;
    this.cmd({ type: 'weapon', weaponId: t.weaponId });
    if (this.battle.tanks[this.unitId].facing !== t.facing) this.cmd({ type: 'face', facing: t.facing });
  }
}
