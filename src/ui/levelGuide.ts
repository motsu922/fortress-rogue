import { MATERIALS } from '../data/materials';
import type { HeroUnit, SaveData } from '../meta/collection';
import { planSkillPoint } from '../meta/enhance';
import { catchUpLevel, maxLevel, unitLevel } from '../meta/progression';

/** 戦闘中の強化と、仲間一覧からの育成で同じ目標と消費内訳を示す。 */
export function levelGuide(save: SaveData, u: HeroUnit) {
  const target=Math.min(catchUpLevel(save),maxLevel(u));
  const support=unitLevel(u)<target ? '育成支援　Lv'+target+'までストーリー勝利で経験値 最大2倍' : '';
  const plan=planSkillPoint(save,u);
  if (!plan) return {support};
  const title=plan.total ? 'Lv'+plan.to+'へ　スキルポイント +'+plan.points : '次のスキルポイント　Lv'+plan.goal;
  const cost=plan.total ? plan.items.map(({book,count})=>MATERIALS[book].name.replace('の書','')+'×'+count).join('　')
    : '手持ちの書を使っても あと '+plan.missing+' XP';
  return {support,point:{plan,title,cost}};
}
