/**
 * 連鎖の相性（DECISIONS 162）。編成の3人で、誰の弾が誰を通ると何が起きるかを見積もる（画面の表示用・純粋関数）。
 * 撃つ人の向き不向き（まっすぐ飛ぶ銃は味方を通しやすい・山なりの弓や魔法はやや通しにくい・剣はほぼ撃たない）
 * × 通る味方の連鎖の強さ（R＜SR＜SSR）。
 */
import { linkFor, linkShort, LINK_TIER_NAME } from '../data/links';
import type { LinkDef, LinkTier } from '../data/links';
import { HERO_LIST, TANKS, weaponLabel } from '../data/tanks';
import type { TankDef, TankId } from '../data/tanks';
import { NINJAS } from '../data/synergies';
import { FIRE_USERS, FIRE_WEAPONS } from '../data/reactions';
import { WEAPONS } from '../data/weapons';

/** 撃つ人の向き不向き（0〜1） */
export function shooterFactor(def: TankDef): number {
  const shots = def.weapons.filter((w) => {
    const d = WEAPONS[w];
    return !(d.melee || d.leap || d.guard || d.instant || d.revive);
  });
  if (!shots.length) return 0;
  const base = def.base ?? def.id;
  if (base === 'phantom_mirage') return 1;
  if (base === 'guardian' || base === 'phantom') return 0.35;
  return 0.7;
}

export const CHAIN_VALUE: Record<LinkTier, number> = { R: 1, SR: 1.6, SSR: 2.4 };

export interface SynergyPair {
  shooter: TankId;
  ally: TankId;
  link: LinkDef;
  tier: LinkTier;
  score: number;
  text: string;
}

export function teamSynergy(team: TankId[]): { stars: number; score: number; pairs: SynergyPair[] } {
  const pairs: SynergyPair[] = [];
  for (const a of team)
    for (const b of team) {
      if (a === b && team.indexOf(a) === team.lastIndexOf(a)) continue;
      const da = TANKS[a];
      const db = TANKS[b];
      const l = linkFor(db.id, db.base);
      if (!l) continue;
      const tier = (db.rarity ?? 'R') as LinkTier;
      const score = shooterFactor(da) * CHAIN_VALUE[tier];
      if (score <= 0) continue;
      pairs.push({ shooter: a, ally: b, link: l, tier, score, text: `${LINK_TIER_NAME[tier]}「${l.name}」${linkShort(l)}` });
    }
  pairs.sort((x, y) => y.score - x.score);
  // 1人の弾に乗るのは2人まで：撃つ人ごとに上位2つだけ数える
  const per = new Map<TankId, number>();
  let score = 0;
  for (const p of pairs) {
    const n = per.get(p.shooter) ?? 0;
    if (n >= 2) continue;
    per.set(p.shooter, n + 1);
    score += p.score;
  }
  const stars = Math.max(1, Math.min(5, Math.round(score / 2.2)));
  return { stars, score, pairs };
}

export interface PartyHint {
  title: string;
  text: string;
}

/** 未所持も含め、今ある技を組み合わせられる相手を1人ずつ数える。 */
export function partnersOf(id: TankId) {
  return HERO_LIST.flatMap(hero => {
    const hint = pairHint(id, hero.id);
    return hint ? [{ id: hero.id, ...hint }] : [];
  });
}

