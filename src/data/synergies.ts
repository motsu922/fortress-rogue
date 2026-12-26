import type { TankId } from './tanks';

// DECISIONS 556。連携の値は実機確認まで仮。追撃は追撃を呼ばない。
export const TEAM_PLAY = {
  flower: {
    maxSeeds: 3, healPerStatus: 0.12, wake: 100, pollenPoison: { turns: 2, damage: 30 },
    pollenSeeds: 2, pollenRadiusMult: 1.2, healPerSeed: 0.05, // フローラ自身の花粉と開花（仮）
  },
  shadow: { mark: 1.25, assist: 0.65, heal: 0.1, volley: 0.65 },
  wing: { shield: 0.2, reflect: 0.4, rescue: 0.2, selfHeal: 0.15, attack: 1.2, assist: 165 },
  ninja: { assist: 125 },
  rekindleHeal: 0.15,
  tuneBoost: 1.1,
  tuneShield: 0.10, // ネジの整備で守る相手の最大HP比（DECISIONS 699）
} as const;

export const NINJAS: readonly TankId[] = ['shino', 'phantom', 'cat_blades'];

// おすすめ例。効果の判定に編成名や3人の一致は使わない。
// 順番はティア測定時に各英雄で比較枠と異なる最初の組を選ぶため固定。
export const TEAM_EXAMPLES: readonly { members: readonly [TankId, TankId, TankId]; text: string }[] = [
  { members: ['flower_fairy', 'smoke_alchemist', 'frost_witch'], text: '毒・眠り・凍結などを重ね、開花で敵全員を攻撃' },
  { members: ['abyss_knight', 'anemone', 'marionetta'], text: '影や使い魔をそろえて一斉射撃' },
  { members: ['seraph_knight', 'crimson_sword', 'storm_dragoon'], text: '守りの羽をもらって前線へ飛び込む' },
  { members: ['olga', 'firework_maker', 'magnet_tinker'], text: '敵を集め、師の教えで花火を大きく' },
  { members: ['life_mage', 'flag_captain', 'seraph_knight'], text: '聖域と旗で連続行動を支える' },
  { members: ['shino', 'phantom', 'cat_blades'], text: '斬り込んだ敵に仲間の忍者が追撃' },
  { members: ['star_princess', 'magnet_tinker', 'firework_maker'], text: '集めた敵に流星と大輪の花火' },
  { members: ['zakar', 'abyss_knight', 'marionetta'], text: '冥府の兵と影も一斉射撃に参加' },
  { members: ['harmonia', 'flag_captain', 'shino'], text: '旗とアンコールで再び居合い斬り' },
  { members: ['storm_dragoon', 'olga', 'smoke_alchemist'], text: '弱点の印を狙って雷で感電' },
  { members: ['frost_witch', 'life_mage', 'crimson_sword'], text: '凍った敵に再燃や炎の剣で溶解' },
  { members: ['guardian', 'storm', 'vulcan'], text: '騎士が守り、弓と魔法でコンボ' },
  { members: ['vulcan_titan', 'quick_gunner', 'iron_gunner'], text: '弾を改造して連射と貫通を強化' },
  { members: ['phantom_mirage', 'shadow_hunter', 'twilight_priest'], text: '足を止めて攻撃を強め、狙撃する' },
  { members: ['medic', 'dragonblood', 'baldo'], text: '守りを固めて逆鱗をため、回復' },
  { members: ['elf_archer', 'storm', 'guardian'], text: '盾が受け止め、蔓で縛った群れを弓で射抜く' },
  { members: ['anemone', 'marionetta', 'zakar'], text: '使い魔と冥府の兵を並べ、号令で一斉射撃' },
  { members: ['sakura_miko', 'firework_maker', 'star_princess'], text: '桜の加護で花火と星を散らす' },
  { members: ['glen', 'powder_alchemist', 'smoke_alchemist'], text: '火の海で火竜化、毒をまいた敵に引火' },
  { members: ['setsuna', 'frost_witch', 'flower_fairy'], text: '凍る大地で白狼化、凍結とスロウに開花' },
  { members: ['powder_alchemist', 'smoke_alchemist', 'frost_witch'], text: '毒には引火、凍結には溶解' },
  { members: ['gambler', 'olga', 'harmonia'], text: '師の教えと再行動で大当たりを狙う' },
  { members: ['porter', 'crimson_sword', 'seraph_knight'], text: '仲間投げで前線へ送り、羽で守る' },
  { members: ['drax_hunter', 'shadow_hunter', 'smoke_alchemist'], text: '移動封じと弱点の印で竜狩り' },
];
