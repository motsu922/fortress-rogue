import { describe, expect, it } from 'vitest';
import { sanitizeSave } from '../src/meta/collection';

describe('team battles', () => {

  it('migrates an old single-tank save into a 3-slot team', () => {
    const s = sanitizeSave({ coins: 100, tanks: { storm: 1, vulcan: 1 }, pilots: { hal: 1, mina: 1 }, selectedTank: 'vulcan', selectedPilot: 'mina' });
    expect(s.team).toHaveLength(3);
    expect(s.team[0]).toMatchObject({ tank: 'vulcan', pilot: 'hal' }); // 装備の作り直しでリセット：はじめの装備（DECISIONS 308）
    expect(new Set(s.team.map((t) => t.unit)).size).toBe(3); // 3枠に別々の英雄
    expect(s.team[1].pilot).toBeNull();
    const dup = sanitizeSave({ tanks: { storm: 1 }, pilots: { hal: 1 }, team: [{ tank: 'storm', pilot: 'hal' }, { tank: 'storm', pilot: 'hal' }, { tank: 'nope', pilot: null }] });
    expect(dup.team[1].pilot).toBeNull(); // パイロットの重複は外す
    expect(dup.team.map(t => t.tank)).toEqual(['storm', 'guardian', 'medic']); // 重複・未所持の枠は空いている初期の仲間で埋める
  });
});