/** 技や特性から使い方を案内するだけ。戦闘中の発動条件や効果は増やさない。 */
function roleHint(support: TankDef, partner: TankDef): PartyHint | undefined {
  const weapons = partner.weapons;
  if (support.weapons.includes('ally_throw') && (partner.catLanding || weapons.some(id=>WEAPONS[id].leap?.damage))) {
    return { title: '接近', text: '仲間投げで間合いを詰めて、着地した仲間の近接攻撃を狙う' };
  }
  const gun = weapons.includes('bullet') || weapons.includes('bullet_pierce') || weapons.includes('rail');
  if (gun) {
    if (support.intercept) return { title: '護衛', text: support.name + 'に攻撃を肩代わりしてもらい、近くから銃で頭を狙う' };
    if (support.weapons.includes('vine_bind')) return { title: '足止め', text: '蔓縛りで群れを止めてから、銃で頭を狙う' };
    if (support.weapons.includes('root_arrow')) return { title: '狙撃', text: '影縫いの矢で移動を封じてから、銃で頭を狙う' };
  }
  if (support.weapons.includes('bulwark')) {
    const arc = weapons.find(id => id === 'split' || id === 'airstrike' || id === 'starmine' || id === 'thunder_spear');
    if (arc) return { title: '壁越し', text: '壁で敵の射線を切り、上から「' + weaponLabel(partner, arc, WEAPONS[arc].name) + '」を狙う' };
  }
  if (support.weapons.includes('repair') && partner.intercept) {
    return { title: '回復', text: '肩代わりで傷ついた' + partner.name + 'を「' + weaponLabel(support, 'repair', WEAPONS.repair.name) + '」で回復' };
  }
  if (support.flagBearer && weapons.some(id => WEAPONS[id].warhead.turret)) {
    return { title: '増援', text: support.name + 'の近くで追加の手番をもらい、使い魔を置き直す' };
  }

}

