import { expect, it } from 'vitest';
import { ScrollBattle } from '../src/core/scrollBattle';
import { victoryTalk, type Aid } from '../src/core/victoryTalk';
import { TALK, VOICE } from '../src/data/cheers';
import { HERO_LIST } from '../src/data/tanks';
import { makeValleyStage } from '../src/meta/valleyStory';
import { newSave } from '../src/meta/collection';

const battle = () => new ScrollBattle(true, makeValleyStage(newSave(), '1-1', 5));
const talk = (kind: Aid, from: number, to: number, n = 1) => {
  const g = battle();
  g.thank(kind, from, g.heroes[to], n);
  return { g, lines: victoryTalk(g) };
};

it('全員に口調があり、セリフは吹き出しに収まる（DECISIONS 747）', () => {
  for (const h of HERO_LIST) expect(VOICE[h.id], h.name).toBeDefined();
  for (const v of Object.values(VOICE)) for (const t of v.own) expect(t.length, t).toBeLessThanOrEqual(16);
  for (const tone of Object.values(TALK)) for (const lines of Object.values(tone)) for (const t of lines) {
    expect(t.replace('{n}', '').length, t).toBeLessThanOrEqual(16);
  }
});
it('助けられた仲間がお礼を言い、助けた本人が返事をしてから、残りが感想を言う', () => {
  for (const kind of ['heal', 'guard', 'buff', 'revive'] as const) {
    const { g, lines } = talk(kind, 1, 2);
    expect(lines.map(l => l.hero)).toEqual([2, 1, 0]);
    const tone = VOICE[g.heroes[2].def.id].tone, back = VOICE[g.heroes[1].def.id].tone;
    expect(TALK[tone][kind].map(t => t.replace('{n}', g.heroes[1].def.name))).toContain(lines[0].text);
    expect(TALK[back].reply).toContain(lines[1].text);
    expect(victoryTalk(g)).toEqual(lines);
  }
});
it('わずかな手助けや自分への回復ではお礼を言わず、倒れた仲間は話さない', () => {
  expect(new Set(talk('heal', 1, 2, .05).lines.map(l => l.hero)).size).toBe(3);
  const g = battle();
  g.thank('heal', 1, g.heroes[1], 1);
  expect(g.thanks.size).toBe(0);
  g.thank('heal', 1, g.heroes[2], 1);
  g.heroes[2].hp = 0;
  const lines = victoryTalk(g);
  expect(lines.map(l => l.hero).sort()).toEqual([0, 1]);
  expect(lines.some(l => TALK[VOICE[g.heroes[1].def.id].tone].reply.includes(l.text))).toBe(false);
});
