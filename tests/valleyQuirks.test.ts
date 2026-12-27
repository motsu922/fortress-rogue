import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import { skillText } from '../src/data/skillText';
import { TANK_LIST, type TankId } from '../src/data/tanks';
import { QUIRK } from '../src/data/valleyEnergy';
import { newSave } from '../src/meta/collection';
import { makeValleyStage, valleyHero } from '../src/meta/valleyStory';

// 2組目の6人の癖と技（DECISIONS 734）。敵は1体だけにし、動かさない
function duo(id: TankId, armor?: 'shell' | 'plate', second: TankId = 'vulcan') {
  const save = newSave(), stage = makeValleyStage(save, '1-1', 123);
  stage.party = [id, second, 'medic'].map(tank => valleyHero(save, { tank } as never));
  const g = new ScrollBattle(true, stage);
  g.input({ kind: 'energy' }); g.input({ kind: 'skillAuto', on: false });
  g.enemies.splice(1);
  const [h, mate] = g.heroes, e = g.enemies[0];
  e.stats = { ...e.stats, speed: 0, armor: armor && { kind: armor, value: armor === 'plate' ? 9999 : 1 } };
  Object.assign(e, { awake: true, hp: 1e5, maxHp: 1e5, frozen: 999, x: h.x + 90, depth: h.depth, face: -1 });
  for (const a of g.heroes) a.cooldown = 999;
  g.energy = 0;
  return { g, h, mate, e };
}
function use(g: ScrollBattle, i: number, slot: number, at?: { x: number; depth: number; z: number }) {
  g.energy = 10;
  expect(g.powers.cast(g.heroes[i], slot, at)).toBe(true);
  const spent = 10 - g.energy;
  for (let t = 0; t < 3.6 / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); g.events.length = 0; }
  return spent;
}

it('カイエン：HPが半分以下の間だけ技が1安い', () => {
  const { g, h } = duo('crimson_sword');
  expect([1, 2].map(i => g.powers.price(h, i))).toEqual([3, 4]);
  h.hp = h.maxHp * .5;
  expect([1, 2].map(i => g.powers.price(h, i))).toEqual([2, 3]);
});

it('レン：背後からの一撃で＋1、続けては増えない。隠れ身の後の一撃は正面からでも背後扱い', () => {
  const { g, h, e } = duo('phantom');
  g.powers.basic(h, e);
  expect(g.energy).toBe(0);
  h.x = e.x - 60; h.depth = e.depth; e.face = 1;
  g.powers.basic(h, e);
  expect(g.energy).toBe(QUIRK.back.gain);
  h.x = e.x - 60;
  g.powers.basic(h, e);
  expect(g.energy).toBe(QUIRK.back.gain);
  const s = duo('phantom');
  use(s.g, 0, 2);
  s.g.energy = 0; s.e.face = -1; s.h.x = s.e.x - 60; s.h.depth = s.e.depth;
  s.g.powers.basic(s.h, s.e);
  expect(s.g.energy).toBe(QUIRK.back.gain);
});

it('ロッテ：決闘の相手が倒れると＋1（誰が倒しても）', () => {
  const { g, h, mate, e } = duo('phantom_mirage');
  use(g, 0, 1);
  expect(h.fx.duel?.e).toBe(e);
  g.energy = 0; e.hp = 1;
  g.strike(e, mate, 50);
  expect(g.energy).toBe(QUIRK.duel);
});

