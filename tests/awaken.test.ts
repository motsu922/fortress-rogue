import { describe, expect, it } from 'vitest';
import { TANKS } from '../src/data/tanks';
import { AWAKEN_ICON, AWAKEN_KINDS, awakenTag, awakenText, linkFor, linkNoteText, linkText } from '../src/data/links';
import { ICON_IDS } from '../src/data/icons';

describe('覚醒（SSR の連鎖：着弾の瞬間に戦場が変わる。DECISIONS 160）', () => {
  it('SSR は全員、着弾の大技（もとの覚醒）を持ち、説明に出る。「覚醒」の言葉や別の名前は出さない。SR・R は持たない（DECISIONS 390）', () => {
    for (const t of Object.values(TANKS).filter((t) => !t.monster && !t.retired)) {
      const l = linkFor(t.id, t.base)!;
      if (t.rarity === 'SSR') {
        expect(l.awaken, t.id).toBeTruthy();
        expect(linkText(l)).toContain(awakenText(l.awaken!));
        expect(linkText(l)).not.toContain('覚醒');
        expect(linkNoteText(l)).not.toContain('覚醒');
        expect(awakenTag(l.awaken!.kind)).toBeTruthy();
      } else expect(l.awaken, t.id).toBeFalsy();
    }
  });

  it('着弾の大技はすべて、ある絵のアイコンを借りる', () => {
    for (const k of AWAKEN_KINDS) expect((ICON_IDS as readonly string[]).includes(AWAKEN_ICON[k]), k).toBe(true);
  });
});
