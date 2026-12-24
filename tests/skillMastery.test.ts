import { describe, expect, it } from 'vitest';
import { Battle, lvBonus } from '../src/core/battle';
import { HERO_LIST, type TankId } from '../src/data/tanks';
import { WEAPONS, type WeaponId } from '../src/data/weapons';
import { styledWeapons } from '../src/data/basicStyles';
import { evolvedWeapons } from '../src/data/evolutions';
import { masterSkill } from '../src/data/skillMastery';

function stage(tankId: TankId, skillLevels: Partial<Record<WeaponId, number>>) {
  return new Battle({ mode: 'vsAi', stageId: 'highland', seed: 8, playerFirst: true, units: [
    { tankId, skillLevels, team: 0, controller: 'human', name: '本人' },
    { tankId, team: 1, controller: 'human', name: '相手' },
  ] });
}

describe('スキルLv5', () => {
  it('標準の威力と上乗せバフは各段階で伸びる', () => {
    for (let lv = 1; lv <= 5; lv++) {
      const b = stage('storm', { normal: lv });
      expect(b.skillPower(b.tanks[0], 'normal')).toBeCloseTo(1 + (lv - 1) * .1);
      expect(lvBonus(1.2, lv)).toBeCloseTo(1.2 + (lv - 1) * .036);
    }
  });

  it('支援の通常攻撃は一番傷ついた味方に盾、聖光は攻撃強化。回復は初手から', () => {
    for (const id of ['normal', 'holy'] as const) {
      const b = new Battle({ mode: 'vsAi', stageId: 'highland', playerFirst: true, seed: 8, units: [
        { tankId: 'medic', team: 0, controller: 'human', name: '本人', skillLevels: { normal: 5, repair: 5, holy: 5 } },
        { tankId: 'storm', team: 0, controller: 'human', name: '味方' },
        { tankId: 'storm', team: 0, controller: 'human', name: '負傷' },
        { tankId: 'storm', team: 1, controller: 'human', name: '敵' },
      ] });
      b.activeId = 0;
      const [me, other, ally] = b.tanks;
      ally.hp = 100;
      expect(b.turnCdLeft(me, 'repair')).toBe(0);
      me.turnCd = {};
      expect(b.apply({ type: 'weapon', weaponId: id })).toBe(true);
      expect(b.apply({ type: 'fire' })).toBe(true);
      if (id === 'normal') expect(ally.shield).toBe(Math.round(ally.maxHp * .08));
      else expect(ally.buff).toEqual({ attack: 1.2, actions: 1 });
      expect(other.buff).toBeUndefined();
      expect(other.shield ?? 0).toBe(0);
    }
  });

  it('コントロールは指示時だけ追加射撃。フローラは花粉拡大と開花短縮', () => {
    for (const [hero, id] of [['marionetta', 'grand_finale'], ['clock_tinker', 'tune_up'], ['anemone', 'puppet_guard']] as const) {
      const b = stage(hero, { [id]: 5 });
      const t = b.tanks[0];
      const volley = b.commandVolley(t, b.weaponFor(t, id));
      expect(volley.extra).toBe(volley.mult / 2);
      expect(b.commandVolley(t, WEAPONS[id]).extra).toBe(0);
    }
    const b = stage('flower_fairy', { sleep_pollen: 5, bloom: 5 });
    const radius = (i: number) => b.weaponFor(b.tanks[i], 'sleep_pollen').warhead.blastRadius;
    expect(radius(0)).toBe(Math.round(radius(1) * 1.2));
    expect(b.turnCdLeft(b.tanks[0], 'bloom')).toBe(0);
    expect(b.weaponFor(b.tanks[0], 'bloom').warhead.bloom?.perDebuff).toBe(214);
    expect(b.weaponFor(b.tanks[1], 'bloom').warhead.bloom?.perDebuff).toBe(178);
    expect(b.weaponFor(b.tanks[1], 'sleep_pollen').nextDelayMult).toBe(.5);
    expect(evolvedWeapons(b.defOf(b.tanks[0]),12).bloom?.warhead.bloom?.perDebuff).toBe(222);
  });
  it('全英雄の各技に実効のある特典を付け、進化前後とも元の定義を変えない', () => {
    for (const tank of HERO_LIST) for (const stars of [0, 8]) {
      const styled = styledWeapons(tank, evolvedWeapons(tank, stars), WEAPONS);
      for (const id of tank.weapons) {
        const w = styled[id] ?? WEAPONS[id];
        const original = structuredClone(w);
        const { mastery, ...result } = masterSkill(tank.id, w);
        expect(mastery?.label).toBeTruthy();
        expect(w).toEqual(original);
        if (!mastery?.effect) expect(result, tank.id + '/' + id).not.toEqual(original);
      }
    }
  });
  it('シノの煙幕2種はLv5で初手から使え、再使用は1手待ち。相手とLv4には影響しない', () => {
    const b = stage('shino', { smoke_step: 5, smoke_flash: 5, iai: 5 });
    const [me, foe] = b.tanks;
    expect(b.weaponFor(me, 'iai').iaiBodies).toBe(7);
    expect(b.weaponFor(foe, 'iai').iaiBodies).toBe(6);
    expect(b.turnCdLeft(me, 'smoke_flash')).toBe(0);
    expect(b.turnCooldown(b.weaponFor(me, 'smoke_flash'))).toBe(1);
    expect(b.turnCdLeft(foe, 'smoke_flash')).toBe(1);
    expect(b.turnCdLeft(me, 'smoke_step')).toBe(0);
    expect(b.apply({ type: 'weapon', weaponId: 'smoke_step' })).toBe(true);
    expect(b.apply({ type: 'fire' })).toBe(true);
    expect(b.turnCdLeft(me, 'smoke_step')).toBe(2); // 手番終了時に1引かれる
    const before = stage('shino', { smoke_step: 4, smoke_flash: 4 });
    expect(before.turnCdLeft(before.tanks[0], 'smoke_flash')).toBe(1);
    expect(before.turnCdLeft(before.tanks[0], 'smoke_step')).toBe(1);
  });
  it('グレンの咆哮は炎上で毎手番、セツナの雹は広範囲に', () => {
    const g = stage('glen', { flame_wave: 5 });
    expect(g.turnCooldown(g.weaponFor(g.tanks[0], 'flame_wave'))).toBe(0);
    expect(g.usable(g.tanks[0], 'flame_wave')).toBe(false);
    expect(g.turnCdLeft(g.tanks[1], 'flame_wave')).toBe(1);
    const s = stage('setsuna', { blizzard: 5 });
    const radius = (i: number) => s.weaponFor(s.tanks[i], 'blizzard').warhead.zone!.radius;
    expect(radius(0)).toBe(Math.round(radius(1) * 1.2));
  });
});
