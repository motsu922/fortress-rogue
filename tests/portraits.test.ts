import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_PENDING, PORTRAITS, portraitUrl } from '../src/data/portraits';
import { TANKS } from '../src/data/tanks';

describe('キャラの一枚絵', () => {
  it('全キャラ（41体。絵の届いていない新キャラは除く）に一枚絵があり、ファイルがある', () => {
    expect(PORTRAITS.length).toBe(41);
    for (const t of Object.values(TANKS).filter((t) => !t.monster && !t.retired && !ART_PENDING.includes(t.id))) expect(PORTRAITS, t.id).toContain(t.id);
    for (const id of ['guardian', 'rookie_guard', 'crimson_sword', 'dragonblood', 'shadow_guard', 'abyss_knight', 'seraph_knight', 'storm', 'moon_huntress', 'vulcan', 'abyss_summoner', 'porter', 'gold_alchemist', 'gambler', 'cannon_princess', 'phantom', 'hood_sword'] as const) expect(PORTRAITS, id).toContain(id);
    for (const id of PORTRAITS) {
      expect(TANKS[id], id).toBeTruthy();
      expect(existsSync(`public/${portraitUrl(id)}`), id).toBe(true);
    }
  });
});
