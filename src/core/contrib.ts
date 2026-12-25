/**
 * 貢献度の記録（DECISIONS 361）。戦闘の出来事から、1人1人がチームに出した働きを「HP に換算した量」で数える。
 * 戦闘の決まりには一切さわらない（読むだけ）。Phaser に依存しない。
 *
 * 6つの区分：
 *   dealt     与ダメージ（使い魔・置いた物の分も本人に。倒し切った余りは数えない）
 *   healed    回復（あふれた分は数えない。蘇生で戻した HP も入る）
 *   prevented 防いだダメージ（盾・肩代わり・軽減。実際に受けるはずだった分だけ）
 *   denied    奪った手番 × その敵の1手番あたりの平均与ダメージ（眠り＝1手番、鈍足＝遅れた割合、移動封じ＝ROOT_SHARE）
 *   buff      強化の取り分：受け手の与ダメージ × (1 − 1/倍率) を掛けた人へ移し、受け手から引く（印・脆弱・腐食も同じ）
 *   granted   もう一度の手番を与えた：その手番で受け手が出した働きを、与えた人へ移す
 * 二重に数えない決まり：
 *   - 重なった倍率は掛かった順に分ける（先の倍率の取り分は後の倍率を含まない）
 *   - 防いだ量は、実際に受けるはずだった分（受ける前の HP）を超えない
 *   - 与えた手番の中の働きは、受け手ではなく与えた人に入る（受け手には入らない）
 */

export type ContribKind = 'dealt' | 'healed' | 'prevented' | 'denied' | 'buff' | 'granted';
export const CONTRIB_KINDS: readonly ContribKind[] = ['dealt', 'healed', 'prevented', 'denied', 'buff', 'granted'];
export type ContribRow = Record<ContribKind, number> & { total: number };

/** 移動封じは手番の一部（歩けない）だけを奪う：1手番の 1/4 と数える */
export const ROOT_SHARE = 0.25;

/** 一撃に掛かった、ほかの人の倍率（id＝その倍率を付けた人。m>1 は強化、m<1 は軽減） */
export interface HitFactor {
  id: number;
  m: number;
}

interface UnitView {
  id: number;
  team: number;
  hp: number;
}

/** 記録に使う出来事の形（BattleEvent の一部だけを読む） */
type Ev = { type: string; [k: string]: unknown };
type Damage = { unitId: number; sourceId: number; amount: number; hpAfter: number; linkedBy?: readonly number[] };

/** 両方の戦闘で同じ基準を使う。新しく作った戦績の首位に印をつける。 */
export function withMvp(rows: PerformanceRow[]) {
  const score = (r: PerformanceRow) => r.dealt + r.prevented + r.chain + r.healed;
  // 同点は与ダメージ、さらに同点は編成順。
  if (rows.length) {
    const best = rows.reduce((a, b) => score(b) > score(a) || (score(b) === score(a) && b.dealt > a.dealt) ? b : a);
    best.mvp = true;
  }
  return rows;
}

export interface PerformanceRow {
  id: number;
  dealt: number;
  prevented: number;
  chain: number;
  healed: number;
  mvp: boolean;
}

const zero = (): ContribRow => ({ dealt: 0, healed: 0, prevented: 0, denied: 0, buff: 0, granted: 0, total: 0 });

export class ContribLedger {
  private rows = new Map<number, ContribRow>();
  private hp = new Map<number, number>();
  private team = new Map<number, number>();
  /** 状態を最後に付けた人（unitId → 種類 → 付けた人） */
  private lastSrc = new Map<number, Record<string, number>>();
  private factors = new Map<number, HitFactor[]>();
  private lastHit = new Map<number, number>();
  /** 1手番あたりの平均与ダメージを出すため：本人が出した与ダメージ（取り分を分ける前）と手番の数 */
  private rawDealt = new Map<number, number>();
  private chain = new Map<number, number>();
  // リザルトでは追加手番でも、回復を行った本人に実際の回復量を記録する。
  private rawHealed = new Map<number, number>();

  private recordHealing(id: number, hp: number) {
    if (hp > 0) this.rawHealed.set(id, (this.rawHealed.get(id) ?? 0) + hp);
  }
  private turns = new Map<number, number>();
  private skipped = new Map<number, number>();
  /** 奪った手番（あとで HP に換算する） */
  private denials: { by: number; enemy: number; turns: number }[] = [];
  private grantNext = new Map<number, number>();
  private grant: { unit: number; by: number } | null = null;

  row(id: number): ContribRow {
    let r = this.rows.get(id);
    if (!r) this.rows.set(id, (r = zero()));
    return r;
  }

  /** 働きを足す。もう一度の手番の中なら、与えた人の granted に回す */
  private add(id: number, kind: ContribKind, v: number): void {
    if (id < 0 || !(v !== 0)) return;
    if (this.grant && this.grant.unit === id && this.grant.by !== id) {
      this.row(this.grant.by).granted += v;
      return;
    }
    this.row(id)[kind] += v;
  }

