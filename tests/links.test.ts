import { describe, expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import type { TankId } from '../src/data/tanks';
import { LINK_BY_BASE, LINK_BY_ID, LINK_BY_MONSTER, LINK_MAX, applyLink, linkFor } from '../src/data/links';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';
import { dropToGround } from '../src/physics/tankBody';

/** 平らな草原で、銃士（左）→ 味方（真ん中）→ 敵（右）に並べて、真横に銃撃する */
function lineUp(ally: TankId | null, allyX = 180) {
  const units = [
    { tankId: 'phantom_mirage' as TankId, team: 0, controller: 'human' as const, name: 'G' },
    { tankId: (ally ?? 'storm') as TankId, team: 0, controller: 'human' as const, name: 'A' },
    { tankId: 'orc_warrior' as TankId, team: 1, controller: 'dummy' as const, name: 'E' },
  ];
  const b = new Battle({ seed: 3, stageId: 'meadow', mode: 'vsAi', units });
  const [g, a, e] = b.tanks;
  const place = (t: typeof g, x: number) => {
    t.x = x;
    t.y = 0;
    dropToGround(t, b.terrain);
  };
  place(g, 70);
  place(a, ally ? allyX : 30); // 味方なし＝射線の外（後ろ）へ。真ん中の丘は避けて左の平らな所で
  place(e, 330);
  g.facing = 1;
  b.activeId = 0;
  b.phase = 'aiming';
  return b;
}

function shoot(b: Battle) {
  const g = b.tanks[0];
  b.apply({ type: 'weapon', weaponId: 'bullet' });
  b.apply({ type: 'face', facing: 1 });
  b.apply({ type: 'aim', angle: 1 });
  b.apply({ type: 'power', power: 100 });
  b.apply({ type: 'fire' });
  for (let i = 0; i < 4000 && (b.phase === 'flight' || b.phase === 'settling'); i++) b.step();
  const e = b.tanks[2];
  return { dealt: e.maxHp - e.hp, links: b.eventLog.filter((ev) => ev.type === 'link'), g };
}

describe('連鎖（味方の弾が体を通り抜けると、その味方の効果が乗る）', () => {
  it('どの職業・二つ名のキャラにも連鎖がある', () => {
    for (const t of Object.values(TANKS)) {
      if (!t.epithet && !['storm', 'vulcan', 'vulcan_titan', 'medic', 'phantom_mirage', 'phantom', 'guardian'].includes(t.id)) continue;
      expect(linkFor(t.id, t.base), t.id).toBeTruthy();
    }
    expect(Object.keys(LINK_BY_BASE).length).toBeGreaterThanOrEqual(7);
    expect(Object.keys(LINK_BY_ID).length).toBeGreaterThanOrEqual(20);
  });

  it('騎士を通り抜けた銃弾は威力が上がり、連鎖の知らせが出る', () => {
    const plain = shoot(lineUp(null));
    const party = lineUp('guardian');
    const linked = shoot(party);
    expect(plain.links.length).toBe(0);
    expect(linked.links.length).toBe(1);
    expect(linked.links[0]).toMatchObject({ unitId: 1, sourceId: 0, name: LINK_BY_BASE.guardian.name });
    expect(plain.dealt).toBeGreaterThan(0);
    expect(linked.dealt).toBeGreaterThan(plain.dealt * 1.2);
    expect(linked.g.stats.links).toBe(1);
    const [shooter, ally] = party.contrib.performance([0, 1]);
    expect(shooter.dealt).toBe(linked.dealt);
    expect(shooter.chain).toBe(0);
    expect(ally.chain).toBe(linked.dealt);
  });

  it('魔物にも連鎖がある：ボスは覚醒つき・どれも威力の上乗せつき（DECISIONS 180・181）', async () => {
    const { hitboxOf } = await import('../src/core/battle');
    const b = lineUp('guardian');
    expect(hitboxOf(b.tanks[2], b.defOf(b.tanks[2])).link?.name).toBe(LINK_BY_MONSTER.orc_warrior.name);
    for (const d of Object.values(TANKS).filter((t) => t.monster)) {
      const l = linkFor(d.id, d.base);
      expect(l, d.id).toBeTruthy();
      // 魔物の連鎖はどれも大きな威力の上乗せつき（DECISIONS 181）
      const pw = [l!, ...(l!.also ?? [])].filter((x) => x.kind === 'power').reduce((a, x) => a + x.value, 0);
      expect(pw, d.id).toBeGreaterThanOrEqual(0.6);
      expect(!!l!.awaken, d.id).toBe(d.rarity === 'SSR');
    }
  });

  it('魔物を通り抜けた仲間の弾にも連鎖が乗る（呪術師＝毒）', () => {
    const b = lineUp('goblin_shaman');
    shoot(b);
    expect(b.tanks[2].poison).toBeTruthy();
  });

  it('錬金術師を通り抜けた弾は毒を与える', () => {
    const b = lineUp('vulcan_titan');
    shoot(b);
    expect(b.tanks[2].poison).toBeTruthy();
  });

  it('弾頭への効果：元の弾頭は変えない・威力／爆発／毒／足止めなど', () => {
    const w = WEAPONS.bullet.warhead;
    const p = applyLink(w, LINK_BY_BASE.guardian);
    expect(p.damage).toBe(Math.round(w.damage * 1.3));
    expect(w.damage).toBe(250);
    expect(applyLink(w, LINK_BY_BASE.vulcan).blastRadius).toBe(w.blastRadius + 18);
    expect(applyLink(w, LINK_BY_BASE.storm).snare?.delay).toBe(70);
    expect(applyLink(w, LINK_BY_ID.crimson_sword).zone?.kind).toBe('fire');
    expect(LINK_MAX).toBe(2);
  });

  it('AI の弾の予測にも連鎖が入る（同じ物理）', async () => {
    const { simulateShot, spawnShot } = await import('../src/combat/shot');
    const { barrelGeometry } = await import('../src/core/battle');
    const b = lineUp('guardian');
    const g = b.tanks[0];
    const geo = barrelGeometry({ ...g, angle: 1, facing: 1 });
    let id = 1;
    const shots = spawnShot(WEAPONS.bullet, geo.muzzleX, geo.muzzleY, 1, 100, 1, g.id, 1, () => id++);
    const tr = simulateShot(b.env(), shots);
    const hit = tr.impacts.find((im) => im.kind === 'tank');
    expect(hit?.warhead.damage).toBe(Math.round(WEAPONS.bullet.warhead.damage * 1.3));
  });

  describe('弾そのものを変える連鎖', () => {
    async function trace(ally: TankId | null, angle: number) {
      const { simulateShot, spawnShot } = await import('../src/combat/shot');
      const { barrelGeometry } = await import('../src/core/battle');
      const b = lineUp(ally);
      const g = b.tanks[0];
      const geo = barrelGeometry({ ...g, angle, facing: 1 });
      let id = 1;
      const shots = spawnShot(WEAPONS.bullet, geo.muzzleX, geo.muzzleY, angle, 100, 1, g.id, 1, () => id++);
      // 人の弾のエイムアシスト（DECISIONS 237）は外して、連鎖の効果だけを見る
      const env = b.env();
      return { b, tr: simulateShot({ ...env, tanks: env.tanks.map((t) => ({ ...t, assist: false })) }, shots, true) };
    }

    it('散弾：弾が3つに分かれる（1つの威力は6割）', async () => {
      const { tr } = await trace('quick_gunner', 1);
      expect(tr.links.length).toBe(1);
      expect(tr.paths.length).toBe(3);
      expect(tr.impacts.length).toBe(3);
      // リリィ（SR）の連鎖は散弾＋威力+15%（DECISIONS 159）
      for (const im of tr.impacts) expect(im.warhead.damage).toBe(Math.round(Math.round(WEAPONS.bullet.warhead.damage * 0.6) * 1.15));
    });

    it('貫通：敵を貫いて飛び続ける（貫いた敵には 0.85 倍の直撃）', async () => {
      const { tr } = await trace('iron_gunner', 1);
      const pass = tr.impacts.find((im) => im.passMult !== undefined);
      expect(pass?.tankId).toBe(2);
      expect(pass?.passMult).toBeCloseTo(0.85);
      // 敵の向こうで地面か画面外に着く
      expect(tr.impacts.some((im) => im.passMult === undefined && im.tankId !== 2)).toBe(true);
    });

    it('追尾：銃弾は連鎖で追尾が乗っても曲がらない（真っ直ぐ。DECISIONS 254）', async () => {
      // ロッテの弾が4px太くなったため、味方を通過して敵をかすめずに飛び越す角度にする。
      const miss = await trace(null, 8);
      const homing = await trace('moon_huntress', 8);
      expect(miss.tr.impacts.some((im) => im.tankId === 2)).toBe(false);
      expect(homing.tr.links.length).toBe(1);
      expect(homing.tr.impacts.some((im) => im.tankId === 2)).toBe(false);
    });
    it('追尾：放物線の弾は、敵の上を通り過ぎるはずでも敵へ曲がって当たる', async () => {
      const { simulateShot, spawnShot } = await import('../src/combat/shot');
      const { barrelGeometry } = await import('../src/core/battle');
      const run = (ally: TankId | null, angle: number) => {
        const b = lineUp(ally);
        const g = b.tanks[0];
        const geo = barrelGeometry({ ...g, angle, facing: 1 });
        let id = 1;
        const shots = spawnShot(WEAPONS.normal, geo.muzzleX, geo.muzzleY, angle, 100, 1, g.id, 1, () => id++);
        const env = b.env();
        return simulateShot({ ...env, wind: 0, tanks: env.tanks.map((t) => ({ ...t, assist: false })) }, shots, true);
      };
      // 追尾なしでは敵の上を越える角度を探し、その角度で追尾が乗った弾は当たる
      let found = false;
      for (let a = 4; a <= 30 && !found; a += 1) {
        const miss = run(null, a);
        if (miss.impacts.some((im) => im.tankId === 2)) continue;
        const h = run('moon_huntress', a);
        if (!h.links.length) continue;
        if (h.impacts.some((im) => im.tankId === 2)) found = true;
      }
      expect(found).toBe(true);
    });

    it('大きくなる：当たり判定が太く、爆発と威力も上がる', async () => {
      const { applyLinkToProjectile } = await import('../src/physics/projectile');
      const p: import('../src/physics/projectile').Projectile = { id: 1, ownerId: 0, weaponId: 'bullet', generation: 0, x: 0, y: 0, vx: 1, vy: 0, t: 0, prevVy: 0, warhead: WEAPONS.bullet.warhead, alive: true };
      applyLinkToProjectile(p, { name: '大きくなる', kind: 'size', value: 10 });
      expect(p.linkPad).toBe(10);
      expect(p.warhead.blastRadius).toBe(WEAPONS.bullet.warhead.blastRadius + 10);
      expect(p.warhead.damage).toBe(Math.round(WEAPONS.bullet.warhead.damage * 1.15));
      // 少し上を通る弾（体には当たらない高さ）でも、大きくなると当たる
      // 体の上をかすめて外れる角度を探し、その角度で大きくなった弾は当たることを確かめる
      let found = false;
      for (let a = 3; a <= 9 && !found; a += 0.25) {
        const miss = await trace(null, a);
        if (miss.tr.impacts.some((im) => im.tankId === 2)) continue;
        const big = await trace('gold_alchemist', a);
        expect(big.tr.impacts.some((im) => im.tankId === 2), `angle ${a}`).toBe(true);
        found = true;
      }
      expect(found).toBe(true);
    });
  });

  it('SSR・SR の連鎖は2つの効果の組み合わせ（説明も「＋」でつながる）。R は1つ。SR は弾の見た目も変わる', async () => {
    const { linkParts, linkText } = await import('../src/data/links');
    for (const t of Object.values(TANKS)) {
      if (!t.epithet) continue;
      const l = linkFor(t.id, t.base)!;
      expect(linkParts(l).length, t.id).toBe(t.rarity === 'R' ? 1 : 2);
      if (t.rarity !== 'R') expect(linkText(l)).toContain('＋');
      if (t.rarity === 'SR') expect(l.look, t.id).toBeTruthy();
    }
    // 複合効果は弾に全部乗る：ルナリア＝追尾＋脆弱
    const { applyLinkToProjectile } = await import('../src/physics/projectile');
    const p: import('../src/physics/projectile').Projectile = { id: 1, ownerId: 0, weaponId: 'bullet', generation: 0, x: 0, y: 0, vx: 1, vy: 0, t: 0, prevVy: 0, warhead: WEAPONS.bullet.warhead, alive: true };
    applyLinkToProjectile(p, LINK_BY_ID.moon_huntress);
    expect(p.linkHoming).toBeTruthy();
    expect(p.warhead.vuln).toBeCloseTo(0.3);
  });

  it('SSR は能力が上乗せされる（HP ×1.18・攻撃力 ×1.16）・SR は少し（×1.09・×1.09。DECISIONS 360）・R はなし', async () => {
    const { effectiveTankDef } = await import('../src/combat/loadout');
    const ssr = effectiveTankDef('moon_huntress');
    expect(ssr.maxHp).toBe(Math.round(TANKS.moon_huntress.maxHp * 1.18));
    expect(ssr.firepower).toBeCloseTo(TANKS.moon_huntress.firepower * 1.16);
    const sr = effectiveTankDef('elf_archer');
    expect(sr.maxHp).toBe(Math.round(TANKS.elf_archer.maxHp * 1.09));
    expect(sr.firepower).toBeCloseTo(TANKS.elf_archer.firepower * 1.09);
    expect(effectiveTankDef('storm').maxHp).toBe(TANKS.storm.maxHp);
  });
});

describe('魔物の連鎖は戦闘の難しさで強さが変わる（DECISIONS 188）', () => {
  it('むずかしいはそのまま、やさしいは追尾なし・威力の上乗せ1/4', async () => {
    const { LINK_BY_MONSTER, monsterLinkScaled } = await import('../src/data/links');
    const l = LINK_BY_MONSTER.goblin_archer;
    expect(monsterLinkScaled('goblin_archer', l, 'hard')).toBe(l);
    const e = monsterLinkScaled('goblin_archer', l, 'easy');
    expect(e.also?.some((p) => p.kind === 'homing')).toBe(false);
    expect(e.also?.find((p) => p.kind === 'power')?.value).toBeCloseTo(0.25);
    const n = monsterLinkScaled('goblin_archer', l, 'normal');
    expect(n.also?.find((p) => p.kind === 'homing')?.value).toBe(250);
    // 鬼火（主効果が追尾）はやさしいでも弱い追尾が残る
    expect(monsterLinkScaled('wisp', LINK_BY_MONSTER.wisp, 'easy')).toMatchObject({ kind: 'homing', value: 250 });
  });
});
