import { slowRate } from '../src/data/turns';
import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { readySkill } from './skillSetup';
import type { BattleSetup, TankState } from '../src/core/types';
import { TANKS } from '../src/data/tanks';
import type { TankId } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { AI_PROFILES, planAiAction, searchShots, ShotSearch } from '../src/ai/ai';
import { planSwordStep } from '../src/ai/swordAi';
import { Rng } from '../src/core/rng';
import { AiController } from '../src/ui/aiController';
import type { WeaponId } from '../src/data/weapons';

/** キャラ固有スキル（docs/CHARACTER_PLAN.md・DECISIONS 122） */
function setup(mine: TankId[], theirs: TankId[], seed = 3): BattleSetup {
  return {
    seed, stageId: 'highland', mode: 'vsAi',
    units: [
      ...mine.map((tankId, i) => ({ tankId, team: 0, controller: 'human' as const, name: `P${i}` })),
      ...theirs.map((tankId, i) => ({ tankId, team: 1, controller: 'ai' as const, difficulty: 'normal' as const, name: `E${i}` })),
    ],
  };
}
function place(b: Battle, id: number, x: number) {
  const t = b.tanks[id];
  t.x = x;
  let y = b.terrain.firstSolidBelow(x, 0);
  while (y >= 0) {
    let thick = 0;
    while (thick < 24 && b.terrain.isSolid(x, y + thick)) thick++;
    if (thick >= 24) break;
    y = b.terrain.firstSolidBelow(x, y + thick);
  }
  t.y = y;
  t.grounded = true;
}
type Internal = {
  resolveImpact: (p: object, c: object) => void;
  chargeContact: (t: TankState) => void;
  startTurn: (f: boolean) => void;
  activeId: number;
  phase: string;
};
const I = (b: Battle) => b as unknown as Internal;
function detonate(b: Battle, ownerId: number, weapon: WeaponId, x: number, y: number, tankId?: number) {
  I(b).resolveImpact({ id: 999, ownerId, weaponId: weapon, generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: WEAPONS[weapon].warhead, alive: true },
    tankId !== undefined ? { kind: 'tank', x, y, tankId } : { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
}
/** 指定のユニットの手番にする（ターン制） */
function turnOf(b: Battle, t: TankState) {
  for (const o of b.tanks) o.nextTime = o.id === t.id ? -1000 : 10_000;
  I(b).activeId = -1;
  I(b).startTurn(false);
}

/** 跳び掛かり（DECISIONS 287）：敵を目の前（70）に置いて低く跳び掛かる */
function pounceAt(b: Battle, me: TankState, foe: TankState) {
  foe.x = me.x + 70 * me.facing;
  foe.y = me.y;
  foe.grounded = true;
  b.apply({ type: 'weapon', weaponId: 'stab' });
  b.apply({ type: 'aim', angle: 20 });
  b.apply({ type: 'power', power: 60 });
  b.apply({ type: 'fire' });
  for (let i = 0; i < 180; i++) b.step();
}

describe('キャラ固有スキル', () => {
  it('名前は個人名、二つ名は epithet。移籍した3体の職業', () => {
    expect(TANKS.abyss_knight.name).toBe('ヴァルゼス');
    expect(TANKS.abyss_knight.epithet).toBe('深淵の黒騎士');
    expect(TANKS.storm_dragoon.base).toBe('storm');
    expect(TANKS.star_princess.base).toBe('vulcan');
    expect(TANKS.hood_sword.base).toBe('phantom');
  });

  it('カイエン：特攻の炎上は背水に置き換えた（DECISIONS 388）', () => {
    const b = new Battle(setup(['crimson_sword'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    place(b, 1, 600);
    me.x = foe.x; me.y = foe.y; me.grounded = false;
    me.charging = []; me.chargeWeapon = 'leap';
    I(b).chargeContact(me);
    expect(foe.hp).toBeLessThan(foe.maxHp);
    expect(foe.poison?.burn).toBeFalsy();
  });

  it('ガルド：竜爪の大地割りは着地で前の地面を割る', () => {
    const b = new Battle(setup(['dragonblood'], ['orc_warrior']));
    const me = b.tanks[0];
    place(b, 0, 400);
    me.facing = 1;
    const x = me.x + 48;
    const solidBefore = b.terrain.isSolid(x, me.y + 4);
    me.charging = []; me.chargeWeapon = 'dragon_leap';
    I(b).chargeContact(me);
    expect(solidBefore).toBe(true);
    expect(b.terrain.isSolid(x, me.y + 4)).toBe(false);
  });

  it('ノクト：影縫いの矢で次の手番に歩けず、跳べない', () => {
    const b = new Battle(setup(['shadow_hunter'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    detonate(b, me.id, 'root_arrow', foe.x, foe.y - 10, foe.id);
    expect(foe.rooted).toBe(true);
    turnOf(b, foe);
    expect(foe.moveUsed).toBe(b.defOf(foe).moveRange);
    expect(b.apply({ type: 'jump' })).toBe(false);
  });

  it('ジーク・セレネ：雷が複数の敵へ連鎖する（雷槍2体・月雷3体）', () => {
    const b = new Battle(setup(['moon_witch'], ['orc_warrior', 'orc_warrior', 'orc_warrior']));
    const [me, a, c, d] = b.tanks;
    place(b, 1, 500); place(b, 2, 560); place(b, 3, 620);
    expect(b.chainTargets(me, a.x, a.y - 8, WEAPONS.moon_thunder.warhead)).toHaveLength(3);
    expect(b.chainTargets(me, a.x, a.y - 8, WEAPONS.thunder_spear.warhead)).toHaveLength(2);
    expect(b.chainTargets(me, a.x, a.y - 8, WEAPONS.thunder.warhead)).toHaveLength(1);
    void c; void d;
  });

  it('フリージア：凍った敵は次に受ける一撃が1.3倍（1回で消える）', () => {
    const b = new Battle(setup(['frost_witch', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    const base = b.hitFor(ally, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage;
    detonate(b, me.id, 'frost_bolt', foe.x, foe.y - 10, foe.id);
    expect(foe.vuln).toBeCloseTo(0.3);
    expect(Math.abs(b.hitFor(ally, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage - base * 1.3)).toBeLessThanOrEqual(1);
    detonate(b, ally.id, 'normal', foe.x, foe.y - 10, foe.id);
    expect(foe.vuln).toBeUndefined();
  });

  it('セレネ：月の満ち欠け（手番ごとに攻撃が上がり、大技の次の手番で戻る）', () => {
    const b = new Battle(setup(['moon_witch'], ['orc_warrior']));
    const me = b.tanks[0];
    const f0 = (b.defOf(me).firepower);
    turnOf(b, me);
    const p1 = b.firepowerOf(me);
    turnOf(b, me);
    const p2 = b.firepowerOf(me);
    turnOf(b, me);
    expect(b.firepowerOf(me)).toBeCloseTo(p2); // 最大で止まる
    expect(p2).toBeGreaterThan(p1);
    me.moonReset = true;
    turnOf(b, me);
    expect(b.firepowerOf(me)).toBeCloseTo(f0);
  });

  it('ミアズマ：毒の敵は仲間から受けるダメージ +15%', () => {
    const b = new Battle(setup(['smoke_alchemist', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    const base = b.hitFor(ally, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage;
    foe.poison = { turns: 3, damage: 50, sourceId: me.id };
    expect(Math.abs(b.hitFor(ally, foe, foe.x, foe.y - 10, foe.id, WEAPONS.normal.warhead)!.damage - base * 1.15)).toBeLessThanOrEqual(1);
  });

  it('グレイヴ：貫通弾が5体まで貫く', () => {
    const b = new Battle(setup(['iron_gunner'], ['orc_warrior']));
    expect(b.env().tanks[0].pierceMaxAdd).toBe(2);
  });

  it('ミャオ：跳び掛かり（一撃）が当たった敵にスロウ（DECISIONS 287）', () => {
    const b = new Battle(setup(['cat_blades'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.facing = 1; foe.facing = -1;
    turnOf(b, me);
    pounceAt(b, me, foe);
    expect(b.eventLog.filter((e) => e.type === 'damage' && e.unitId === foe.id)).toHaveLength(1);
    expect(foe.slow?.rate ?? 0).toBeGreaterThan(0);
  });

  it('シェイド：跳び掛かりが当たった敵に毒（DECISIONS 287）', () => {
    const b = new Battle(setup(['shadow_assassin'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.facing = 1; foe.facing = -1;
    turnOf(b, me);
    pounceAt(b, me, foe);
    expect(foe.poison?.turns).toBe(3);
  });

  it('ピコ：跳び掛かりが当たった敵に弱点の印（DECISIONS 287）', () => {
    const b = new Battle(setup(['acrobat'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.facing = 1; foe.facing = -1;
    turnOf(b, me);
    // 跳び掛かると手番が終わる（DECISIONS 427）。テストでは敵の手番が遠いので、次のピコの手番で印が消える前に見る
    let marked = false;
    foe.x = me.x + 70 * me.facing; foe.y = me.y; foe.grounded = true;
    b.apply({ type: 'weapon', weaponId: 'stab' });
    b.apply({ type: 'aim', angle: 20 });
    b.apply({ type: 'power', power: 60 });
    b.apply({ type: 'fire' });
    for (let i = 0; i < 180 && !marked; i++) { b.step(); marked = foe.mark?.sourceId === me.id; }
    expect(marked).toBe(true);
  });

  it('シェイド：影分身は敵の一撃を1回だけ無効に／弱った敵に背中から跳び掛かると一撃', () => {
    const b = new Battle(setup(['shadow_assassin'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.decoy = true;
    const hp = me.hp;
    detonate(b, foe.id, 'normal', me.x, me.y - 10, me.id);
    expect(me.hp).toBe(hp);
    expect(me.decoy).toBe(false);
    // 暗殺
    me.facing = 1; foe.facing = 1; // 敵は背を向けている
    foe.hp = Math.floor(foe.maxHp * 0.25);
    turnOf(b, me);
    pounceAt(b, me, foe);
    expect(foe.alive).toBe(false);
  });

  it('シェイド：影走り＝向き合っていても背中から当たる扱い（DECISIONS 314）', () => {
    const b = new Battle(setup(['shadow_assassin'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.facing = 1; foe.facing = -1; // 向き合っている
    foe.hp = Math.floor(foe.maxHp * 0.3);
    turnOf(b, me);
    pounceAt(b, me, foe);
    expect(foe.alive).toBe(false);
  });

  it('ルージュ：跳び掛かり（一撃）が当たった敵を吹き飛ばす（DECISIONS 287）', () => {
    const b = new Battle(setup(['hood_sword'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    me.facing = 1; foe.facing = -1;
    turnOf(b, me);
    const fx0 = me.x + 70;
    pounceAt(b, me, foe);
    expect(b.eventLog.some((e) => e.type === 'damage' && e.unitId === foe.id)).toBe(true);
    for (let i = 0; i < 240; i++) b.step();
    expect(foe.x).toBeGreaterThan(fx0 + 15);
  });

  it('サクヤ：桜吹雪の祝福で毒・移動封じ・眠りを祓う', () => {
    const b = new Battle(setup(['sakura_miko', 'storm'], ['orc_warrior']));
    const [me, ally] = b.tanks;
    place(b, 1, me.x + 20);
    ally.poison = { turns: 3, damage: 50, sourceId: 2 };
    ally.rooted = true;
    detonate(b, me.id, 'sakura_bless', ally.x, ally.y - 4);
    expect(ally.poison).toBeUndefined();
    expect(ally.rooted).toBe(false);
  });

  it('エルド：HPが半分以下の仲間への回復は1.15倍', () => {
    const b = new Battle(setup(['twilight_priest', 'storm'], ['orc_warrior']));
    const [me, ally] = b.tanks;
    place(b, 1, me.x + 20);
    ally.hp = 300;
    detonate(b, me.id, 'repair', ally.x, ally.y - 4);
    expect(ally.hp).toBe(300 + Math.round(WEAPONS.repair.warhead.heal!.amount * 1.15));
  });

  it('エルド：祈りの鐘はエルドだけ攻撃 1.2倍・早める量 20（ほかのキャラの鼓舞の歌は 1.3倍のまま。DECISIONS 293）', () => {
    const b = new Battle(setup(['twilight_priest', 'time_alchemist'], ['orc_warrior']));
    expect(b.unitW[0].rally?.warhead.buff).toMatchObject({ attack: 1.2, haste: 20 });
    expect(b.unitW[1].rally?.warhead.buff?.attack ?? WEAPONS.rally.warhead.buff!.attack).toBe(1.3);
  });

  it('フローラ：眠りの花粉で敵は次の手番を飛ばす（攻撃で起きる）／回復した仲間に花の再生', () => {
    const b = new Battle(setup(['flower_fairy', 'storm'], ['orc_warrior', 'orc_warrior']));
    const [me, ally, foe, foe2] = b.tanks;
    detonate(b, me.id, 'sleep_pollen', foe.x, foe.y - 10, foe.id);
    expect(foe.asleep).toBe(true);
    turnOf(b, foe);
    b.step();
    expect(b.phase).not.toBe('aiming');
    // 攻撃を受けると起きる
    detonate(b, me.id, 'sleep_pollen', foe2.x, foe2.y - 10, foe2.id);
    expect(foe2.asleep).toBe(true);
    detonate(b, ally.id, 'normal', foe2.x, foe2.y - 10, foe2.id);
    expect(foe2.asleep).toBe(false);
    // 花の再生
    place(b, 1, me.x + 20);
    ally.hp = 300;
    detonate(b, me.id, 'repair', ally.x, ally.y - 4);
    expect(ally.regenBuff?.turns).toBe(3);
  });

  it('セラフィナ：盾の肩代わり範囲が2倍', () => {
    expect(TANKS.seraph_knight.intercept).toBe(110);
    expect(TANKS.seraph_knight.interceptHeal).toBeCloseTo(0.08);
  });

  it('ジーク：跳んで着地すると周りの敵に衝撃ダメージ', () => {
    const b = new Battle(setup(['storm_dragoon'], ['orc_warrior']));
    const [me, foe] = b.tanks;
    place(b, 0, 400); place(b, 1, 430);
    turnOf(b, me);
    expect(b.apply({ type: 'jump' })).toBe(true);
    for (let i = 0; i < 600 && !me.grounded; i++) b.step();
    for (let i = 0; i < 600 && me.shockArmed; i++) b.step();
    expect(foe.hp).toBeLessThan(foe.maxHp);
  });

  // ── 新キャラ9体（第7版の絵） ──
  it('ルナリア：歩かずに放つと頭の判定が広がる', () => {
    const b = new Battle(setup(['moon_huntress'], ['orc_warrior']));
    const me = b.tanks[0];
    me.moveUsed = 0;
    const still = b.hitTableFor(me).weakPointPadding;
    me.moveUsed = 20;
    expect(still).toBeGreaterThan(b.hitTableFor(me).weakPointPadding);
    expect(WEAPONS.moon_triple.volley?.count).toBe(3);
  });

  it('ボルカ：爆薬樽を置き、爆風に巻き込むと大爆発する', () => {
    const b = new Battle(setup(['powder_alchemist', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    detonate(b, me.id, 'powder_keg', foe.x + 10, foe.y);
    expect(b.kegs).toHaveLength(1);
    expect(foe.hp).toBe(foe.maxHp);
    detonate(b, ally.id, 'normal', foe.x + 30, foe.y - 6);
    expect(b.kegs).toHaveLength(0);
    expect(b.eventLog.some((e) => e.type === 'keg' && e.state === 'blown')).toBe(true);
    expect(foe.hp).toBeLessThan(foe.maxHp - 150);
  });

  it('ボルカ：自分か味方が起爆した樽だけ、敵が起爆したときの1.5倍', () => {
    function blast(source: number) {
      const b = new Battle(setup(['powder_alchemist', 'storm'], ['orc_warrior', 'storm']));
      const foe = b.tanks[2];
      detonate(b, 0, 'powder_keg', foe.x + 10, foe.y);
      b.drainEvents();
      detonate(b, source, 'normal', foe.x + 36, foe.y - 6);
      const hits = b.drainEvents().filter(e => e.type === 'damage' && e.sourceId === 0 && e.unitId === foe.id);
      const first = hits[0];
      if (first?.type !== 'damage') throw new Error('爆薬樽が当たらなかった');
      return first.amount;
    }
    const enemy = blast(3);
    expect(blast(1) / enemy).toBeCloseTo(1.5, 2);
    expect(blast(0) / enemy).toBeCloseTo(1.5, 2);
  });

  it('ボルカ：起爆されなかった樽は、置いた本人の次の手番の始めに自分で爆発する（DECISIONS 266）', () => {
    const b = new Battle(setup(['powder_alchemist', 'storm'], ['orc_warrior']));
    const [me, , foe] = b.tanks;
    detonate(b, me.id, 'powder_keg', foe.x + 10, foe.y);
    expect(b.kegs).toHaveLength(1);
    turnOf(b, me);
    expect(b.kegs).toHaveLength(0);
    expect(foe.hp).toBeLessThan(foe.maxHp - 150);
  });

  it('クロノア：時の砂で仲間の手番が早まり、敵は遅れる。強化薬は3回', () => {
    const b = new Battle(setup(['time_alchemist', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    place(b, 1, 500); place(b, 2, 520);
    ally.nextTime = me.nextTime + 300;
    const a0 = ally.nextTime;
    const f0 = foe.nextTime;
    detonate(b, me.id, 'time_sand', 510, ally.y - 10);
    expect(ally.nextTime).toBe(a0 - 120);
    // 敵はスロウ（今のゲージの残りが遅く溜まる。DECISIONS 261）
    expect(foe.slow?.rate).toBeCloseTo(slowRate(80));
    expect(foe.nextTime).toBeGreaterThanOrEqual(f0);
    place(b, 1, me.x + 20);
    detonate(b, me.id, 'rally', ally.x, ally.y - 4);
    expect(ally.buff?.actions).toBe(3);
  });

  it('アウレリア：黄金錬成で動けず次の一撃1.5倍／弱点の印が2回効く', () => {
    const b = new Battle(setup(['gold_alchemist', 'storm'], ['orc_warrior']));
    const [me, ally, foe] = b.tanks;
    detonate(b, me.id, 'gold_flask', foe.x, foe.y - 10, foe.id);
    expect(foe.rooted).toBe(true);
    expect(foe.vuln).toBeCloseTo(0.5);
    expect(foe.mark?.uses).toBe(2);
    detonate(b, ally.id, 'normal', foe.x, foe.y - 10, foe.id);
    expect(foe.mark?.uses).toBe(1);
    detonate(b, ally.id, 'normal', foe.x, foe.y - 10, foe.id);
    expect(foe.mark).toBeUndefined();
  });

  it('リリィ・ザミエル・カノン：連射3発／跳弾4回／大砲の反動・爆風に強い', () => {
    expect(WEAPONS.triple_shot.volley?.count).toBe(3);
    expect(WEAPONS.ricochet.bounce?.count).toBe(4);
    expect(TANKS.cannon_princess.blastTakenMult).toBeCloseTo(0.7);
    expect(TANKS.magic_marksman.aimAssistDeg).toBe(3);
    const b = new Battle(setup(['cannon_princess'], ['orc_warrior']));
    const me = b.tanks[0];
    turnOf(b, me);
    me.facing = 1;
    readySkill(me, 'cannon');
    expect(b.apply({ type: 'weapon', weaponId: 'cannon' })).toBe(true);
    b.apply({ type: 'fire' });
    expect(me.grounded).toBe(false);
    expect(me.vx).toBeLessThan(0);
  });

  it('ピコ：フックで着いた直後の刺突は1.3倍', () => {
    const mk = (ready: boolean) => {
      const b = new Battle(setup(['acrobat'], ['guardian']));
      const [me, foe] = b.tanks;
      place(b, 0, 400); place(b, 1, 412);
      me.facing = 1; foe.facing = -1;
      turnOf(b, me);
      me.hookStrikeReady = ready;
      b.apply({ type: 'weapon', weaponId: 'stab' });
      b.apply({ type: 'fire' });
      return foe.maxHp - foe.hp;
    };
    const plain = mk(false);
    const strike = mk(true);
    expect(Math.abs(strike - plain * 1.3)).toBeLessThanOrEqual(1);
  });

  it('エルシア：倒れた仲間を1戦に1回起こす（落下は不可）', () => {
    const b = new Battle(setup(['saint', 'storm'], ['orc_warrior']));
    const [me, ally] = b.tanks;
    ally.hp = 0; ally.alive = false; ally.deathCause = 'hp';
    turnOf(b, me);
    b.apply({ type: 'weapon', weaponId: 'revive' });
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(ally.alive).toBe(true);
    expect(ally.hp).toBe(Math.round(ally.maxHp * 0.3));
    ally.hp = 0; ally.alive = false; ally.deathCause = 'hp';
    expect(b.apply({ type: 'fire' })).toBe(false);
  });

  it('敵のエルシアは復活の祈りを使えない（敵は基本起き上がらない。DECISIONS 670）', () => {
    const b = new Battle(setup(['storm'], ['saint', 'orc_warrior']));
    const [, foeSaint, foeAlly] = b.tanks;
    expect(foeSaint.team).not.toBe(b.tanks[0].team);
    foeAlly.hp = 0; foeAlly.alive = false; foeAlly.deathCause = 'hp';
    turnOf(b, foeSaint);
    expect(b.canRevive(foeSaint)).toBe(false);
    expect(b.usable(foeSaint, 'revive')).toBe(false);
    b.apply({ type: 'weapon', weaponId: 'revive' });
    b.apply({ type: 'fire' });
    expect(foeAlly.alive).toBe(false);
    // 癒しの祈り（回復）は今まで通り使える
    readySkill(foeSaint, 'repair');
    expect(b.usable(foeSaint, 'repair')).toBe(true);
    // 味方のエルシアは今まで通り
    const p = new Battle(setup(['saint', 'storm'], ['orc_warrior']));
    const [mine, ally] = p.tanks;
    ally.hp = 0; ally.alive = false; ally.deathCause = 'hp';
    turnOf(p, mine);
    expect(p.canRevive(mine)).toBe(true);
    expect(p.usable(mine, 'revive')).toBe(true);
  });

  // ── ガチャのハズレ枠（R）4体 ──
  it('ハズレ枠は R で、限定ではない。素の性能は基本職より低い', () => {
    for (const id of ['rookie_guard', 'gambler', 'apprentice_mage', 'porter'] as const) {
      expect(TANKS[id].rarity).toBe('R');
      expect(TANKS[id].limited).toBe(false);
    }
    expect(TANKS.rookie_guard.maxHp).toBeLessThan(TANKS.guardian.maxHp);
    expect(TANKS.apprentice_mage.firepower).toBeLessThan(TANKS.vulcan.firepower);
  });

  it('トト：倒れるとその場で大爆発し、近くの敵を巻き込む', () => {
    const b = new Battle(setup(['rookie_guard', 'storm'], ['orc_warrior']));
    const [me, , foe] = b.tanks;
    place(b, 0, 500);
    foe.x = me.x + 30;
    foe.y = me.y;
    me.hp = 5;
    detonate(b, foe.id, 'normal', me.x, me.y - 10, me.id);
    expect(me.alive).toBe(false);
    expect(foe.hp).toBeLessThan(foe.maxHp - 150);
  });

  it('ラッキ：サイコロの目でダメージが変わる（決定論的）', () => {
    const faces = new Set<number>();
    for (let seed = 1; seed < 40; seed++) {
      const b = new Battle(setup(['gambler'], ['orc_warrior'], seed));
      const me = b.tanks[0];
      turnOf(b, me);
      b.apply({ type: 'weapon', weaponId: 'dice_shot' });
      b.apply({ type: 'fire' });
      const e = b.eventLog.find((x) => x.type === 'status' && x.kind === 'dice');
      if (e && e.type === 'status') faces.add(e.value);
    }
    expect(faces.size).toBeGreaterThanOrEqual(5);
  });

  it('ポム：撃たずに手番を終えると溜まり、攻撃が上がる（撃つと戻る）', () => {
    const b = new Battle(setup(['apprentice_mage'], ['orc_warrior']));
    const me = b.tanks[0];
    turnOf(b, me);
    const f0 = b.firepowerOf(me);
    b.apply({ type: 'endTurn' });
    for (let i = 0; i < 200 && me.charge === undefined; i++) b.step();
    expect(me.charge).toBe(1);
    expect(b.firepowerOf(me)).toBeCloseTo(f0 * 2);
  });

  it('ゴンザ：そばの仲間を投げて、着いた所へ運ぶ（そばにいなければ使えない）', () => {
    const b = new Battle(setup(['porter', 'phantom'], ['orc_warrior']));
    const [me, ally] = b.tanks;
    place(b, 0, 300); place(b, 1, 320);
    turnOf(b, me);
    me.facing = 1;
    readySkill(me, 'ally_throw');
    expect(b.apply({ type: 'weapon', weaponId: 'ally_throw' })).toBe(true);
    b.apply({ type: 'aim', angle: 45 });
    b.apply({ type: 'power', power: 70 });
    expect(b.apply({ type: 'fire' })).toBe(true);
    for (let i = 0; i < 2000 && b.projectiles.length; i++) b.step();
    expect(ally.x).toBeGreaterThan(400);
    // 仲間が遠いと使えない
    const b2 = new Battle(setup(['porter', 'phantom'], ['orc_warrior']));
    place(b2, 0, 300); place(b2, 1, 500);
    turnOf(b2, b2.tanks[0]);
    readySkill(b2.tanks[0], 'ally_throw');
    expect(b2.apply({ type: 'weapon', weaponId: 'ally_throw' })).toBe(true);
    expect(b2.apply({ type: 'fire' })).toBe(false);
  });

  describe('AI が固有スキルを使う（DECISIONS 128）', () => {
    it('爆薬樽：敵のそばに置く価値を見て、通常弾より樽を選ぶことがある・置いた樽を巻き込む射撃を高く見る', () => {
      const b = new Battle(setup(['powder_alchemist'], ['orc_warrior'], 5));
      const [me, foe] = b.tanks;
      place(b, 0, 300); place(b, 1, 600);
      turnOf(b, me);
      const plan = planAiAction(b, me.id, 'hard', new Rng(1), false);
      expect(plan.shot?.weaponId).toBe('powder_keg');
      // 樽を敵の足元に置くと、その近くへの通常弾の見込みダメージに樽の大爆発が加わる
      b.kegs.push({ id: 1, x: foe.x + 8, y: foe.y, ownerId: me.id, blast: WEAPONS.powder_keg.warhead.keg! });
      const after = planAiAction(b, me.id, 'hard', new Rng(2), false);
      expect(after.shot?.weaponId).not.toBe('powder_keg'); // もう樽がある所には置かない
      // 置いた樽を巻き込む通常弾の見込み：樽なしより大きい
      const n0 = new ShotSearch(b, me.id, 'hard', new Rng(3), ['normal']);
      b.kegs.length = 0;
      while (!n0.done) n0.run(1000);
      b.kegs.push({ id: 1, x: foe.x + 8, y: foe.y, ownerId: me.id, blast: WEAPONS.powder_keg.warhead.keg! });
      const n1 = new ShotSearch(b, me.id, 'hard', new Rng(3), ['normal']);
      while (!n1.done) n1.run(1000);
      expect(n1.result!.expectedDamage).toBeGreaterThan(n0.result!.expectedDamage + 100);
    });

    it('仲間投げ：近くの騎士を敵のそばへ投げ込む', () => {
      const b = new Battle(setup(['porter', 'guardian'], ['orc_warrior'], 5));
      const [me] = b.tanks;
      place(b, 0, 260); place(b, 1, 300); place(b, 2, 700);
      turnOf(b, me);
      readySkill(me, 'ally_throw');
      const plan = planAiAction(b, me.id, 'hard', new Rng(1), false);
      expect(plan.shot?.weaponId).toBe('ally_throw');
    });

    it('時の砂：仲間を巻き込める所へ撒く価値がある', () => {
      const b = new Battle(setup(['time_alchemist', 'vulcan', 'vulcan'], ['orc_warrior'], 5));
      const [me] = b.tanks;
      place(b, 0, 300); place(b, 1, 420); place(b, 2, 450); place(b, 3, 900);
      turnOf(b, me);
      readySkill(me, 'time_sand');
      const plan = planAiAction(b, me.id, 'hard', new Rng(1), false);
      expect(plan.shot).not.toBeNull();
      // 号令も正しく見積もるようになり、固まった魔法使い2人を強化する手も選ばれうる（DECISIONS 259）
      expect(['time_sand', 'normal', 'rally']).toContain(plan.shot!.weaponId);
      const ts = searchShots(b, me, AI_PROFILES.hard, new Rng(1)).find((c) => c.weaponId === 'time_sand');
      expect(ts?.score ?? 0).toBeGreaterThan(0);
    });

    it('聖女エルシア（AI）：倒れた仲間がいれば手番の初めに復活の祈りを使う', () => {
      const b = new Battle({ ...setup(['saint', 'vulcan'], ['orc_warrior'], 5), units: setup(['saint', 'vulcan'], ['orc_warrior'], 5).units.map((u) => ({ ...u, controller: 'ai' as const, difficulty: 'hard' as const })) });
      const [me, ally] = b.tanks;
      place(b, 0, 300); place(b, 1, 360); place(b, 2, 800);
      ally.hp = 0; ally.alive = false; ally.deathCause = 'hp';
      turnOf(b, me);
      const ai = new AiController(b);
      ai.begin(me.id);
      for (let i = 0; i < 120 && !ally.alive; i++) ai.update(1 / 60);
      expect(ally.alive).toBe(true);
      expect(me.reviveUsed).toBe(true);
    }, 20_000);

    it('騎士：当たるなら固有の跳躍（竜爪）を優先し、遠ければ跳躍で間合いを詰める', () => {
      const b = new Battle(setup(['dragonblood'], ['orc_warrior'], 5));
      const [me] = b.tanks;
      place(b, 0, 300); place(b, 1, 420);
      turnOf(b, me);
      const step = planSwordStep(b, me.id, 'hard', new Rng(1));
      expect(step.kind).toBe('leap');
      if (step.kind === 'leap') expect(step.weaponId).toBe('dragon_leap');
      const b2 = new Battle(setup(['guardian'], ['orc_warrior'], 5));
      place(b2, 0, 200); place(b2, 1, 900);
      turnOf(b2, b2.tanks[0]);
      b2.tanks[0].moveUsed = (b2.defOf(b2.tanks[0]).moveRange * 70) / 30; // 近接職は歩き切りで 30（DECISIONS 417）。歩いて（スタミナ 30 残り：もう歩けず、跳躍1回分だけ）
      const s2 = planSwordStep(b2, 0, 'hard', new Rng(1));
      expect(s2.kind).toBe('leap');
    });
  });

  describe('新しい仕組みのわざ（DECISIONS 134）', () => {
    // 実戦と同じく、着弾のあとは「落ち着くまで待つ」段階で全員の体を進める
    const settle = (b: Battle) => { I(b).phase = 'settling'; for (let i = 0; i < 600 && I(b).phase === 'settling'; i++) b.step(); };

    it('疾風の矢：当たった敵を外へ吹き飛ばす', () => {
      const b = new Battle(setup(['elf_archer'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 520);
      turnOf(b, me);
      const x0 = foe.x;
      detonate(b, me.id, 'wind_arrow', foe.x - 10, foe.y - 10, foe.id);
      expect(foe.vx).toBeGreaterThan(0);
      settle(b);
      expect(foe.x).toBeGreaterThan(x0 + 10);
    });

    it('闇の渦：周りの敵を着弾点へ引き寄せる', () => {
      const b = new Battle(setup(['dusk_mage'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 600);
      turnOf(b, me);
      const x0 = foe.x;
      detonate(b, me.id, 'dark_vortex', foe.x - 100, foe.y - 10);
      settle(b);
      expect(foe.x).toBeLessThan(x0 - 10);
    });

    it('入れ替わりの刃：直撃した敵と居場所が入れ替わる', () => {
      const b = new Battle(setup(['cat_blades'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 600);
      turnOf(b, me);
      detonate(b, me.id, 'swap_blade', foe.x, foe.y - 10, foe.id);
      expect(me.x).toBeCloseTo(600, 0);
      expect(foe.x).toBeCloseTo(200, 0);
    });

    it('影渡りの矢：撃った本人が着弾点へ移る', () => {
      const b = new Battle(setup(['shadow_hunter'], ['orc_warrior']));
      const [me] = b.tanks;
      place(b, 0, 200); place(b, 1, 900);
      turnOf(b, me);
      const gy = b.terrain.firstSolidBelow(500, 0);
      detonate(b, me.id, 'shadow_step', 500, gy);
      expect(me.x).toBeCloseTo(500, 0);
    });

    it('黄金の盾：範囲の仲間に盾。敵の一撃を先に肩代わりする', () => {
      const b = new Battle(setup(['gold_alchemist', 'vulcan'], ['orc_warrior']));
      const [me, ally, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 400); place(b, 2, 800);
      turnOf(b, me);
      detonate(b, me.id, 'gold_shield', ally.x, ally.y - 10);
      expect(ally.shield).toBeGreaterThan(200);
      const hp0 = ally.hp;
      const sh0 = ally.shield!;
      detonate(b, foe.id, 'normal', ally.x, ally.y - 10, ally.id);
      expect((ally.shield ?? 0)).toBeLessThan(sh0);
      expect(hp0 - ally.hp).toBeLessThan(sh0); // 盾の分は減らない
    });

    it('火の海：中で手番を始めた敵が焼かれ、置いた本人の手番3回で消える', () => {
      const b = new Battle(setup(['powder_alchemist'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 600);
      turnOf(b, me);
      detonate(b, me.id, 'fire_field', foe.x, foe.y - 6);
      expect(b.zones).toHaveLength(1);
      const hp0 = foe.hp;
      turnOf(b, foe);
      expect(foe.hp).toBeLessThan(hp0);
      for (let i = 0; i < 3; i++) turnOf(b, me);
      expect(b.zones).toHaveLength(0);
    });

    it('桜の結界：中で手番を始めた仲間が回復し、守りの羽を得る', () => {
      const b = new Battle(setup(['sakura_miko', 'vulcan'], ['orc_warrior']));
      const [me, ally] = b.tanks;
      place(b, 0, 200); place(b, 1, 400); place(b, 2, 900);
      ally.hp = 500;
      turnOf(b, me);
      detonate(b, me.id, 'sakura_field', ally.x, ally.y - 6);
      turnOf(b, ally);
      expect(ally.hp).toBeGreaterThan(500);
      expect(ally.ward).toBeCloseTo(0.7);
    });

    it('吹雪：中で手番を始めた敵は歩ける距離が半分', () => {
      const b = new Battle(setup(['frost_witch'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 600);
      turnOf(b, me);
      detonate(b, me.id, 'blizzard', foe.x, foe.y - 6);
      turnOf(b, foe);
      expect(foe.moveUsed).toBeGreaterThanOrEqual(b.defOf(foe).moveRange * 0.5 - 0.01);
    });

    it('吸命の光：与えたダメージの4割だけ回復する', () => {
      const b = new Battle(setup(['twilight_priest'], ['orc_warrior']));
      const [me, foe] = b.tanks;
      place(b, 0, 200); place(b, 1, 600);
      me.hp = 400;
      turnOf(b, me);
      const f0 = foe.hp;
      detonate(b, me.id, 'life_drain', foe.x, foe.y - 10, foe.id);
      const dealt = f0 - foe.hp;
      expect(dealt).toBeGreaterThan(0);
      expect(me.hp - 400).toBe(Math.round(dealt * 0.4));
    });

    it('1人のキャラの中で、同じわざが重ならない・全員3つ以内', () => {
      for (const t of Object.values(TANKS)) {
        if (t.monster || t.retired) continue;
        expect(new Set(t.weapons).size).toBe(t.weapons.length);
        expect(t.weapons.length).toBeLessThanOrEqual(3);
      }
    });
  });
});


describe('下位SRの得意技（DECISIONS 584）', () => {
  it('黄昏の吸命はHP割合が低い仲間を選び、回復封じ中の仲間には渡さない', () => {
    const b = new Battle(setup(['twilight_priest', 'guardian', 'storm'], ['orc_warrior']));
    const [eld, first, other, foe] = b.tanks;
    first.hp = 80;
    other.hp = 170;
    expect(b.drainGift(eld, 100, .3)?.ally).toBe(first);
    first.healBlock = 2;
    const dealt = foe.hp;
    detonate(b, eld.id, 'life_drain', foe.x, foe.y - 10, foe.id);
    expect(first.hp).toBe(80);
    expect(other.hp - 170).toBe(Math.round((dealt - foe.hp) * .3 * 1.15));
    expect(other.hp).toBeGreaterThan(170);
    expect(eld.hp).toBe(eld.maxHp);
  });
  it('決闘は移動を封じ、弱点の印で別の仲間を助ける', () => {
    const b = new Battle(setup(['phantom_mirage', 'storm'], ['orc_warrior']));
    const [lotte, ally, foe] = b.tanks;
    foe.hp = foe.maxHp = 10000;
    detonate(b, lotte.id, 'duel_shot', foe.x, foe.y - 10, foe.id);
    expect(foe.rooted).toBe(true);
    expect(foe.duel?.withId).toBe(lotte.id);
    expect(b.markMult(ally, foe)).toBe(1.3);
    expect(b.markMult(lotte, foe)).toBe(1);
  });
});