it('テオ：改造薬は次に仲間が使う攻撃技に1回だけ効く（回復や通常攻撃では使わない）。追尾は重装を貫き、分裂は甲殻を3倍削る。とどめで＋1', () => {
  const plain = duo('vulcan_titan', 'plate');
  use(plain.g, 1, 1);
  expect(plain.e.hp).toBe(plain.e.maxHp);
  const { g, h, mate, e } = duo('vulcan_titan', 'plate');
  use(g, 0, 2);
  expect(mate.fx.ammo).toBeDefined();
  expect(h.fx.ammo).toBeUndefined();
  expect(g.heroes[2].fx.ammo).toBeDefined();
  use(g, 2, 1);
  expect(mate.fx.ammo).toBeDefined();
  // 通常攻撃では使わない
  mate.cooldown = 0; g.powers.basic(mate, e);
  expect(mate.fx.ammo).toBeDefined();
  use(g, 1, 1);
  expect(g.heroes.some(a => a.fx.ammo)).toBe(false);
  expect(e.hp).toBeLessThan(e.maxHp);
  const cut = (mod: boolean) => {
    const s = duo('vulcan_titan', 'shell');
    if (mod) use(s.g, 0, 1);
    use(s.g, 1, 1);
    return s.e.maxHp - s.e.hp;
  };
  expect(cut(true)).toBe(cut(false) * QUIRK.mod.hits);
  const last = duo('vulcan_titan');
  use(last.g, 0, 2);
  last.e.hp = 1;
  const before = last.h.gained;
  use(last.g, 1, 1);
  expect(last.h.gained - before).toBe(QUIRK.mod.gain);
});

it('ラッキ：サイコロを振るたびに大穴狙いのコストが決まり、6の目で＋2。払うのは表示のコスト', () => {
  const { g, h, e } = duo('gambler'), seen = new Set<number>();
  for (let i = 0; i < 80; i++) {
    g.energy = 0; h.saved = 0;
    g.powers.basic(h, e);
    const cost = g.powers.price(h, 2);
    seen.add(cost);
    expect(g.energy).toBe(cost === QUIRK.dice.cost[5] ? QUIRK.dice.six : 0);
  }
  expect([...seen].sort()).toEqual([...QUIRK.dice.cost].sort());
  g.energy = 10;
  const cost = g.powers.price(h, 2);
  g.powers.cast(h, 2);
  expect(10 - g.energy).toBe(cost);
});

it('ゴンザ：弁当を食べた仲間1人の次の技が3安くなり、1回で戻る。仲間投げは着地した敵を止める', () => {
  const { g, mate, e } = duo('porter');
  const full = g.powers.price(mate, 2);
  use(g, 0, 1);
  expect(g.heroes.map(a => a.fx.meal)).toEqual([0, QUIRK.lunch, 0]);
  expect(use(g, 1, 2)).toBe(full - QUIRK.lunch);
  expect(g.powers.price(mate, 2)).toBe(full);
  const s = duo('porter');
  s.mate.x = s.h.x - 40; s.mate.depth = s.h.depth; s.e.frozen = 0;
  s.g.energy = 10;
  s.g.powers.cast(s.h, 2, { x: s.e.x, depth: s.e.depth, z: 0 });
  for (let t = 0; t < 1 / FIXED_DT && s.h.charge; t++) s.g.step();
  expect(Math.abs(s.mate.x - s.e.x)).toBeLessThan(40);
  expect(s.e.hp).toBeLessThan(s.e.maxHp);
  expect(s.e.stun).toBeGreaterThan(.8);
  expect(e.hp).toBeLessThan(e.maxHp);
});

// 3組目の6人（DECISIONS 736）
it('グレイヴ：狙撃弾は敵を貫き、1発で2体に当てると＋1。1体だけなら増えない', () => {
  const run = (n: number) => {
    const s = duo('iron_gunner'), { g, h, e } = s;
    e.x = h.x + 150;
    const other = { ...e, fx: { ...e.fx }, shellHit: {}, x: h.x + 260 } as typeof e;
    if (n > 1) g.enemies.push(other);
    use(g, 0, 2, { x: h.x + 260, depth: h.depth, z: 34 });
    return { gained: h.gained, hurt: [e, other].map(t => t.hp < t.maxHp) };
  };
  expect(run(1)).toMatchObject({ gained: 0 });
  expect(run(2)).toEqual({ gained: QUIRK.line.gain, hurt: [true, true] });
});

it('リリィ：連射を3回使うと次の連射が0になり、使うと元に戻る', () => {
  const { g } = duo('quick_gunner');
  expect([0, 1, 2, 3, 4].map(() => use(g, 0, 1))).toEqual([2, 2, 2, 0, 2]);
});

