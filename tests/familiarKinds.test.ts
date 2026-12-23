import { describe, expect, it } from 'vitest';
import { familiarKindsOf } from '../src/meta/familiarKinds';

describe('戦闘の前に読む使い魔の種類（DECISIONS 686）', () => {
  it('マリオネッタはからくり騎士、ネジはぜんまい兵、アネモネは砲台', () => {
    expect(familiarKindsOf('marionetta')).toContain('knight');
    expect(familiarKindsOf('clock_tinker')).toContain('soldier');
    expect(familiarKindsOf('anemone')).toContain('cannon');
  });
  it('使い魔を呼ばない英雄（アルト）は空', () => {
    expect(familiarKindsOf('guardian')).toEqual([]);
  });
});
