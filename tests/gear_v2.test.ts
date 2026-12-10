import { describe, expect, it } from 'vitest';
import { Battle, tankLink } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { BattleSetup, UnitSetup } from '../src/core/types';
import { GEAR_CAP, GEAR_MAIN, GEAR_OPT, isUniqueKey, mainCoef, optCoef } from '../src/data/gear';
import type { GearOptKey } from '../src/data/gear';
import type { TankDef, TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { arenaGear, arenaOpponents } from '../src/meta/arena';
import { GEAR_RULE, materialCount, newSave, sanitizeSave } from '../src/meta/collection';
import { dropLevel } from '../src/meta/drops';
import { baseBonus, bonusesToMods, enhanceSpent, gearBonuses, gearPower, gearRarity, gearSetMods, mainValue, optPool, optValue, rollGear } from '../src/meta/gear';
import type { GearItem } from '../src/meta/gear';

/** 装備の作り直し（DECISIONS 308） */
function setup(mine: TankId[], theirs: TankId[]): BattleSetup {
  const units: UnitSetup[] = [
    ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
    ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
  ];
  return { seed: 3, stageId: 'highland', mode: 'vsAi', units };
}
const defs = (b: Battle) => (b as unknown as { defs: TankDef[] }).defs;

describe('装備の個体（レベル・オプション・強さの点数）', () => {
  it('強さの点数 ＝ 主効果の値×係数 ＋ Σ オプションの値×係数（Lv1・強化前の値で）', () => {
    const g: GearItem = { uid: 'x', id: 'w_sword', lv: 1, q: 0.5, opts: [{ k: 'boss', q: 1 }, { k: 'far', q: 0 }] };
    const m = GEAR_MAIN.w_sword;
    const want = (m.min + (m.max - m.min) * 0.5) * mainCoef('w_sword') + GEAR_OPT.boss.max * optCoef('boss') + GEAR_OPT.far.min * optCoef('far');
    expect(gearPower(g)).toBeCloseTo(want);
    // 最高値のオプションは 10 点、主効果の最高値は 20 点
    expect(GEAR_OPT.boss.max * optCoef('boss')).toBeCloseTo(10);
    expect(m.max * mainCoef('w_sword')).toBeCloseTo(20);
    // 装備レベル・強化でレアリティは変わらない（数値は伸びる）
    const lv5: GearItem = { ...g, lv: 5, plus: 10 };
    expect(gearPower(lv5)).toBeCloseTo(gearPower(g));
    expect(gearRarity(lv5)).toBe(gearRarity(g));
    expect(mainValue({ ...g, lv: 5 })).toBeCloseTo(mainValue(g) * 1.6);
    expect(optValue(g.opts[0], 3)).toBeCloseTo(optValue(g.opts[0], 1) * 1.3);
  });

  it('オプションの数が多く値が高いほどレアリティが上がる', () => {
    const one: GearItem = { uid: 'a', id: 'hal', lv: 1, q: 1, opts: [{ k: 'spd', q: 0.2 }] };
    const three: GearItem = { uid: 'b', id: 'hal', lv: 1, q: 1, opts: [{ k: 'spd', q: 1 }, { k: 'area', q: 1 }, { k: 'killHeal', q: 1 }] };
    expect(gearRarity(one)).toBe('R');
    expect(gearRarity(three)).toBe('SSR');
  });

  it('部位ごとのくじ：防具に遠距離・爆発は出ない、武器に受ける回復量は出ない。主効果と同じ種類も出ない', () => {
    expect(optPool('a_plate').map((p) => p.k)).not.toContain('far');
    expect(optPool('a_plate').map((p) => p.k)).not.toContain('blast');
    expect(optPool('a_plate').map((p) => p.k)).not.toContain('def'); // 主効果
    expect(optPool('w_sword').map((p) => p.k)).not.toContain('healRecv');
    const rng = new Rng(5);
    for (let i = 0; i < 200; i++) {
      const g = rollGear('a_dragon', rng, `x${i}`);
      expect(new Set(g.opts.map((o) => o.k)).size).toBe(g.opts.length);
      for (const o of g.opts) expect(GEAR_OPT[o.k].w[1]).toBeGreaterThan(0);
    }
  });

  it('基礎性能は部位×装備レベル：武器は攻撃力、防具は防御力、装飾品はなし', () => {
    expect(gearBonuses({ uid: 'w', id: 'w_dagger', lv: 3, q: 0, opts: [] }).atk).toBeCloseTo(0.03 * 1.3);
    expect(gearBonuses({ uid: 'a', id: 'a_robe', lv: 2, q: 0, opts: [] }).def).toBeCloseTo(0.03 * 1.15);
    const acc = gearBonuses({ uid: 'h', id: 'hal', lv: 5, q: 0, opts: [] });
    expect(acc.atk).toBeUndefined();
    expect(acc.def).toBeUndefined();
  });

  it('3部位は足し算でまとめ、上限をかける（攻撃力 +60%・防御力と瀕死時の軽減で −60%）', () => {
    const m = bonusesToMods({ atk: 0.8, def: 0.3, lowDef: 0.4, healRecv: 0.9, blast: 0.7 });
    expect(m.firepowerMult).toBeCloseTo(1 + GEAR_CAP.atk);
    expect(m.defenseAdd).toBe(150); // 防御力 0.3 → +150（DECISIONS 386）
    expect(m.fx!.lowDef).toBeCloseTo(0.3); // 合わせて 0.6 まで
    expect(m.fx!.healRecv).toBeCloseTo(GEAR_CAP.healRecv);
    expect(m.fx!.blast).toBeCloseTo(GEAR_CAP.blast);
    const a: GearItem = { uid: '1', id: 'w_sword', lv: 1, q: 1, opts: [] };
    const b: GearItem = { uid: '2', id: 'hal', lv: 1, q: 1, opts: [{ k: 'atk', q: 1 }] };
    // 剣（基礎 3% ＋ 主効果 9%）＋ ブーツのオプションの攻撃力（5%）＝ 17%（掛け算ではない）
    expect(gearSetMods([a, b])!.firepowerMult).toBeCloseTo(1.17);
  });

  it('主効果は20種すべて別の効果（DECISIONS 312）', () => {
    const keys = Object.values(GEAR_MAIN).map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('上限のある効果は、主効果1つを育てきっても上限を超えない（約8割）・オプションは9割まで（DECISIONS 312・313・331）', () => {
    const cap = GEAR_CAP as Record<string, number>;
    for (const [id, m] of Object.entries(GEAR_MAIN)) {
      if (isUniqueKey(m.key)) continue; // 伝説の装備の固有効果は数値が固定（DECISIONS 316）
      const c = m.key === 'lowDef' ? cap.def : ['boss', 'near', 'status', 'lowAtk', 'chainDmg'].includes(m.key) ? cap.cond : cap[m.key];
      expect(c, m.key).toBeDefined();
      // Lv5・+10。攻撃力・防御力は部位の基礎性能も同じ効果なので込みで数える（DECISIONS 313）
      const g = { uid: 'x', id: id as GearItem['id'], lv: 5, q: 1, opts: [] };
      const b = baseBonus(g, 10);
      const v = mainValue(g, 10) + (b && b.k === m.key ? b.v : 0);
      // 受ける風・フックの消費の軽減は上限（0.85）で止まる
      expect(v, m.key).toBeLessThanOrEqual(c * (m.key === 'wind' || m.key === 'hookCost' ? 1 : 0.86));
      // 条件の上乗せはいくつもの種類で分け合う上限なので、1つで8割には届かなくてよい（DECISIONS 333）
      if (c !== cap.cond) expect(v, m.key).toBeGreaterThanOrEqual(c * 0.7);
    }
    for (const k of Object.keys(GEAR_OPT)) {
      const c = k === 'lowDef' ? cap.def : ['boss', 'near', 'status', 'lowAtk', 'chainDmg'].includes(k) ? cap.cond : cap[k];
      if (c !== undefined) expect(optValue({ k: k as GearOptKey, q: 1 }, 5, 10), k).toBeLessThanOrEqual(c * 0.9);
    }
  });
});

describe('戦闘の新しい効果', () => {
  it('ボス特攻・状態異常特攻・瀕死時の攻撃力：合計して上限（+100%）まで', () => {
    const b = new Battle(setup(['storm'], ['guardian']));
    const [me, foe] = b.tanks;
    const wh = WEAPONS.normal.warhead;
    const hit = () => b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh)!.damage;
    const base = hit();
    defs(b)[0] = { ...b.defOf(me), gearFx: { status: 0.2 } };
    expect(hit()).toBe(base); // 状態異常が無ければ上乗せしない
    foe.poison = { turns: 2, damage: 5, sourceId: me.id };
    expect(hit()).toBeCloseTo(base * 1.2, -1);
    defs(b)[0] = { ...b.defOf(me), gearFx: { status: 0.4, boss: 0.4, lowAtk: 0.4 } };
    defs(b)[1] = { ...b.defOf(foe), boss: true };
    me.hp = Math.floor(me.maxHp * 0.2);
    expect(hit()).toBeCloseTo(base * (1 + GEAR_CAP.cond), -1);
  });

  it('瀕死時の被ダメージ軽減は HP 30% 以下のときだけ', () => {
    const b = new Battle(setup(['storm'], ['guardian']));
    const [me, foe] = b.tanks;
    const wh = WEAPONS.normal.warhead;
    const hit = () => b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh)!.damage;
    const base = hit();
    defs(b)[1] = { ...b.defOf(foe), gearFx: { lowDef: 0.2 } };
    expect(hit()).toBe(base);
    foe.hp = Math.floor(foe.maxHp * 0.25);
    expect(hit()).toBeCloseTo(base * 0.8, -1);
  });

  it('近距離・連鎖時ダメージは弾の情報で、遠距離は距離ボーナスの伸びを大きくする', () => {
    const b = new Battle(setup(['storm'], ['guardian']));
    const [me, foe] = b.tanks;
    const wh = WEAPONS.normal.warhead;
    defs(b)[0] = { ...b.defOf(me), gearFx: { near: 0.1, chainDmg: 0.2, far: 1 } };
    const base = b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh)!.damage;
    expect(b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh, undefined, { dist: 100 })!.damage).toBeCloseTo(base * 1.1, -1);
    expect(b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh, undefined, { dist: 500 })!.damage).toBe(base);
    expect(b.hitFor(me, foe, foe.x, foe.y - 10, foe.id, wh, undefined, { linked: true })!.damage).toBeCloseTo(base * 1.2, -1);
    const p = { ownerId: me.id, ox: 0, oy: 0 } as unknown as Parameters<Battle['rangeBonusOf']>[0];
    const plain = new Battle(setup(['storm'], ['guardian']));
    const rb0 = plain.rangeBonusOf(p, 600, 0);
    expect(rb0).toBeGreaterThan(1);
    expect(b.rangeBonusOf(p, 600, 0) - 1).toBeCloseTo((rb0 - 1) * 2);
    expect(b.rangeBonusOf(p, 100, 0)).toBe(1);
  });

  it('爆発範囲・スキル範囲は、その個体のわざの半径を広げる', () => {
    const s = setup(['vulcan'], ['guardian']);
    s.units[0].gearMods = { fx: { blast: 0.2, area: 0.2 } };
    const b = new Battle(s);
    const plain = new Battle(setup(['vulcan'], ['guardian']));
    for (const wid of b.defOf(b.tanks[0]).weapons) {
      const r0 = plain.weaponFor(plain.tanks[0], wid).warhead.blastRadius;
      expect(b.weaponFor(b.tanks[0], wid).warhead.blastRadius).toBe(Math.round(r0 * 1.2));
    }
  });

  it('連鎖効果の増幅：自分を通った弾に乗せる連鎖の量が増える', () => {
    const b = new Battle(setup(['guardian'], ['storm']));
    const t = b.tanks[0];
    const l0 = tankLink(t, b.defOf(t))!;
    const l1 = tankLink(t, { ...b.defOf(t), gearFx: { chainPow: 0.1 } })!;
    expect(l1.value).toBeCloseTo(l0.value * 1.1);
  });

  it('継続ダメージ・受ける回復量・撃破時の回復（1回の行動で1回）', () => {
    const b = new Battle(setup(['storm'], ['guardian']));
    const [me] = b.tanks;
    defs(b)[0] = { ...b.defOf(me), gearFx: { dot: 0.5, healRecv: 0.2, killHeal: 0.05 } };
    expect(b.dotMult(me)).toBeCloseTo(1.5);
    const priv = b as unknown as { healUnit(t: unknown, s: unknown, a: number): void; onKill(o: unknown): void };
    me.hp = 100;
    priv.healUnit(me, me, 100);
    expect(me.hp).toBe(220);
    me.hp = 100;
    priv.onKill(me);
    const once = me.hp;
    expect(once).toBe(100 + Math.round(me.maxHp * 0.05 * 1.2));
    priv.onKill(me);
    expect(me.hp).toBe(once);
  });
});