it('ミアズマ：毒は重装を無視して効き、毒の敵が倒れると＋1（誰が倒しても）', () => {
  const { g, h, mate, e } = duo('smoke_alchemist', 'plate');
  use(g, 0, 1);
  expect(e.hp).toBeLessThan(e.maxHp);
  const s = duo('smoke_alchemist');
  use(s.g, 0, 1);
  const before = s.h.gained;
  s.e.hp = 1;
  s.g.strike(s.e, s.mate, 50);
  expect(s.h.gained - before).toBe(QUIRK.venom);
  // 毒でない攻撃は弾かれるまま
  const hp = e.hp;
  g.strike(e, mate, 50); g.strike(e, h, 50);
  expect(e.hp).toBe(hp);
});

it('オルガ：師の教えを受けた仲間は、次の技が1安い（本人は変わらない）', () => {
  const { g, h, mate } = duo('olga');
  for (const a of g.heroes) { a.x = h.x; a.depth = h.depth; }
  const full = g.powers.price(mate, 1);
  use(g, 0, 2);
  expect(g.heroes.map(a => a.fx.meal)).toEqual([0, QUIRK.lesson, QUIRK.lesson]);
  expect(use(g, 1, 1)).toBe(full - QUIRK.lesson);
  expect(g.powers.price(mate, 1)).toBe(full);
});

it('グレン：巣で火竜になると咆哮が使え、火竜の間は3秒で＋1', () => {
  const { g, h } = duo('glen');
  expect(g.powers.reason(h, 2)).not.toBe('');
  use(g, 0, 1);
  expect(h.form).toBe(true);
  expect(g.powers.reason(h, 2)).toBe('');
  expect(h.saved + h.gained).toBeGreaterThan(.8);
});

it('マリオネッタ：使い魔の数だけ号令が安くなる（3体まで）', () => {
  const { g, h, e } = duo('marionetta');
  g.powers.pets.length = 0;
  expect(g.powers.price(h, 2)).toBe(6);
  g.powers.basic(h, e);
  expect(g.powers.pets.length).toBe(1);
  expect(g.powers.price(h, 2)).toBe(5);
  for (let i = 0; i < 4; i++) g.powers.pets.push({ ...g.powers.pets[0] });
  expect(g.powers.price(h, 2)).toBe(3);
});

// 4組目の6人とグレイヴの破甲弾（DECISIONS 739）
it('グレイヴ：破甲弾は直線上の敵を貫き、重装の守りを5秒壊す', () => {
  const { g, h, mate, e } = duo('iron_gunner', 'plate');
  const back = { ...e, stats: { ...e.stats }, fx: { ...e.fx }, x: e.x + 70, id: e.id };
  g.enemies.push(back as never);
  g.strike(e, mate, 50);
  expect(e.maxHp - e.hp).toBeLessThan(2);
  g.energy = 10;
  expect(g.powers.cast(h, 1, { x: e.x, depth: e.depth, z: e.z })).toBe(true);
  let bare = 0;
  for (let t = 0; t < 2 / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); bare = Math.max(bare, Math.min(e.fx.bare, back.fx.bare)); }
  expect(bare).toBeGreaterThan(3);
  expect(back.hp).toBeLessThan(back.maxHp - 100);
  const hp = e.hp;
  g.strike(e, mate, 50);
  expect(hp - e.hp).toBeGreaterThan(20);
  for (let t = 0; t < QUIRK.crack.sec / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); }
  const left = e.hp;
  g.strike(e, mate, 50);
  expect(left - e.hp).toBeLessThan(2);
});

it('グレイヴ：破甲弾の後は、甲殻を3倍削れる', () => {
  const { g, mate, e } = duo('iron_gunner', 'shell');
  const cut = () => { const hp = e.hp; g.strike(e, mate, 50); return hp - e.hp; };
  const before = cut();
  e.shellHit.length = 0;
  e.fx.bare = 5;
  expect(cut()).toBe(before * QUIRK.crack.hits);
});

it('ガルド：竜鱗の壁で仲間への攻撃を引き受け、半分にして、逆鱗は元の量でたまる', () => {
  const { g, h, mate } = duo('dragonblood');
  use(g, 0, 2);
  expect(h.fx.brace).toBeGreaterThan(0);
  h.fx.wrath = 0; h.fx.barrier = 0; mate.fx.barrier = 0;
  const mine = h.hp, his = mate.hp;
  g.powers.damage([mate], 40);
  expect(mate.hp).toBe(his);
  const loss = mine - h.hp;
  expect(loss).toBeGreaterThan(0);
  expect(h.fx.wrath).toBeCloseTo(loss * 2 * .8, 0);
});

