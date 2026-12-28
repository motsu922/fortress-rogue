import { describe, expect, it } from 'vitest';
import { modeOpen, clearMessage } from '../src/meta/modeUnlock';

describe('ストーリーでの解放順', () => {
  const names = ['召喚', 'イベント', '遠征', '闘技場'] as const;
  for (const [i, stage] of ['1-4', '1-5', '1-6', '3-6', '5-6'].entries()) {
    it(stage + 'の星1で解放済みのものだけ開く', () => {
      const s = { story: { stars: { [stage]: 1 } } };
      expect(names.filter(n => modeOpen(s, n))).toEqual(names.slice(0, i));
      expect(clearMessage(stage)).toBe(['初クリア！','召喚解放！','イベント・生活の新エリア解放！','遠征・生活の新エリア解放！','闘技場解放！'][i]);
    });
  }
  it('6章と9章の結末でも生活エリアを知らせる',()=>{
    for(const id of ['6-6','9-6']) expect(clearMessage(id)).toBe('生活の新エリア解放！');
  });
  it('未クリアのセーブでは開かない', () => {
    expect(names.some(n => modeOpen({}, n))).toBe(false);
  });
});
