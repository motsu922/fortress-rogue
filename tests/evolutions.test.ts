import { describe, expect, it } from 'vitest';
import { EVOLUTIONS, evolutionPlan, evolvedTiers, evolveWeapon, signatureOf } from '../src/data/evolutions';
import { TANK_LIST } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

const HEROES = TANK_LIST.filter((t) => !t.monster);
const strip = (w: object) => JSON.stringify({ ...w, name: '' });

describe('赤星のわざ進化（DECISIONS 170）', () => {
  it('英雄の全てのわざに「改」があり、固有スキルには「真」もある。進化でわざの中身が変わる', () => {
    for (const t of HEROES) {
      for (const w of t.weapons) {
        expect(EVOLUTIONS[w], `${t.id} ${w}`).toBeDefined();
        const kai = evolveWeapon(WEAPONS[w], 'kai');
        expect(strip(kai), `${w} 改`).not.toBe(strip(WEAPONS[w]));
        expect(kai.name).toContain('改');
      }
      const sig = signatureOf(t);
      expect(EVOLUTIONS[sig]?.shin, `${t.id} 真 ${sig}`).toBeDefined();
      const shin = evolveWeapon(WEAPONS[sig], 'shin');
      expect(strip(shin)).not.toBe(strip(evolveWeapon(WEAPONS[sig], 'kai')));
      expect(shin.name).toContain('真');
    }
  });

  it('赤★2 で1つ目、赤★4 で2つ目、赤★6 で固有スキルが真に', () => {
    const t = HEROES.find((h) => h.id === 'vulcan')!; // normal, thunder, meteor（固有）
    expect(evolutionPlan(t).map((p) => `${p.red}:${p.weapon}:${p.tier}`)).toEqual(['2:normal:kai', '4:thunder:kai', '6:meteor:shin']);
    expect(evolvedTiers(t, 7)).toEqual({});
    expect(evolvedTiers(t, 8)).toEqual({ normal: 'kai' });
    expect(evolvedTiers(t, 10)).toEqual({ normal: 'kai', thunder: 'kai' });
    expect(evolvedTiers(t, 12)).toEqual({ normal: 'kai', thunder: 'kai', meteor: 'shin' });
    // 騎士（固有スキルは突き飛ばし。DECISIONS 438 で誓いの盾が3つ目に）：赤★4 で誓いの盾が改、赤★6 で固有スキルが真
    const g = HEROES.find((h) => h.id === 'guardian')!;
    expect(evolvedTiers(g, 10)).toEqual({ leap: 'kai', oath_shield: 'kai' });
    expect(evolvedTiers(g, 12)).toEqual({ leap: 'kai', oath_shield: 'kai', knock_strike: 'shin' });
  });
});