it('ヴァルゼス：自分の影の兵の数だけ号令が安くなる', () => {
  const { g, h } = duo('abyss_knight');
  expect(g.powers.price(h, 2)).toBe(8);
  use(g, 0, 2);
  const n = g.powers.pets.filter(p => p.h === h && p.hp > 0).length;
  expect(n).toBeGreaterThan(0);
  expect(g.powers.price(h, 2)).toBe(8 - n);
});

it('セラフィナ：HPが3割以下の仲間がいる間、救援は2', () => {
  const { g, h, mate } = duo('seraph_knight');
  expect(g.powers.price(h, 1)).toBe(5);
  mate.hp = mate.maxHp * .3;
  expect(g.powers.price(h, 1)).toBe(QUIRK.wing.cost);
});

it('バルド：自分のHPが半分以下の間、大盾は2安い', () => {
  const { g, h } = duo('baldo');
  expect(g.powers.price(h, 2)).toBe(5);
  h.hp = h.maxHp * .5;
  expect(g.powers.price(h, 2)).toBe(3);
});

it('ドラクス：網の中の敵が何体倒れても、得るのは網1回につき1度', () => {
  const { g, h, mate, e } = duo('drax_hunter');
  const other = { ...e, stats: { ...e.stats }, fx: { ...e.fx }, x: e.x + 15 };
  g.enemies.push(other as never);
  g.energy = 10;
  expect(g.powers.cast(h, 1, { x: e.x, depth: e.depth, z: e.z })).toBe(true);
  for (let t = 0; t < 3 / FIXED_DT && !e.fx.root; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); }
  expect(e.fx.root).toBeGreaterThan(0); expect(other.fx.root).toBeGreaterThan(0);
  const got = h.gained;
  g.strike(e, mate, 1e6); g.strike(other as never, mate, 1e6);
  expect(h.gained - got).toBe(QUIRK.net);
});

it('セツナ：白狼の庭の後、最初の遠吠えだけ2安い', () => {
  const { g, h } = duo('setsuna');
  use(g, 0, 1);
  expect(h.form).toBe(true);
  expect(g.powers.price(h, 2)).toBe(3);
  g.energy = 10;
  expect(g.powers.cast(h, 2)).toBe(true);
  expect(10 - g.energy).toBe(3);
  for (let t = 0; t < 1.2 / FIXED_DT; t++) g.step();
  expect(g.powers.price(h, 2)).toBe(5);
});

it('エルシア：復活の祈りは、倒れた仲間を1戦に1回だけ起こす', () => {
  const { g, h, mate } = duo('saint');
  expect(g.powers.reason(h, 2)).not.toBe('');
  mate.hp = 0;
  use(g, 0, 2);
  expect(mate.hp).toBeGreaterThan(mate.maxHp * .29);
  mate.hp = 0;
  expect(g.powers.reason(h, 2)).toBe('使用済み');
});

it('リーフェ：縛られた敵を葉風の矢で射抜くと＋1、1回2体まで。縛っていなければ増えない', () => {
  const { g, h, e } = duo('elf_archer');
  const more = [30, 60].map(x => ({ ...e, fx: { ...e.fx }, x: e.x + x }));
  g.enemies.push(...more as never[]);
  use(g, 0, 1, e);
  expect(h.gained).toBe(0);
  for (const foe of g.enemies) foe.fx.root = 99;
  use(g, 0, 1, e);
  expect(h.gained).toBe(QUIRK.leaf);
});

it('リーフェ：蔓縛りは、まわりの敵をまとめて縛る', () => {
  const { g, h, e } = duo('elf_archer');
  const other = { ...e, fx: { ...e.fx }, x: e.x + 35 };
  g.enemies.push(other as never);
  g.energy = 10;
  expect(g.powers.cast(h, 2, e)).toBe(true);
  for (let t = 0; t < 3 / FIXED_DT && !e.fx.root; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); }
  expect(e.fx.root).toBeGreaterThan(0); expect(other.fx.root).toBeGreaterThan(0);
  expect(g.powers.fields).toHaveLength(0);
});

