import { TALK, VOICE, type Mood } from '../data/cheers';
import { Rng } from './rng';
import type { ScrollBattle } from './scrollBattle';

/** 仲間を助けた記録。n は、回復・守りなら助けられた側の最大HPに対する割合、強化と蘇生は回数 */
export type Aid = 'heal' | 'guard' | 'buff' | 'revive';
export interface Thanks { kind: Aid; from: number; to: number; n: number }
export interface Line { hero: number; text: string }

/** お礼を言うのに足りる量と、選ぶときの重み */
const WORTH: Record<Aid, { min: number; weight: number }> = {
  revive: { min: 1, weight: 100 }, heal: { min: .12, weight: 1 }, guard: { min: .12, weight: 1 }, buff: { min: 1, weight: .3 },
};
const MAX = 16;

/**
 * 勝ったあとの会話（DECISIONS 747）：お礼 → 返事 → 残りの仲間の感想。1人は多くて1回、最大3行。
 * 戦闘の結果には影響しない。同じ戦いなら同じ会話になる。
 */
export function victoryTalk(g: ScrollBattle, fast = false): Line[] {
  const rng = new Rng((g.stage?.seed ?? 1) * 31 + g.kills * 7 + Math.floor(g.time * 10));
  const live = g.heroes.filter(h => h.hp > 0), lines: Line[] = [], spoken = new Set<number>();
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng.range(0, list.length)) % list.length];
  const say = (hero: number, mood: Mood, about?: number, own = false) => {
    const voice = VOICE[g.heroes[hero].def.id] ?? VOICE[g.heroes[hero].def.base ?? ''] ?? { tone: 'casual' as const, own: [] };
    const name = about === undefined ? '' : g.heroes[about].def.name;
    const used = lines.map(l => l.text);
    const words = TALK[voice.tone][mood].map(t => t.replace('{n}', name)).filter(t => !used.includes(t));
    // 名前が長くて吹き出しからはみ出す言い方は、ほかの言い方があれば避ける
    const fit = words.filter(t => t.length <= MAX);
    const text = own && voice.own.length ? pick(voice.own) : pick(fit.length ? fit : words.length ? words : TALK[voice.tone].win);
    lines.push({ hero, text }); spoken.add(hero);
  };
  const aid = [...g.thanks.values()].filter(t => t.n >= WORTH[t.kind].min && g.heroes[t.to].hp > 0 && g.heroes[t.from].hp > 0)
    .sort((a, b) => b.n * WORTH[b.kind].weight - a.n * WORTH[a.kind].weight)[0];
  if (aid) { say(aid.to, aid.kind, aid.from); say(aid.from, 'reply'); }
  const top = [...live].sort((a, b) => b.damage - a.damage)[0];
  const low = Math.min(...g.heroes.map(h => h.hp / h.maxHp));
  const mood: Mood = g.enemies.some(e => e.boss) ? 'boss' : low < .3 ? 'clutch' : fast && low > .6 ? 'easy' : 'win';
  for (const h of live) if (!spoken.has(h.index)) {
    const first = !lines.some(l => !aid || (l.hero !== aid.to && l.hero !== aid.from));
    say(h.index, first ? mood : h === top ? 'top' : 'win', undefined, rng.next() < (first ? .35 : .5));
  }
  return lines;
}