describe('保存データ・入手・対戦', () => {
  it('古い装備はリセット：強化に使った素材は全部戻り、リーダーにはじめの装備3つ。2回目の読み込みではリセットしない', () => {
    const raw = {
      coins: 0, gems: 0, materials: { stone: 2 },
      units: [{ uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} }],
      gear: [{ uid: 'g1', id: 'hal', q: 0.5, subs: [], plus: 7 }, { uid: 'g2', id: 'rei', q: 0.9, subs: [] }],
      team: [{ tank: 'storm', unit: 'u1', gear: 'g2' }],
    };
    const s = sanitizeSave(raw);
    const spent = enhanceSpent(7);
    expect(materialCount(s, 'stone')).toBe(2 + spent.stone);
    expect(materialCount(s, 'gem')).toBe(spent.gem);
    expect(s.gearRule).toBe(GEAR_RULE);
    expect(s.gear.map((g) => g.id).sort()).toEqual(['a_leather', 'hal', 'w_sword']);
    for (const g of s.gear) expect(gearRarity(g)).toBe('R');
    const t = s.team[0];
    expect([t.weapon, t.armor, t.gear].every((u) => s.gear.some((g) => g.uid === u))).toBe(true);
    // 新しい形の保存データは、そのまま読み戻す
    const again = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(again.gear).toEqual(s.gear);
    expect(materialCount(again, 'stone')).toBe(materialCount(s, 'stone'));
    expect(sanitizeSave(JSON.parse(JSON.stringify(newSave()))).gear).toEqual(newSave().gear);
  });

  it('落ちる装備のレベルは遊ぶ所で決まる', () => {
    expect(dropLevel({ difficulty: 'normal', story: { stageId: '1-1' } })).toBe(1);
    expect(dropLevel({ difficulty: 'normal', expeditionDepth: 5 })).toBe(3);
    expect(dropLevel({ difficulty: 'normal', expeditionDepth: 9 }, true)).toBe(5);
    expect(dropLevel({ difficulty: 'hard', event: { tier: 0 } })).toBe(2);
    expect(dropLevel({ difficulty: 'hard' })).toBe(3);
  });

  it('対戦の相手は3部位の装備を持ち、ランクが高いほど装備レベルが高い', () => {
    const s = newSave();
    for (const o of arenaOpponents(s)) for (const h of o.heroes) expect(h.gear).toHaveLength(3);
    const lo = arenaGear(new Rng(1), 0, 1);
    const hi = arenaGear(new Rng(1), 5, 1);
    expect(lo[0].lv).toBe(1);
    expect(hi[0].lv).toBe(5);
    expect(lo.map((g) => g.id).length).toBe(3);
  });
});
