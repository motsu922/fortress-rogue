import { describe, expect, it } from 'vitest';
import { LINK_BY_BASE, LINK_BY_ID, LINK_MAX, applyLink, linkFor } from '../src/data/links';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

describe('連鎖（味方の弾が体を通り抜けると、その味方の効果が乗る）', () => {
  it('どの職業・二つ名のキャラにも連鎖がある', () => {
    for (const t of Object.values(TANKS)) {
      if (!t.epithet && !['storm', 'vulcan', 'vulcan_titan', 'medic', 'phantom_mirage', 'phantom', 'guardian'].includes(t.id)) continue;
      expect(linkFor(t.id, t.base), t.id).toBeTruthy();
    }
    expect(Object.keys(LINK_BY_BASE).length).toBeGreaterThanOrEqual(7);
    expect(Object.keys(LINK_BY_ID).length).toBeGreaterThanOrEqual(20);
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
