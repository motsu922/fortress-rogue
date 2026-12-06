import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PORTRAITS, portraitUrl } from '../src/data/portraits';
import { TANKS } from '../src/data/tanks';

/** 一枚絵がまだ届いていないキャラ（ドット絵のまま。DECISIONS 264） */
const PENDING = new Set<string>(['clock_tinker', 'marionetta']);

describe('キャラの一枚絵', () => {
  it('全キャラ（絵待ちを除く43体）に一枚絵があり、ファイルがある', () => {
    expect(PORTRAITS.length).toBe(43);
    for (const t of Object.values(TANKS).filter((t) => !t.monster && !t.retired && !PENDING.has(t.id))) expect(PORTRAITS, t.id).toContain(t.id);
    for (const id of ['guardian', 'rookie_guard', 'crimson_sword', 'dragonblood', 'shadow_guard', 'abyss_knight', 'seraph_knight', 'storm', 'moon_huntress', 'vulcan', 'abyss_summoner', 'porter', 'gold_alchemist', 'gambler', 'cannon_princess', 'phantom', 'hood_sword'] as const) expect(PORTRAITS, id).toContain(id);
    for (const id of PORTRAITS) {
      expect(TANKS[id], id).toBeTruthy();
      expect(existsSync(`public/${portraitUrl(id)}`), id).toBe(true);
    }
  });
});
