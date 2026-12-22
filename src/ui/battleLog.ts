import type { BattleEvent } from '../core/types';
import type { WeaponId } from '../data/weapons';

/**
 * 戦闘ログ（DECISIONS 647）：画面左下に、戦闘で起きた出来事を文字で並べる。
 * ここは出来事 → 1行の文字に変えるだけ（Phaser に依存しない）。描くのは HudScene。
 * 有輝さん「ログには起きた事象をテキスト表示。ウィンドウは透過して、画面の邪魔をしないようにする。スワイプでスクロール可能。」
 */

/** 行の種類（色分けに使う） */
export type LogKind = 'turn' | 'skill' | 'hit' | 'hurt' | 'heal' | 'down' | 'status' | 'system';

export interface LogLine {
  text: string;
  kind: LogKind;
}

/** 名前や陣営を引くための窓口（BattleScene の battle から作る） */
export interface LogContext {
  name(unitId: number): string;
  /** 自分の陣営（味方）か */
  ally(unitId: number): boolean;
  /** 群れの雑魚（一覧に出ない小さな敵）か。ログが埋まらないよう出さない */
  mob(unitId: number): boolean;
  weaponName(unitId: number, weaponId: WeaponId): string;
}

/** 残しておく行の数（古いものから消す） */
export const LOG_MAX_LINES = 80;

/** 状態の名前（出すものだけ。内部の合図のような種類は出さない） */
const STATUS_LABEL: Partial<Record<Extract<BattleEvent, { type: 'status' }>['kind'], string>> = {
  poison: '毒', burn: 'やけど', snare: '足止め', root: '足止め', sleep: '眠り', freeze: '凍結', chill: '冷気',
  vuln: '弱体', mark: '印', haste: '加速', shield: '盾', ward: '守り', regen: '再生', cleanse: '状態回復',
  counter: '反撃の構え', drain: '吸収', decoy: 'おとり', thrown: '吹き飛ばし',
};

/** 1つの出来事を1行に。出さない出来事は null */
export function logLineOf(e: BattleEvent, ctx: LogContext): LogLine | null {
  switch (e.type) {
    case 'turnStart':
      if (ctx.mob(e.unitId)) return null;
      return { text: `── ターン${e.turn}　${ctx.name(e.unitId)}の番 ──`, kind: 'turn' };
    case 'fire':
      if (ctx.mob(e.unitId)) return null;
      return { text: `${ctx.name(e.unitId)}の「${ctx.weaponName(e.unitId, e.weaponId)}」`, kind: 'skill' };
    case 'slash':
    case 'iai':
      if (ctx.mob(e.unitId)) return null;
      return { text: `${ctx.name(e.unitId)}の「${ctx.weaponName(e.unitId, e.weaponId)}」`, kind: 'skill' };
    case 'damage': {
      if (ctx.mob(e.unitId) || e.amount <= 0) return null;
      const by = e.sourceId >= 0 && e.sourceId !== e.unitId && !ctx.mob(e.sourceId) ? `${ctx.name(e.sourceId)} → ` : '';
      const note = e.hitType === 'weak' ? '　クリティカル！' : e.hitType === 'poison' ? '（毒）' : e.hitType === 'counter' ? '（反撃）' : e.hitType === 'zone' ? '（地形）' : '';
      return { text: `${by}${ctx.name(e.unitId)}に ${e.amount}ダメージ${note}`, kind: ctx.ally(e.unitId) ? 'hurt' : 'hit' };
    }
    case 'heal':
      if (ctx.mob(e.unitId) || e.amount <= 0) return null;
      return { text: `${ctx.name(e.unitId)}が ${e.amount}回復`, kind: 'heal' };
    case 'revive':
      return { text: `${ctx.name(e.unitId)}が復活した`, kind: 'heal' };
    case 'destroyed':
      if (ctx.mob(e.unitId)) return null;
      return {
        text: ctx.ally(e.unitId) ? `${ctx.name(e.unitId)}が${e.cause === 'fall' ? '落ちた' : '倒れた'}` : `${ctx.name(e.unitId)}を${e.cause === 'fall' ? '落とした' : '倒した'}！`,
        kind: 'down',
      };
    case 'status': {
      const label = STATUS_LABEL[e.kind];
      if (!label || ctx.mob(e.unitId)) return null;
      return { text: `${ctx.name(e.unitId)}：${label}`, kind: 'status' };
    }
    case 'buff':
      if (ctx.mob(e.unitId)) return null;
      return { text: `${ctx.name(e.unitId)}：${e.attack > 0 ? '攻撃アップ' : '行動アップ'}`, kind: 'status' };
    case 'awaken':
      return { text: `${ctx.name(e.unitId)}が覚醒「${e.name}」`, kind: 'skill' };
    case 'link':
      return { text: `連携「${e.name}」`, kind: 'skill' };
    case 'wave':
      return { text: `── 第${e.wave}波 / ${e.waves} ──`, kind: 'system' };
    case 'battleEnd':
      return { text: e.result === 'victory' ? '勝利！' : '敗北…', kind: 'system' };
    default:
      return null;
  }
}

/**
 * ログの中身。同じ相手への続けざまのダメージ（連射・散弾）は1行にまとめて「×回数」をつける。
 * 同じコマの同じわざの発射も1行だけにする。
 */
export class BattleLogModel {
  readonly lines: LogLine[] = [];
  /** 行が増えたり書き換わったりするたびに増える（描き直しの合図） */
  version = 0;
  private lastHit: { key: string; tick: number; total: number; count: number; crit: boolean; line: LogLine; by: string; target: string } | null = null;
  private lastFire: string | null = null;

  push(e: BattleEvent, ctx: LogContext): void {
    if (e.type === 'damage' && this.lastHit && !ctx.mob(e.unitId) && e.amount > 0) {
      const key = `${e.sourceId}>${e.unitId}`;
      // 同じ相手に、すぐ続いて当たった（連射・散弾・連鎖）
      if (key === this.lastHit.key && e.tick - this.lastHit.tick <= 90 && this.lines[this.lines.length - 1] === this.lastHit.line) {
        const h = this.lastHit;
        h.total += e.amount;
        h.count += 1;
        h.crit ||= e.hitType === 'weak';
        h.tick = e.tick;
        h.line.text = `${h.by}${h.target}に ${h.total}ダメージ（×${h.count}）${h.crit ? '　クリティカル！' : ''}`;
        this.version++;
        return;
      }
    }
    if (e.type === 'fire') {
      const key = `${e.tick}:${e.unitId}:${e.weaponId}`;
      if (key === this.lastFire) return;
      this.lastFire = key;
    }
    const line = logLineOf(e, ctx);
    if (!line) return;
    this.lines.push(line);
    if (this.lines.length > LOG_MAX_LINES) this.lines.splice(0, this.lines.length - LOG_MAX_LINES);
    this.lastHit = null;
    if (e.type === 'damage') {
      const by = e.sourceId >= 0 && e.sourceId !== e.unitId && !ctx.mob(e.sourceId) ? `${ctx.name(e.sourceId)} → ` : '';
      this.lastHit = { key: `${e.sourceId}>${e.unitId}`, tick: e.tick, total: e.amount, count: 1, crit: e.hitType === 'weak', line, by, target: ctx.name(e.unitId) };
    }
    this.version++;
  }
}
