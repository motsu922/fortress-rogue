import { describe, expect, it } from 'vitest';
import { modeOpen, clearMessage } from '../src/meta/modeUnlock';

describe('ストーリーでの解放順', () => {
  const names = ['召喚', 'イベント', '遠征', '闘技場'] as const;
  for (const [i, stage] of ['1-4', '1-5', '1-6', '3-6', '5-6'].entries()) {
    it(stage + 'の星1で解放済みのものだけ開く', () => {
      const s = { story: { stars: { [stage]: 1 } } };
      expect(names.filter(n => modeOpen(s, n))).toEqual(names.slice(0, i));
      expect(clearMessage(stage)).toBe(i ? names[i - 1] + '解放！' : '初クリア！');
    });
  }
  it('未クリアのセーブでは開かない', () => {
    expect(names.some(n => modeOpen({}, n))).toBe(false);
  });
});