it('ノクト：影縫いの矢の獲物が倒れると＋2。別の敵では増えない', () => {
  const { g, h, mate, e } = duo('shadow_hunter');
  const other = { ...e, fx: { ...e.fx }, x: e.x + 400 };
  g.enemies.push(other as never);
  use(g, 0, 2, e);
  expect(h.fx.hunt).toBe(e);
  const got = h.gained;
  g.strike(other as never, mate, 1e6);
  expect(h.gained).toBe(got);
  g.strike(e, mate, 1e6);
  expect(h.gained - got).toBe(QUIRK.hunt);
});

it('ジーク：雷雲が出ている間だけ雷槍が2安い', () => {
  const { g, h } = duo('storm_dragoon');
  expect(g.powers.price(h, 2)).toBe(7);
  g.energy = 10;
  expect(g.powers.cast(h, 1)).toBe(true);
  for (let t = 0; t < 1.5 / FIXED_DT; t++) g.step();
  expect(g.powers.price(h, 2)).toBe(5);
  for (let t = 0; t < 6 / FIXED_DT; t++) g.step();
  expect(g.powers.price(h, 2)).toBe(7);
});

it('アストレア：星の門が開いている間だけ流星群が2安い', () => {
  const { g, h, e } = duo('star_princess');
  expect(g.powers.price(h, 2)).toBe(8);
  use(g, 0, 1, e);
  expect(g.powers.price(h, 2)).toBe(6);
  for (let t = 0; t < 8 / FIXED_DT; t++) g.step();
  expect(g.powers.price(h, 2)).toBe(8);
});

it('フリージア：凍らせた敵を仲間が倒すと＋1、自分で倒すと増えない', () => {
  for (const byMate of [true, false]) {
    const { g, h, mate, e } = duo('frost_witch');
    g.powers.damageFor(h, e, 1, h.def.kit!.moves[1]);
    expect(e.fx.ice).toBe(h.index);
    const got = h.gained;
    g.strike(e, byMate ? mate : h, 1e6);
    expect(h.gained - got).toBe(byMate ? QUIRK.ice : 0);
  }
});

it('ヒバナ：1回の技で4体を巻き込むと＋2、3体では増えない', () => {
  for (const n of [3, 4]) {
    const { g, h, e } = duo('firework_maker');
    for (let i = 1; i < n; i++) g.enemies.push({ ...e, fx: { ...e.fx }, x: e.x + i * 8 } as never);
    use(g, 0, 1, e);
    expect(h.gained).toBe(n === 4 ? QUIRK.bloom.gain : 0);
  }
});

it('ミャオ：遠くから攻撃する敵を倒すと＋1、近くで戦う敵では増えない', () => {
  for (const reach of [90, 320]) {
    const { g, h, e } = duo('cat_blades');
    e.stats = { ...e.stats, reach };
    g.strike(e, h, 1e6);
    expect(h.gained).toBe(reach === 320 ? QUIRK.prowl : 0);
  }
});

it('シノ：影渡りの力は居合い斬りでは減らず、直後の一閃で倒すと＋2。影渡りなしでは増えない', () => {
  for (const veil of [true, false]) {
    const { g, h, e } = duo('shino');
    if (veil) {
      g.energy = 10;
      expect(g.powers.cast(h, 1, { x: h.x - 60, depth: h.depth, z: 0 })).toBe(true);
      for (let t = 0; t < 1 / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); }
      expect(h.fx.actions).toBe(1);
      g.powers.basic(h, undefined);
      expect(h.fx.actions).toBe(1);
    }
    e.hp = 1;
    use(g, 0, 2, e);
    expect(e.hp).toBeLessThanOrEqual(0);
    expect(h.gained).toBe(veil ? QUIRK.veil.gain : 0);
  }
});

