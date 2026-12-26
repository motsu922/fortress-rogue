import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { FIXED_DT } from '../src/data/balance';
import type { TankId } from '../src/data/tanks';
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