/** 2人の技の相性。並び順には依存しない。 */
export function pairHint(first: TankId, second: TankId): PartyHint | undefined {
  if (first === second) return;
  if (NINJAS.includes(first) && NINJAS.includes(second)) {
    return { title: '追撃', text: '居合い・一閃・跳び掛かりに、動ける忍者が各手番1回まで追撃' };
  }
  const pair = [first, second];
  const other = (who: TankId) => first === who ? second : first;
  const has = (who: TankId) => pair.includes(who);
  if (has('glen') && has('powder_alchemist')) return { title: '変身', text: 'ボルカの火の海でもグレンが火竜に変身。火竜の巣の炎でボルカの攻撃も強化' };
  if (has('setsuna') && has('frost_witch')) return { title: '変身', text: 'フリージアが凍らせた地面を白狼で駆け、そばの仲間をかばう' };
  if (has('flower_fairy')) {
    const friend = other('flower_fairy');
    if (friend === 'smoke_alchemist') return { title: '毒の雲', text: '雲の毒を広げると、開花で多くの敵に追加ダメージ' };
    if (friend === 'frost_witch') return { title: '凍結', text: '凍結とスロウを重ね、開花の威力を上げる' };
    if (friend === 'shadow_hunter' || friend === 'drax_hunter') return { title: '足止め', text: '移動封じも弱点の印も、開花の威力を上げる' };
    if (friend === 'harmonia') return { title: '眠り', text: '子守歌で眠らせて開花。眠りを解かずに全員を攻撃' };
  }
  const summon = (id: TankId) => ['abyss_knight', 'marionetta', 'anemone', 'zakar'].includes(id);
  if (pair.every(summon)) {
    if (has('marionetta')) return { title: '総攻撃', text: '千の糸の号令で影の兵を含む味方の使い魔が一斉射撃' };
    if (has('abyss_knight')) return { title: '魂喰い', text: '味方の召喚物が倒されるとヴァルゼスのHPが10%戻る' };
  }
  if (has('magnet_tinker') && (has('firework_maker') || has('star_princess') || has('powder_alchemist'))) {
    return { title: '集敵', text: '大磁石で敵を集めてまとめて爆破。磁力の印で威力アップ' };
  }
  if (has('magnet_tinker') && has('anemone')) return { title: '集敵', text: '大磁石で敵を使い魔の射程に集め、撃ち続ける' };
  if (has('vulcan_titan') && shooterFactor(TANKS[other('vulcan_titan')]) >= 0.7) {
    return { title: '改造', text: '改造薬で味方の次の一発に分裂や追尾を付ける' };
  }
  if (has('porter') && (has('crimson_sword') || has('seraph_knight'))) return { title: '突撃', text: '仲間投げで前線へ送り、近接攻撃を狙う' };
  if (has('magnet_tinker') && has('glen')) return { title: '集敵', text: '大磁石で敵を集め、火竜の咆哮の扇に収める' };
  if (has('magnet_tinker') && has('vulcan')) return { title: '集敵', text: '大磁石で敵を集め、流星をまとめて当てる' };
  if (has('shadow_hunter') && has('anemone')) return { title: '足止め', text: '影縫いで人形の射程から逃がさず、集中攻撃する' };
  if (has('shadow_hunter') && has('cat_blades')) return { title: '足止め', text: '影縫いで敵を止め、弧を描く斬撃の着地点を狙いやすくする' };
  if (has('dragonblood') && has('sakura_miko')) return { title: '逆鱗', text: '前で攻撃を受けたガルドを桜の結界で回復し、逆鱗を狙う' };
  if (has('harmonia') && has('marionetta')) return { title: '総攻撃', text: '子守歌で敵の動きを止めて騎士をそろえ、号令で一斉攻撃' };
  if (has('life_mage')) {
    if (has('flag_captain')) return { title: '連続', text: '旗でもらった手番なら、命の灯火のHPを払わずにもう1回動ける' };
    if (['seraph_knight', 'medic', 'twilight_priest', 'flower_fairy', 'sakura_miko'].includes(other('life_mage'))) {
      return { title: '再燃', text: '味方がイグニスを回復しても、次の再燃に回復前の威力が残る' };
    }
  }
  if (has('seraph_knight')) {
    if (has('crimson_sword')) return { title: '背水', text: '不死の加護でHP1に踏みとどまり、盾で守られたまま背水の一撃' };
    if (NINJAS.includes(other('seraph_knight')) || has('storm_dragoon')) return { title: '光翼', text: '天翔の加護で羽をもらって突撃。羽が残っていれば光が追撃' };
  }
  if (has('smoke_alchemist') && (has('olga') || has('storm_dragoon') || has('vulcan'))) {
    return { title: '感電', text: '弱点の印を付けると雷が優先して跳び、連鎖の威力が1.5倍' };
  }
  const fire = pair.find(id => FIRE_USERS.includes(id) || TANKS[id].weapons.some(w => FIRE_WEAPONS.includes(w)));
  if (fire && has('frost_witch')) return { title: '溶解', text: '凍った敵に炎の攻撃を当てると、凍結を解いて威力1.5倍' };
  if (fire && has('smoke_alchemist')) return { title: '引火', text: '毒を付けた敵に炎の攻撃を当てて、残った毒をまとめて与える' };
  if (has('olga') && TANKS[other('olga')].weapons.some(w => WEAPONS[w].warhead.blastRadius >= 30 && WEAPONS[w].warhead.damage > 0)) {
    return { title: '大爆発', text: '師の教えで次の攻撃が1.5倍、爆発半径が1.25倍。技の待ちも短縮' };
  }
  if (has('shino') && (has('flag_captain') || has('harmonia'))) return { title: '連続', text: '追加の手番で、煙幕の直後に強化された一閃を狙える' };
  if (has('abyss_knight') && NINJAS.includes(other('abyss_knight'))) return { title: '影討ち', text: '魂の刻印がある敵を斬ると、影の兵が1体追撃' };
  if (has('smoke_alchemist') && has('drax_hunter')) return { title: '弱点', text: '薬瓶で弱点の印を付けてから、竜狩りの銛を狙う' };
  if (has('dragonblood') && has('medic')) return { title: '逆鱗', text: '受けたダメージをためたまま回復して、逆鱗を解放' };
  if (has('guardian') && (has('storm') || has('vulcan'))) return { title: '守護', text: '後ろからアルトを通して撃つと、コンボで威力が上がる' };
  if (has('elf_archer') && has('storm')) return { title: '追尾', text: 'ミントの矢をリーフェに通して、敵へ曲がる矢に' };
  if (has('sakura_miko') && (has('firework_maker') || has('star_princess'))) return { title: '散弾', text: 'サクヤを通して撃つと桜の加護で弾が分かれる' };
  if (has('harmonia') && has('gambler')) return { title: '再挑戦', text: 'アンコールでもう一度サイコロを振る' };
  return roleHint(TANKS[first], TANKS[second]) ?? roleHint(TANKS[second], TANKS[first]);
}

export function partyHints(team: readonly TankId[]) {
  return team.flatMap((a, i) => team.slice(i + 1).flatMap(b => {
    const hint = pairHint(a, b);
    return hint ? [{ a, b, ...hint }] : [];
  }));
}
