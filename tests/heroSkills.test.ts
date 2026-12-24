import { expect, it } from 'vitest';
import { Battle } from '../src/core/battle';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { HERO_SKILLS } from '../src/data/heroSkills';
import { WEAPONS } from '../src/data/weapons';
import { styledWeapons } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { masterSkill } from '../src/data/skillMastery';
import { damageHint } from '../src/data/control';

it('現役全員の全技に設計と戦い方があり、共通のわざを書き換えない', () => {
  const snapshot = JSON.stringify(WEAPONS);
  expect(Object.keys(HERO_SKILLS).sort()).toEqual(HERO_LIST.map(h => h.id).sort());
  for (const hero of HERO_LIST) {
    const kit = HERO_SKILLS[hero.id]!;
    expect(Object.keys(kit.skills).sort(),hero.name).toEqual([...hero.weapons].sort());
    expect(damageHint(hero.id)).toBe(kit.play);
    expect(kit.counter.length).toBeGreaterThan(4);
    for (const stars of [0, 8, 10, 12]) {
      const skills = styledWeapons(hero, evolvedWeapons(hero, stars), WEAPONS);
      for (const id of hero.weapons) {
        const w = skills[id] ?? WEAPONS[id];
        expect(w.id).toBe(id);
        expect(w.warhead.damage).toBeGreaterThanOrEqual(0);
        expect(w.warhead.blastRadius).toBeGreaterThanOrEqual(0);
        expect(w.entryShield ?? 0).toBeLessThan(.2);
      }
    }
  }
  expect(JSON.stringify(WEAPONS)).toBe(snapshot);
});

it('全員に初手があり、戦闘の技は強化画面と同じ。開幕専用の特典も適用する', () => {
  for (const h of HERO_LIST) for (const lv of [1,5]) {
    const stars = lv === 5 ? 12 : 0;
    const skillLevels = Object.fromEntries(h.weapons.map(w => [w,lv]));
    const b = new Battle({mode:'vsAi', seed:69, stageId:'highland', playerFirst:true, units:[
      {tankId:h.id, name:h.name, controller:'human', team:0, stars, skillLevels},
      {tankId:'storm', name:'敵', controller:'ai', team:1},
    ]});
    const me = b.tanks[0];
    const ws = styledWeapons(h, evolvedWeapons(h, stars), WEAPONS);
    expect(h.weapons.some(id => b.usable(me,id)),h.name).toBe(true);
    for (const id of h.weapons) {
      const w = ws[id] ?? WEAPONS[id];
      expect(b.weaponFor(me,id),h.name+' '+id).toEqual(lv === 5 ? masterSkill(h.id,w) : w);
    }
  }
});

it('突入の盾は実際に発動した本人だけ。より厚い盾を上書きしない', () => {
  for (const initial of [0,1000]) {
    const b = new Battle({mode:'vsAi', seed:69, stageId:'highland', playerFirst:true, units:[
      {tankId:'shino',name:'シノ',controller:'human',team:0},
      {tankId:'guardian',name:'アルト',controller:'human',team:1},
    ]});
    b.activeId = 0;
    const [me,foe] = b.tanks;
    me.grounded = true;
    me.shield = initial;
    expect(b.apply({type:'weapon',weaponId:'iai'})).toBe(true);
    expect(me.shield).toBe(initial);
    expect(b.apply({type:'fire'})).toBe(true);
    expect(me.shield).toBe(Math.max(initial,Math.round(me.maxHp*.16)));
    expect(foe.shield ?? 0).toBe(0);
  }
});

it('グレンとセツナは遠距離の通常弾より変身時の決め技に威力を配分する', () => {
  for (const d of [TANKS.glen,TANKS.setsuna]) {
    const w = styledWeapons(d, evolvedWeapons(d,12), WEAPONS);
    expect(w[d.weapons[2]]!.warhead.damage).toBeGreaterThan(w.normal!.warhead.damage * w.normal!.volley!.count);
  }
});
