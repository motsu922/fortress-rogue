import { describe, it, expect } from 'vitest';
import { assignHero, newSave, sanitizeSave } from '../src/meta/collection';
import { decodeBackup, encodeBackup } from '../src/meta/cloudSave';
import { valleyHero } from '../src/meta/valleyStory';
import { HERO_LIST } from '../src/data/tanks';

describe('生活の終了と旧セーブの互換性',()=>{
  for(const source of ['端末','クラウド']) it(source+'から2人を手持ちに戻し、生活の効果は読み込まない',()=>{
    const old=newSave();
    old.artisans=[
      {uid:'theo',tank:'vulcan_titan',xp:7400,stars:4,skills:{}},
      {uid:'gonza',tank:'porter',xp:8200,stars:4,skills:{}},
    ];
    old.life={workshop:{ore:6,fish:3,meal:{dish:'grill',left:2},gems:{theo:'ruby'}}};
    const load=source==='端末'?sanitizeSave:(v:typeof old)=>decodeBackup(encodeBackup(v));
    const restored=load(load(old));
    expect(restored.artisans).toBeUndefined();
    expect(restored.life).toEqual(old.life);
    for(const [i,hero] of old.artisans.entries()){
      expect(restored.units.filter(u=>u.tank===hero.tank)).toEqual([expect.objectContaining(hero)]);
      expect(HERO_LIST.some(h=>h.id===hero.tank)).toBe(true);
      expect(assignHero(restored,hero.uid,i)).toBe(true);
      expect(valleyHero(restored,restored.team[i])).not.toHaveProperty('life');
    }
  });
});