  sourceOf(unitId: number, kind: string): number {
    return this.lastSrc.get(unitId)?.[kind] ?? -1;
  }
  private setSrc(unitId: number, kind: string, by: number): void {
    let m = this.lastSrc.get(unitId);
    if (!m) this.lastSrc.set(unitId, (m = {}));
    m[kind] = by;
  }

  /** 次に来るこの相手へのダメージの出来事に掛かっていた倍率 */
  noteFactors(targetId: number, f: HitFactor[]): void {
    if (f.length) this.factors.set(targetId, f);
    else this.factors.delete(targetId);
  }
  /** 鈍足で次の手番が遅れた（frac＝ふだんの1手番に対して遅れた割合） */
  slowed(unitId: number, frac: number): void {
    const by = this.sourceOf(unitId, 'snare');
    if (by >= 0 && frac > 0) this.denials.push({ by, enemy: unitId, turns: frac });
  }
  /** 移動封じでこの手番は歩けない */
  rooted(unitId: number): void {
    const by = this.sourceOf(unitId, 'root');
    if (by >= 0) this.denials.push({ by, enemy: unitId, turns: ROOT_SHARE });
  }

  /** 戦闘の出来事を1つ読む（出来事が出た直後に呼ぶ。units＝今の全員） */
  onEvent(e: Ev, units: readonly UnitView[]): void {
    for (const u of units) if (!this.team.has(u.id)) this.team.set(u.id, u.team);
    switch (e.type) {
      case 'damage':
        this.onDamage(e as unknown as Damage);
        break;
      case 'heal': {
        const h = e as unknown as { unitId: number; sourceId: number; amount: number; regen?: boolean };
        if (this.team.get(h.unitId) === this.team.get(h.sourceId)) {
          this.add(h.sourceId, 'healed', h.amount);
          const caster = h.regen ? this.sourceOf(h.unitId, 'regen') : h.sourceId;
          this.recordHealing(caster >= 0 ? caster : h.sourceId, h.amount);
        }
        break;
      }
      case 'revive': {
        const r = e as unknown as { unitId: number; sourceId: number; hp: number };
        if (r.sourceId !== r.unitId) {
          this.add(r.sourceId, 'healed', r.hp);
          if (this.team.get(r.sourceId) === this.team.get(r.unitId)) this.recordHealing(r.sourceId, r.hp);
        }
        break;
      }
      case 'buff': {
        const b = e as unknown as { unitId: number; sourceId: number };
        this.setSrc(b.unitId, 'buff', b.sourceId);
        break;
      }
      case 'intercept': {
        const i = e as unknown as { guardId: number; saved?: number };
        if (i.saved && i.saved > 0) this.add(i.guardId, 'prevented', i.saved);
        break;
      }
      case 'status':
        this.onStatus(e as unknown as { unitId: number; sourceId: number; kind: string; value: number });
        break;
      case 'turnStart': {
        const id = (e as unknown as { unitId: number }).unitId;
        this.turns.set(id, (this.turns.get(id) ?? 0) + 1);
        const by = this.grantNext.get(id);
        if (by !== undefined) {
          this.grantNext.delete(id);
          this.grant = { unit: id, by };
        }
        break;
      }
      case 'turnEnd': {
        const id = (e as unknown as { unitId: number }).unitId;
        if (this.grant?.unit === id) this.grant = null;
        this.factors.clear();
        break;
      }
      case 'destroyed': {
        // 落として倒した：残っていた HP を、最後に当てた人の与ダメージに入れる
        const d = e as unknown as { unitId: number; cause: string };
        const by = this.lastHit.get(d.unitId);
        const left = this.hp.get(d.unitId) ?? 0;
        if (d.cause === 'fall' && by !== undefined && left > 0 && this.team.get(by) !== this.team.get(d.unitId)) {
          this.add(by, 'dealt', left);
          this.rawDealt.set(by, (this.rawDealt.get(by) ?? 0) + left);
        }
        break;
      }
    }
    // HP を引いてから damage より先に演出（反撃、目覚めなど）が届いても、被弾前の値を残す。
    for (const u of units) {
      if (u.hp >= (this.hp.get(u.id) ?? 0) || (e.unitId === u.id && (e.type === 'damage' || e.type === 'destroyed'))) this.hp.set(u.id, u.hp);
    }
  }

