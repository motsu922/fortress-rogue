import { describe, expect, it } from 'vitest';
import { TANK_LIST } from '../src/data/tanks';

describe('盾を構えるわざの廃止（DECISIONS 378）', () => {
  it('誰も「盾を構える」「反撃の構え」を持たない', () => {
    for (const t of TANK_LIST) for (const w of t.weapons) expect(['guard', 'counter_stance'], `${t.id}`).not.toContain(w);
  });

  it('トトは特攻だけ', () => {
    const ids = Object.fromEntries(TANK_LIST.map((t) => [t.id, t.weapons]));
    expect(ids.rookie_guard).toEqual(['leap']);
  });
});
