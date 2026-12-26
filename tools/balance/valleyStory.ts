/**
 * 見下ろし戦の物語12章を、本物の育成で通して測る（DECISIONS 743・745）。
 * 1面ずつ1回で勝って進んだときの経験値・書・石・金貨・装備をセーブに入れ、レベル・技レベル・装備・強化を育てた状態で各面を戦う。
 * 含めない：周回・放置育成・魂の覚醒・他モードの報酬（＝いちばん控えめな育成）。
 *
 *   bash tools/balance/valleyStory.sh [編成,編成,編成] …    … 全72面を章ごとに集計（1編成およそ1分）
 *   node /tmp/vs.mjs storm,guardian,medic 0 1 real auto       … 編成 分割の番号 分割数 real|none（none＝無育成） auto|call [面,面…]
 *
 * auto＝おまかせ、call＝技を指示する人の代わり（tests/helpers/valleyCaller.ts。狙い撃ちと回避はしない）。
 * 240秒で決着しない戦いは「長引き」と数える（ゲームには時間制限が無い）。
 */
import { ScrollBattle } from '../../src/core/scrollBattle';
import { gearById, equipBest, addMaterials, addUnit, newSave, type HeroUnit } from '../../src/meta/collection';
import { caller } from '../../tests/helpers/valleyCaller';
import { STORY_STAGES } from '../../src/data/story';
import { TANKS, type TankId } from '../../src/data/tanks';
import { claimDrops } from '../../src/meta/drops';
import { battleMaterials, canEnhanceGear, enhanceGear, planBooks, useBooks } from '../../src/meta/enhance';
import { gearPlus, type GearItem } from '../../src/meta/gear';
import { battleXp, giveXp, raiseSkill, skillLevelOf, skillPointsLeft, unitLevel } from '../../src/meta/progression';
import { battleReward } from '../../src/meta/rewards';
import { makeValleyStage, valleyDrops, valleyGoal, valleyHero } from '../../src/meta/valleyStory';

const [, , ids = 'storm,guardian,medic', part = '0', parts = '1', mode = 'real', who = 'auto', only = ''] = process.argv;
const party = ids.split(',') as TankId[], SEEDS = 6;
for (const id of party) if (!TANKS[id]) throw new Error('いない英雄：' + id);

const save = newSave();
for (const t of party) if (!save.units.some(u => u.tank === t)) addUnit(save, t);
save.team = party.map(t => ({ tank: t, pilot: null, unit: save.units.find(u => u.tank === t)!.uid, gear: null, weapon: null, armor: null }));
const units = party.map(t => save.units.find(u => u.tank === t)!);
const worn = () => save.team.flatMap(t => [t.weapon, t.armor, t.gear]).map(x => gearById(save, x)).filter((g): g is GearItem => !!g);

/** 書は経験値の低い英雄から、技は低い順に均等、装備は「最強」ボタン、石は強化値の低い装備から */
function grow() {
  for (;;) {
    const u = [...units].sort((a, b) => a.xp - b.xp)[0], plan = planBooks(save, u).items[0];
    if (!plan || !useBooks(save, u, plan.book, 1).used) break;
  }
  for (const u of units) while (raiseLowest(u));
  for (let i = 0; i < party.length; i++) equipBest(save, i);
  for (;;) {
    const g = worn().filter(x => canEnhanceGear(save, x.uid)).sort((a, b) => gearPlus(a) - gearPlus(b))[0];
    if (!g || enhanceGear(save, g.uid) === null) break;
  }
}
function raiseLowest(u: HeroUnit) {
  return skillPointsLeft(u) > 0 && [...TANKS[u.tank].weapons].reverse().sort((a, b) => skillLevelOf(u, a) - skillLevelOf(u, b)).some(w => raiseSkill(u, w));
}

grow();
STORY_STAGES.forEach((s, i) => {
  if (i % +parts === +part && (!only || only.split(',').includes(s.id))) {
    let win = 0, lost = 0, hp = 0;
    const times: number[] = [];
    for (let k = 0; k < SEEDS; k++) {
      const stage = makeValleyStage(save, s.id, 100 + k * 37);
      if (mode === 'none') { const raw = newSave(); stage.party = party.map(tank => valleyHero(raw, { tank, pilot: null } as (typeof save.team)[number])); }
      const g = new ScrollBattle(true, stage);
      g.input({ kind: 'energy' });
      const call = caller(g);
      for (let t = 0; t < 240 * 120 && g.state === 'play'; t++) { if (who === 'call') call(); g.step(); g.events.length = 0; }
      if (g.state === 'won') { win++; times.push(g.time); } else if (g.state === 'lost') lost++;
      hp += g.heroes.reduce((a, h) => a + h.hp / h.maxHp, 0) / party.length;
    }
    times.sort((a, b) => a - b);
    const gear = worn(), plus = gear.reduce((a, g) => a + gearPlus(g), 0) / Math.max(1, gear.length);
    console.log([s.id, 'Lv' + units.map(unitLevel).join('/'), '技' + units.map(u => TANKS[u.tank].weapons.map(w => skillLevelOf(u, w)).join('')).join('/'),
      `装備${gear.length}個 平均+${plus.toFixed(1)}`, `${win}/${SEEDS}勝`, `全滅${lost}`, `長引き${SEEDS - win - lost}`, `${times[times.length >> 1]?.toFixed(0) ?? '-'}秒/目標${valleyGoal(s)}`, `残HP${(hp / SEEDS * 100).toFixed(0)}%`].join('\t'));
  }
  const kills = s.enemies.length, seed = 7000 + i * 13, stage = makeValleyStage(save, s.id, seed);
  for (const u of units) giveXp(u, battleXp(true, Math.round(kills / party.length)));
  addMaterials(save, battleMaterials(seed, { win: true, difficulty: s.difficulty, storyId: s.id, kills, boss: s.boss }));
  save.coins += battleReward(true, s.difficulty, kills, { perfectHits: 0, kills });
  const beaten = { stage, state: 'won', heroes: party, enemies: stage.foes.map(f => ({ ...f, hp: 0 })) } as unknown as ScrollBattle;
  claimDrops(save, seed, valleyDrops(beaten, { difficulty: s.difficulty, story: { stageId: s.id } }));
  grow();
});