  private onStatus(s: { unitId: number; sourceId: number; kind: string; value: number }): void {
    switch (s.kind) {
      case 'sleep':
        // value 0・本人が出した＝眠っていて手番を飛ばした
        if (s.value === 0 && s.sourceId === s.unitId) {
          const by = this.sourceOf(s.unitId, 'sleep');
          if (by >= 0) this.denials.push({ by, enemy: s.unitId, turns: 1 });
          this.skipped.set(s.unitId, (this.skipped.get(s.unitId) ?? 0) + 1);
        } else this.setSrc(s.unitId, 'sleep', s.sourceId);
        break;
      case 'shield':
        if (s.value > 0) this.setSrc(s.unitId, 'shield', s.sourceId);
        else if (s.value < 0) {
          // 盾が肩代わりした：盾を張った人が防いだ（受ける前の HP を超えない）
          const cap = this.hp.get(s.unitId) ?? Infinity;
          this.add(this.sourceOf(s.unitId, 'shield'), 'prevented', Math.min(-s.value, cap));
        }
        break;
      case 'encore':
        this.grantNext.set(s.unitId, s.sourceId);
        break;
      case 'purge': {
        // 祓い返し：祓った毒の残り（その仲間の HP まで）は、祓った人が防いだダメージ（DECISIONS 364）
        if (s.value > 0) this.add(s.sourceId, 'prevented', s.value);
        break;
      }
      case 'freeze':
        // 凍結は移動封じも付く（DECISIONS 370）
        this.setSrc(s.unitId, 'root', s.sourceId);
        break;
      case 'regen':
      case 'snare':
      case 'root':
      case 'vuln':
      case 'ward':
      case 'poison':
      case 'burn':
      case 'mark':
        this.setSrc(s.unitId, s.kind, s.sourceId);
        break;
    }
  }

  private onDamage(d: Damage): void {
    const f = this.factors.get(d.unitId) ?? [];
    this.factors.delete(d.unitId);
    const st = this.team.get(d.sourceId);
    const tt = this.team.get(d.unitId);
    if (st === undefined || st === tt) return;
    const before = this.hp.get(d.unitId) ?? d.hpAfter + d.amount;
    const actual = Math.max(0, Math.min(d.amount, before - Math.max(0, d.hpAfter)));
    this.lastHit.set(d.unitId, d.sourceId);
    this.rawDealt.set(d.sourceId, (this.rawDealt.get(d.sourceId) ?? 0) + actual);
    // 連鎖させた味方への実績。発射者自身の使い魔・自動付与は除く。2人なら端数は先に通った人へ。
    if (actual && d.linkedBy?.length) {
      const helpers = d.linkedBy.filter((id) => id !== d.sourceId && this.team.get(id) === st);
      helpers.forEach((id, i) => {
        const share = Math.floor(actual / helpers.length) + (i < actual % helpers.length ? 1 : 0);
        this.chain.set(id, (this.chain.get(id) ?? 0) + share);
      });
    }
    // 強化の取り分：掛かった順に分ける
    const ups = f.filter((x) => x.m > 1 && x.id >= 0 && x.id !== d.sourceId);
    let own = actual;
    if (ups.length) {
      let run = actual / ups.reduce((p, x) => p * x.m, 1);
      own = run;
      for (const x of ups) {
        const share = run * (x.m - 1);
        // 敵が掛けた倍率（脆弱など）は、受け手の陣営と違う人だけが取り分を持つ
        if (this.team.get(x.id) === tt) own += share;
        else this.add(x.id, 'buff', share);
        run *= x.m;
      }
    }
    this.add(d.sourceId, 'dealt', own);
    // 軽減で防いだ分：軽減がなければ受けたはずの量 − 実際の量（受ける前の HP を超えない）
    const downs = f.filter((x) => x.m < 1 && x.m > 0 && x.id >= 0 && this.team.get(x.id) === tt);
    if (downs.length) {
      const full = d.amount / downs.reduce((p, x) => p * x.m, 1);
      let saved = Math.max(0, Math.min(full, before) - Math.min(d.amount, before));
      let run = full;
      for (const x of downs) {
        const s = Math.min(saved, run * (1 - x.m));
        this.add(x.id, 'prevented', s);
        saved -= s;
        run *= x.m;
      }
    }
  }

  /** 勝利画面用。発射者の与ダメージと、仲間の連鎖による支援を別々に称える。ティア測定の配分は変えない。 */
  performance(ids: readonly number[]): PerformanceRow[] {
    const rows = ids.map((id) => ({
      id, dealt: this.rawDealt.get(id) ?? 0, prevented: Math.round(this.rows.get(id)?.prevented ?? 0),
      chain: this.chain.get(id) ?? 0, healed: this.rawHealed.get(id) ?? 0, mvp: false,
    }));
    return withMvp(rows);
  }

  /** 戦闘の終わりにまとめる：奪った手番を HP に換算して、合計を出す */
  totals(): Map<number, ContribRow> {
    const out = new Map<number, ContribRow>();
    for (const [id, r] of this.rows) out.set(id, { ...r });
    for (const dn of this.denials) {
      const played = Math.max(1, (this.turns.get(dn.enemy) ?? 0) - (this.skipped.get(dn.enemy) ?? 0));
      const per = (this.rawDealt.get(dn.enemy) ?? 0) / played;
      let r = out.get(dn.by);
      if (!r) out.set(dn.by, (r = zero()));
      r.denied += dn.turns * per;
    }
    for (const r of out.values()) r.total = CONTRIB_KINDS.reduce((s, k) => s + r[k], 0);
    return out;
  }
}
