import { describe, expect, it } from 'vitest';
import { cardGesture, teamDrop } from '../src/ui/cardInput';

describe('編成と装備のカード操作', () => {
  it('短い指ぶれはタップとして受け取る', () => {
    expect(cardGesture(0, 0)).toBe('tap');
    expect(cardGesture(-18, 0)).toBe('tap');
    expect(cardGesture(9, 12)).toBe('tap');
  });
  it('中途半端な移動と縦寄りの操作では選択もページ送りもしない', () => {
    expect(cardGesture(14, 14)).toBe('cancel');
    expect(cardGesture(-63, 0)).toBe('cancel');
    expect(cardGesture(75, 51)).toBe('cancel');
    expect(cardGesture(0, -160)).toBe('cancel');
  });
  it('左へ払うと次へ、右へ払うと前へ進む', () => {
    expect(cardGesture(-64, -30)).toBe(1);
    expect(cardGesture(75, 50)).toBe(-1);
  });
});

describe('編成のドラッグ先', () => {
  it('下の一覧からは離した枠へ、上の枠からは隣か直接運んだ枠へ', () => {
    expect(teamDrop(1100, 150, 710, -200, null, 3)).toBe(2);
    expect(teamDrop(311, 125, 100, 4, 0, 3)).toBe(1);
    expect(teamDrop(500, 125, -130, 4, 1, 3)).toBe(0);
    expect(teamDrop(930, 145, 790, 4, 0, 3)).toBe(2);
  });
  it('端を越えるスワイプ、隙間、枠外では交代しない', () => {
    expect(teamDrop(85, 125, -110, 0, 0, 3)).toBeNull();
    expect(teamDrop(430, 140, 300, 0, 0, 3)).toBeNull();
    expect(teamDrop(550, 230, 360, -170, null, 3)).toBeNull();
  });
});
