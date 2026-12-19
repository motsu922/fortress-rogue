/** 混戦のポイント・ランク・シーズン・相手（DECISIONS 495） */
import { describe, expect, it } from 'vitest';
import { arenaOf } from '../src/meta/arena';
import { newSave, sanitizeSave } from '../src/meta/collection';
import { MELEE, ensureMeleeSeason, meleeOf, meleeOpponents, recordMelee, sanitizeMelee } from '../src/meta/melee';
import type { RemoteDefense } from '../src/meta/pvp';

describe('混戦', () => {
  it('順位でポイントが増減し、0 より下にはならない。1・2位だけダイヤ', () => {
    const s = newSave();
    ensureMeleeSeason(s, '2026-12');
    const g0 = s.gems;
    const r1 = recordMelee(s, 1, '2026-12');
    expect(r1.delta).toBe(MELEE.points[0]);
    expect(r1.gems).toBeGreaterThan(0);
    expect(s.gems).toBe(g0 + r1.gems);
    const r2 = recordMelee(s, 2, '2026-12');
    expect(r2.delta).toBe(MELEE.points[1]);
    expect(r2.gems).toBeGreaterThan(0);
    const r4 = recordMelee(s, 4, '2026-12');
    expect(r4.gems).toBe(0);
    meleeOf(s).points = 5;
    const r3 = recordMelee(s, 3, '2026-12');
    expect(r3.points).toBe(0);
    expect(r3.delta).toBe(-5);
    const st = meleeOf(s);
    expect(st.played).toBe(4);
    expect(st.firsts).toBe(1);
    expect(st.seed).toBe(4);
  });

  it('対戦（3対3）のポイントは動かさない', () => {
    const s = newSave();
    arenaOf(s).points = 120;
    recordMelee(s, 1, '2026-12');
    expect(arenaOf(s).points).toBe(120);
  });

  it('シーズンが変わると最高ランクの報酬を渡し、ポイントは半分に', () => {
    const s = newSave();
    ensureMeleeSeason(s, '2026-11');
    meleeOf(s).points = 300;
    meleeOf(s).seasonBest = 460;
    const g0 = s.gems;
    const done = ensureMeleeSeason(s, '2026-12');
    expect(done?.rank).toBe(3); // プラチナ
    expect(s.gems).toBe(g0 + (MELEE.seasonRewards[3].gems ?? 0));
    expect(meleeOf(s).points).toBe(150);
    expect(ensureMeleeSeason(s, '2026-12')).toBeNull();
  });

  it('壊れたデータを直し、セーブに残る', () => {
    expect(sanitizeMelee({ points: -3, best: 'x', played: 2.7 })).toEqual({ points: 0, best: 0, played: 2, firsts: 0, seed: 0 });
    const s = newSave();
    recordMelee(s, 1, '2026-12');
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.melee?.points).toBe(MELEE.points[0]);
  });

  it('相手は3組（入れ替えで変わる）。プレイヤーの守りがあれば使い、自分の守りは除く', () => {
    const s = newSave();
    const a = meleeOpponents(s, null);
    expect(a).toHaveLength(3);
    for (const o of a) expect(o.heroes).toHaveLength(3);
    meleeOf(s).seed++;
    const b = meleeOpponents(s, null);
    expect(b.map((o) => o.heroes.map((h) => h.tankId).join()).join('|')).not.toBe(a.map((o) => o.heroes.map((h) => h.tankId).join()).join('|'));
    const def = (uid: string, power: number): RemoteDefense => ({ uid, name: `P-${uid}`, power, points: 0, heroes: a[1].heroes.map((h) => ({ ...h })) }) as unknown as RemoteDefense;
    const list = [def('me', a[1].power), def('other', a[1].power)];
    const c = meleeOpponents(s, { list, uid: 'me' });
    expect(c.some((o) => o.uid === 'other')).toBe(true);
    expect(c.some((o) => o.uid === 'me')).toBe(false);
  });
});
