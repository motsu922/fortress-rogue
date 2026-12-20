import { describe, expect, it } from 'vitest';
import { stageAir } from '../src/background/stageAir';
import { battleTheme } from '../src/data/stageThemes';

describe('戦場の背景（DECISIONS 522）', () => {
  it('自由戦闘は大きなシードでも半数が追加背景になり、全10種が選べる', () => {
    const themes = Array.from({ length: 10000 }, (_, i) => battleTheme('dayMeadow', { seed: 712300000 + i, free: true }));
    expect(themes.filter(t => t === 'dayMeadow')).toHaveLength(5000);
    expect(new Set(themes).size).toBe(11);
  });
  it('遠征の深層でも全候補が出る。章の指定や対戦の背景は固定', () => {
    const themes = new Set(Array.from({ length: 1000 }, (_, i) => battleTheme('skyRuins', { seed: 712300000 + i, expeditionDepth: 7 })));
    expect(themes).toEqual(new Set(['skyRuins', 'graveyard', 'volcano', 'snowField', 'mistLair']));
    expect(battleTheme('dayMeadow', { seed: 712300001, storyId: '6-1' })).toBe('snowField');
    expect(battleTheme('dayMeadow', { seed: 712300001 })).toBe('dayMeadow');
  });
  it('専用の天気が優先され、草原・砂漠・夜にも別々の演出が付く', () => {
    expect(stageAir('dayMeadow')).toBe('leaves');
    expect(stageAir('desertRuins')).toBe('dust');
    expect(stageAir('nightMeadow')).toBe('glow');
    expect(stageAir('snowHighland')).toBe('snow');
    expect(stageAir('rainCanyon')).toBe('rain');
    expect(stageAir('graveyard')).toBe('mist');
    expect(stageAir('volcano')).toBe('ash');
  });
});
