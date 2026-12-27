import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';

describe('アストレア：星門（DECISIONS 380）', () => {
  it('キット：星弾・星門・流星群', () => {
    expect(TANKS.star_princess.weapons).toEqual(['normal', 'star_gate', 'airstrike']);
  });
});