it('イグニス：HPを1割払ってエネルギーを買う。燃えている間とHP2割以下では使えない', () => {
  const { g, h } = duo('life_mage');
  expect(g.powers.price(h, 1)).toBe(0);
  expect(g.powers.cast(h, 1)).toBe(true);
  for (let t = 0; t < 1.2 / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); }
  expect(h.gained).toBe(QUIRK.life.gain);
  expect(h.hp).toBe(h.maxHp - Math.round(h.maxHp * .1));
  expect(g.powers.reason(h, 1)).toBe('燃焼中');
  h.fx.actions = 0; h.hp = h.maxHp * .2;
  expect(g.powers.reason(h, 1)).toBe('HP不足');
});

it('ザカール：冥府の兵が時間切れでも倒されても、消えると＋1', () => {
  const { g, h } = duo('zakar');
  const own = g.powers.pets.filter(p => p.h === h);
  expect(own).toHaveLength(1);
  own[0].hp = 0; g.step();
  expect(h.gained).toBe(QUIRK.legion);
  use(g, 0, 1);
  const n = g.powers.pets.length;
  expect(n).toBeGreaterThan(0);
  for (const p of g.powers.pets) p.time = 0;
  g.step();
  expect(h.gained).toBe(QUIRK.legion * (1 + n));
});

it('ボルカ：樽を仲間の爆発で起爆すると＋2、自分の爆発では増えない', () => {
  for (const byMate of [true, false]) {
    const { g, h, mate, e } = duo('powder_alchemist');
    g.powers.terrain(h, h.def.kit!.moves[2], e, 0);
    expect(g.powers.fields).toHaveLength(1);
    const by = byMate ? mate : h;
    g.powers.terrain(by, by.def.kit!.moves[0], e, 40);
    expect(g.powers.fields).toHaveLength(0);
    expect(h.gained).toBe(byMate ? QUIRK.spark : 0);
  }
});

it('マグナ：大磁石が3体以上を引き寄せると＋2、2体では増えない', () => {
  for (const n of [2, 3]) {
    const { g, h, e } = duo('magnet_tinker');
    for (let i = 1; i < n; i++) g.enemies.push({ ...e, fx: { ...e.fx }, x: e.x + i * 30 } as never);
    use(g, 0, 1, e);
    expect(h.gained).toBe(n === 3 ? QUIRK.pull.gain : 0);
  }
});

const calm = (g: ScrollBattle, sec: number) => { for (let t = 0; t < sec / FIXED_DT; t++) { for (const a of g.heroes) a.cooldown = 999; g.step(); } };

it('レオナ：近接で戦い、旗槍の突きを4回当てると＋1', () => {
  const { g, h, e } = duo('flag_captain');
  expect(h.def.basic).toBe('slash');
  expect(h.def.reach).toBe(135);
  for (let i = 1; i <= QUIRK.lance; i++) {
    const before = e.hp;
    h.x = e.x - 60; h.depth = e.depth;
    g.powers.basic(h, e);
    expect(e.hp).toBeLessThan(before);
    expect(h.gained).toBe(i === QUIRK.lance ? 1 : 0);
  }
  expect(g.shots.length).toBe(0);
});

it('レオナ：号令のあと8秒、エネルギーが2倍の速さでたまる', () => {
  const { g, h } = duo('flag_captain');
  use(g, 0, 2);
  expect(g.surge).toBeGreaterThan(g.time);
  const rate = () => { g.energy = 0; calm(g, 1); return g.energy!; };
  const fast = rate(); g.surge = 0; h.gained = 0;
  expect(fast / rate()).toBeCloseTo(QUIRK.surge.mult, 1);
});

// 軍旗と範囲の表示（DECISIONS 770・771）
it('レオナ：立てた旗の中の仲間だけ攻撃が上がり、旗が消えると戻る', () => {
  const { g, h, mate } = duo('flag_captain');
  use(g, 0, 1);
  const flag = g.powers.fields.find(f => f.kind === 'banner')!;
  expect(flag).toBeDefined();
  Object.assign(mate, { x: flag.x + flag.radius - 5, depth: flag.depth });
  expect(g.powers.flagged(mate)).toBeCloseTo(1.25);
  mate.x += 10;
  expect(g.powers.flagged(mate)).toBe(1);
  expect(h.fx.actions).toBe(0);
  flag.time = 0; calm(g, .1);
  expect(g.powers.fields.some(f => f.kind === 'banner')).toBe(false);
});

