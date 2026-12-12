import { describe, expect, it } from 'vitest';
import { fetchAudioData } from '../src/audio/fetchAudio';

const fake = (status: number, ok: boolean, bytes: number) =>
  (async () => ({ status, ok, arrayBuffer: async () => new ArrayBuffer(bytes) })) as unknown as typeof fetch;

describe('音源の読み込み（iPhone アプリは status 0 で返す）', () => {
  it('ふつうの 200 は読める', async () => {
    expect((await fetchAudioData('a.mp3', fake(200, true, 10))).byteLength).toBe(10);
  });
  it('iPhone アプリの status 0 でも中身があれば読める', async () => {
    expect((await fetchAudioData('a.mp3', fake(0, false, 10))).byteLength).toBe(10);
  });
  it('404 は失敗（合成音に切り替える）', async () => {
    await expect(fetchAudioData('a.mp3', fake(404, false, 10))).rejects.toThrow();
  });
  it('中身が空なら失敗', async () => {
    await expect(fetchAudioData('a.mp3', fake(0, false, 0))).rejects.toThrow();
  });
});
