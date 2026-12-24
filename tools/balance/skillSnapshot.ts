// 比較元の作業コピーで実行する。ゲーム内の実効技と同じ手順で進化前の数値を保存。
import { writeFileSync } from 'node:fs';
import { HERO_LIST } from '../../src/data/tanks';
import { WEAPONS } from '../../src/data/weapons';
import { styledWeapons } from '../../src/data/basicStyles';
import { DEFAULT_DELAYS } from '../../src/data/delays';
import { cooldownTurns } from '../../src/data/turns';
import { masterSkill } from '../../src/data/skillMastery';
import { skillStats } from '../../src/ui/skillInfo';

const records = HERO_LIST.flatMap(h => {
  const ws = styledWeapons(h, {}, WEAPONS);
  return h.weapons.map(id => {
    const w = ws[id] ?? WEAPONS[id];
    const base = skillStats(w, {
      firepower: 1, lv: 1, turnCd: cooldownTurns(w, DEFAULT_DELAYS), defense: h.defense,
    }).join('　');
    return [h.id + '/' + id, { base, label: masterSkill(h.id, w).mastery.label }];
  });
});
writeFileSync(process.argv[2], JSON.stringify(Object.fromEntries(records), null, 2) + '\n');