it('範囲の予告は、実際に置かれる範囲と同じ所・同じ広さ', () => {
  for (const [id, slot] of [['sakura_miko', 1], ['flag_captain', 1], ['flag_captain', 2], ['seraph_knight', 2], ['powder_alchemist', 1], ['powder_alchemist', 2], ['smoke_alchemist', 2]] as const) {
    const { g, h, e } = duo(id);
    const to = g.powers.aim(h, slot, e), [area] = g.powers.areas(h, slot, to).filter(a => a.stay);
    g.powers.cast(h, slot, undefined, e) || use(g, 0, slot, e);
    for (let t = 0; t < 1.6 && !g.powers.fields.length; t += .1) calm(g, .1);
    const f = g.powers.fields.find(z => z.h === h)!;
    expect(f, id + slot).toBeDefined();
    expect(f.radius, id + slot).toBeCloseTo(area.r);
  }
});

// からくりの複数召喚（DECISIONS 769）
it('からくりは通常攻撃と技のたびに増え、5体（覚醒で6体）で止まる。そろった後は傷んだ1体を直す', () => {
  for (const id of ['marionetta', 'anemone'] as const) {
    const { g, h, e } = duo(id);
    const own = () => g.powers.pets.filter(p => p.h === h);
    g.powers.pets.length = 0;
    g.powers.basic(h, e); g.powers.basic(h, e);
    expect(own().length).toBe(2);
    use(g, 0, 1, e);
    expect(own().length).toBe(3);
    for (let i = 0; i < 6; i++) g.powers.basic(h, e);
    expect(own().length).toBe(QUIRK.troupe.max);
    expect(new Set(own().map(p => p.post)).size).toBe(QUIRK.troupe.max);
    own()[2].hp = 1;
    g.powers.basic(h, e);
    expect(own().every(p => p.hp === p.maxHp)).toBe(true);
    h.def.kit!.awakened = true;
    g.powers.basic(h, e); g.powers.basic(h, e);
    expect(own().length).toBe(QUIRK.troupe.awakened);
  }
});

it('アネモネ：糸の守りは自分と弱った仲間に張る。使い魔が倒すと＋1', () => {
  const { g, h, mate, e } = duo('anemone');
  mate.hp = mate.maxHp * .5;
  g.energy = 10;
  g.powers.cast(h, 1); calm(g, 1);
  expect(h.fx.barrier).toBeGreaterThan(mate.fx.barrier);
  expect(mate.fx.barrier).toBeGreaterThan(0);
  e.hp = 1; g.powers.basic(h, e); calm(g, 1.5);
  expect(e.hp).toBe(0);
  expect(h.gained).toBe(1);
});

it('サクヤ：祓い返しは、傷を受けたばかりの仲間の数だけ＋1（2人まで）と、長い縛り', () => {
  const held: number[] = [];
  for (const n of [0, 1, 3]) {
    const { g, h, e } = duo('sakura_miko');
    g.energy = 10; g.powers.cast(h, 2, undefined, e);
    for (const a of g.heroes.slice(0, n)) Object.assign(a, { x: h.x - 20, depth: h.depth }).fx.hurtAt = g.time;
    calm(g, 1.1);
    expect(h.gained).toBe(Math.min(QUIRK.purge.max, n));
    held.push(e.fx.root);
  }
  expect(held[0]).toBeGreaterThan(0);
  expect(held[1]).toBeGreaterThan(held[0]);
  expect(held[2]).toBeGreaterThan(held[1]);
});

it('サクヤ：桜の結界の中は受けるダメージが減る', () => {
  const loss = (ward: boolean) => {
    const { g, h } = duo('sakura_miko');
    if (ward) use(g, 0, 1, { x: h.x, depth: h.depth, z: 34 });
    const zone = g.powers.fields[0];
    if (ward) Object.assign(h, { x: zone.x, depth: zone.depth });
    h.hp = h.maxHp; h.hit = 0; g.powers.damage([h], 200);
    return h.maxHp - h.hp;
  };
  expect(loss(true) / loss(false)).toBeCloseTo(QUIRK.ward, 1);
});

