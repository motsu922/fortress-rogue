import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

describe('アネモネ：からくり砲台', () => {
  it('データ：SR の錬金術師、固有スキルは砲台', () => {
    expect(TANKS.anemone.rarity).toBe('SR');
    expect(TANKS.anemone.base).toBe('vulcan_titan');
    // 攻撃は使い魔だけ。2つ目のわざは身を守る（DECISIONS 286）
    expect(TANKS.anemone.weapons).toEqual(['puppet_turret', 'puppet_guard']);
  });
});

describe('アネモネ：使い魔の強化（DECISIONS 263）', () => {
  it('毎ターン置ける（クールダウン 0）', () => {
    expect(WEAPONS.puppet_turret.cooldownTurns).toBe(0);
  });
});

describe('からくり系：ネジ（R）とマリオネッタ（SSR）。DECISIONS 264', () => {
  it('データ：R のネジ（使い魔の攻撃 +35%）・SSR のマリオネッタ（千の糸の号令）。攻撃は使い魔だけ', () => {
    expect(TANKS.clock_tinker.weapons).toEqual(['tin_soldier', 'tune_up']);
    // マリオネッタは操り糸（当たった敵へ騎士が追撃）が増えて3つ（DECISIONS 385）
    expect(TANKS.marionetta.weapons).toEqual(['puppet_knight', 'puppet_thread', 'grand_finale']);
    expect(TANKS.clock_tinker.rarity).toBe('R');
    expect(TANKS.clock_tinker.turretAura).toBeCloseTo(0.35);
    expect(TANKS.marionetta.rarity).toBe('SSR');
    expect(TANKS.marionetta.signature).toBe('grand_finale');
    expect(WEAPONS.tin_soldier.warhead.turret?.kind).toBe('soldier');
    expect(WEAPONS.puppet_knight.warhead.turret?.kind).toBe('knight');
  });
});

describe('ハルモニア：アンコール', () => {
  it('データ：SSR の聖職者、固有スキルはアンコール、覚醒あり', () => {
    expect(TANKS.harmonia.rarity).toBe('SSR');
    expect(TANKS.harmonia.base).toBe('medic');
    expect(TANKS.harmonia.signature).toBe('encore');
  });
});

describe('使い魔の挑発・からくり騎士（DECISIONS 288）', () => {
  it('からくり騎士は毎ターン置ける（クールダウン 0）', () => {
    expect(WEAPONS.puppet_knight.cooldownTurns).toBe(0);
  });
});
