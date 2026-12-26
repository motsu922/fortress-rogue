/**
 * その面に出る敵の守り（甲殻・重装・厚皮。DECISIONS 721）と、それに向く仲間。ステージの画面と編成の画面で、
 * 誰を連れて行くかを考える手がかりに出す（DECISIONS 752）。
 */
import { ARMOR_KINDS, armorOf, type ArmorKind } from '../data/foeArmor';
import { BOSS_ARTS } from '../data/bossArts';
import { FIELD_FOES } from '../data/scroll';
import { STORY_STAGES, storyStage } from '../data/story';
import { TANKS, type TankId } from '../data/tanks';
import { BREAKERS, energyOf, scales } from '../data/valleyEnergy';
import { makeValleyHero } from '../data/valleyKit';
import { retinueCount } from './valleyStory';

export function stageArmor(stageId: string): ArmorKind[] {
  const stage = storyStage(stageId);
  if (!stage) return [];
  const rank = STORY_STAGES.indexOf(stage), local = FIELD_FOES[stage.stageId] ?? [], boss = BOSS_ARTS[stageId];
  const ids: string[] = stage.enemies.filter((_, i) => !boss || i).map(e => e.id);
  // 取り巻きは、敵1体につき retinueCount 体が順に出る（makeValleyStage と同じ並び）
  for (let n = 0; n < Math.min(local.length, stage.enemies.length + retinueCount(rank) - 1); n++) ids.push(local[n]);
  return ARMOR_KINDS.filter(kind => ids.some(id => armorOf(id, rank)?.kind === kind));
}

const memo = new Map<TankId, ArmorKind[]>();
/** その英雄の技が向く守り。甲殻＝手数の技、重装＝重い一撃（か、守りを外す技）、厚皮＝重い技 */
export function heroBreaks(tank: TankId): ArmorKind[] {
  let out = memo.get(tank);
  if (!out) {
    const moves = makeValleyHero(TANKS[tank]).kit!.moves.slice(1).filter(scales).map(m => energyOf(tank, m));
    const heavy = moves.filter(e => e.cost >= 5), breaker = BREAKERS.includes(tank);
    const fits = { shell: moves.some(e => e.hits >= 4), plate: breaker || heavy.some(e => e.hits === 1), hide: breaker || heavy.length > 0 };
    memo.set(tank, out = ARMOR_KINDS.filter(k => fits[k]));
  }
  return out;
}
