import { describe, expect, it } from 'vitest';
import { wrapJP } from '../src/ui/wrapJP';

/** 1文字=1の幅として測る */
const m = (s: string) => [...s].length;

describe('日本語の折り返し（禁則処理）', () => {
  it('句読点を行の頭にしない（前の行にぶら下げる）', () => {
    const lines = wrapJP('魔物の群れと戦う。勝つと金貨', 8, m);
    expect(lines[0]).toBe('魔物の群れと戦う。');
    for (const l of lines) expect(l[0]).not.toBe('。');
  });
  it('開き括弧で行を終えない・英数字のひと続きは切らない', () => {
    const lines = wrapJP('ダメージ +15%（近接職）', 9, m);
    for (const l of lines) expect(l.endsWith('（')).toBe(false);
    expect(lines.join('')).toBe('ダメージ +15%（近接職）');
    expect(lines.some((l) => l.includes('+15%'))).toBe(true);
  });
  it('改行はそのまま残す', () => {
    expect(wrapJP('一行目\n二行目', 20, m)).toEqual(['一行目', '二行目']);
  });
});