it('フローラ：状態異常が3つ以上のときの開花で＋2', () => {
  for (const n of [2, 3]) {
    const { g, h, e } = duo('flower_fairy');
    e.frozen = 999; if (n > 1) e.slow = .5; if (n > 2) e.vuln = .1;
    e.slowTime = 99;
    g.energy = 10; g.powers.cast(h, 2); calm(g, 1);
    expect(h.gained).toBe(n === 3 ? QUIRK.seed.gain : 0);
  }
});

it('ハルモニア：アンコールで、仲間が最後に使った技が無料でもう一度出る（続けては出ない）', () => {
  const { g, h, mate } = duo('harmonia');
  expect(use(g, 1, 1)).toBeGreaterThan(0);
  const n = mate.skills;
  expect(use(g, 0, 1)).toBe(5);
  expect(mate.skills).toBe(n + 1);
  use(g, 0, 1);
  expect(mate.skills).toBe(n + 2);
  expect(h.fx.echo).toBeUndefined();
});

it('エルド：祈りの鐘は次の技まで残り、通常攻撃では消えない', () => {
  const { g, h, mate, e } = duo('twilight_priest');
  g.energy = 10; g.powers.cast(h, 2); calm(g, .8);
  const up = mate.fx.boost;
  expect(up).toBeGreaterThan(1.4);
  for (let i = 0; i < 3; i++) g.powers.basic(mate, e);
  expect(mate.fx.boost).toBe(up);
  use(g, 1, 1);
  expect(mate.fx.boost).toBe(1);
});

it('復活の技：フローラは3秒後に1人、エルドは全員、ハルモニアは1人。1戦に1回だけで、その時だけコスト＋2', () => {
  const cases = [['flower_fairy', 1, 1, .4, 3], ['twilight_priest', 2, 2, .2, 4], ['harmonia', 1, 1, .25, 5]] as const;
  for (const [id, slot, count, rate, cost] of cases) {
    const { g, h } = duo(id);
    const fallen = g.heroes.slice(1);
    expect(g.powers.price(h, slot)).toBe(cost);
    for (const a of fallen) a.hp = 0;
    expect(g.powers.reason(h, slot), id).toBe('');
    expect(g.powers.price(h, slot)).toBe(cost + QUIRK.raise.cost);
    g.energy = 10; expect(g.powers.cast(h, slot)).toBe(true);
    if (id === 'flower_fairy') { calm(g, 2); expect(fallen.filter(a => a.hp)).toHaveLength(0); }
    calm(g, 3.2);
    const up = fallen.filter(a => a.hp);
    expect(up, id).toHaveLength(count);
    for (const a of up) expect(a.hp / a.maxHp).toBeGreaterThanOrEqual(rate - .01);
    expect([...g.thanks.values()].filter(t => t.kind === 'revive')).toHaveLength(count);
    for (const a of fallen) a.hp = 0;
    expect(g.powers.price(h, slot)).toBe(cost);
  }
});

it('復活の技は、おまかせでも仲間が倒れたらためずに使う', () => {
  for (const id of ['flower_fairy', 'twilight_priest', 'harmonia'] as const) {
    const { g, h, e } = duo(id);
    g.input({ kind: 'skillAuto', on: true });
    g.heroes[1].hp = 0; h.fx.nextAuto = 0;
    const slot = id === 'twilight_priest' ? 2 : 1;
    g.energy = g.powers.price(h, slot);
    expect(g.powers.auto(h, e, 90), id).toBe(true);
    expect(h.castSlot, id).toBe(slot);
  }
});

it('見下ろし用の説明が、使える英雄の技すべてにあり、横から見る版の言葉が残っていない', () => {
  for (const t of TANK_LIST) {
    const kit = valleyHero(newSave(), { tank: t.id } as never).kit;
    for (const m of kit?.moves.slice(1) ?? []) {
      const s = skillText(t.id, m.w.id);
      expect(s, `${t.id}:${m.w.id}`).toBeTruthy();
      expect(s, `${t.id}:${m.w.id}`).not.toMatch(/崖|風|手番|足場|高台|屋根|坂|掘/);
    }
  }
});
