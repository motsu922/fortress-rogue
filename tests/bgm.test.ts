import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BGM, TITLE_BGM, bgmForStage, bgmUrl } from '../src/data/bgm';
import { BOSS_STAGE, STAGES } from '../src/data/stages';

describe('戦闘のBGM', () => {
  it('どのステージにも曲が決まっていて、音源ファイルがある', () => {
    for (const s of [...STAGES, BOSS_STAGE]) {
      const id = bgmForStage(s.id);
      expect(BGM[id], s.id).toBeTruthy();
      expect(existsSync(`public/${bgmUrl(id)}`), id).toBe(true);
    }
    expect(bgmForStage('meadow', true)).toBe('arena');
    // ステージの6曲（草原・渓谷・高原・砦・浮遊島・魔物の巣）とも使われている（ボスは上の arena）
    expect(new Set([...STAGES, BOSS_STAGE].map((s) => bgmForStage(s.id))).size).toBe(6);
  });

  it('ループの長さ（元の WAV のサンプル数）が WAV と一致する', () => {
    for (const d of Object.values(BGM)) {
      // タイトルの曲・第2版の曲（前奏つき・短い曲）は元が MP3（次のテストで見る）
      if (TITLE_BGM.includes(d.id) || d.start !== undefined || d.once) continue;
      const wav = readFileSync(`art/source/audio/bgm_${d.id}.wav`);
      // data チャンクの大きさ / 2（16bit モノラル）
      const at = wav.indexOf('data');
      const bytes = wav.readUInt32LE(at + 4);
      expect(bytes / 2, d.id).toBe(d.samples);
      expect(wav.readUInt32LE(24), d.id).toBe(d.rate);
    }
  });

  it('第2版の曲：音源ファイルがあり、ループは40秒以上（短い曲は10秒以内）', () => {
    for (const d of Object.values(BGM)) {
      if (d.start === undefined && !d.once) continue;
      expect(existsSync(`public/${bgmUrl(d.id)}`), d.id).toBe(true);
      const sec = d.samples / d.rate;
      if (d.once) expect(sec, d.id).toBeLessThanOrEqual(10);
      else expect(sec, d.id).toBeGreaterThanOrEqual(40);
    }
  });

  it('タイトルの曲が3つあり、音源ファイルがある', () => {
    expect(TITLE_BGM.length).toBe(3);
    for (const id of TITLE_BGM) expect(existsSync(`public/${bgmUrl(id)}`), id).toBe(true);
  });
});
