import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** 音の箱（AudioContext）は src/audio/audio.ts の1つだけ（DECISIONS 455） */
describe('音の箱は1つだけ', () => {
  it('Phaser の音は作らない（noAudio）', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/audio:\s*\{\s*noAudio:\s*true\s*\}/);
  });
});
