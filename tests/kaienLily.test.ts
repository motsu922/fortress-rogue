import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';

describe('カイエン：背水', () => {
  it('召喚に戻っている', () => {
    expect(TANKS.crimson_sword.shelved).toBeFalsy();
    expect(TANKS.crimson_sword.lastStand).toBeTruthy();
  });
});
