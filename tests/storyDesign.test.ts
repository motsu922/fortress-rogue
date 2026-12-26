import { describe, expect, it } from 'vitest';
import { storyStage } from '../src/data/story';

describe('ストーリーのステージの作り（DECISIONS 426）', () => {

  it('ラッキは 5-2 のあとで仲間に', () => {
    expect(storyStage('5-2')!.joins).toBe('gambler');
  });
});
