import type { TankId } from './tanks';

/**
 * 日替わり・大発生・週替わりのイベントで使う雑魚の種類と、その見た目の魔物（DECISIONS 337・752）。
 */
export type MobKind = 'goblin' | 'skeleton' | 'bomber' | 'orc' | 'wolf' | 'harpy' | 'slime' | 'shield' | 'archer' | 'king_slime' | 'mimic' | 'gem_lizard' | 'azure_lizard' | 'crystal_king';

export interface MobDef {
  kind: MobKind;
  /** 見た目に使う魔物（絵・当たり判定の大きさ） */
  look: TankId;
  name: string;
  maxHp: number;
  /** 1回の殴りのダメージ */
  attack: number;
  /** 殴る間隔（戦闘の時計が進んでいる秒） */
  every: number;
  /** 歩く速さ（px/秒） */
  speed: number;
  /** 不死：1回だけ起き上がる（最大HPに対する割合）。倒れてから reviveTurns ターンたってから（DECISIONS 340） */
  reviveOnce?: number;
  reviveTurns?: number;
  /** 爆弾：届いたら自爆する（ダメージ・爆風の半径） */
  bomb?: { damage: number; radius: number };
  /** 空を飛ぶ：地形の上をこの高さで飛び、段差に関係なく近づく。届いたら舞い降りてつつく（DECISIONS 341） */
  fly?: number;
  /** 跳ねて進む：この間隔（秒）で前へ跳ぶ。跳んでいない間は止まっている（DECISIONS 345） */
  hop?: number;
  /** 盾：正面（向いている側）の、頭より下への直撃をこの倍率に減らす。上からの弾・爆風は防げない（DECISIONS 349） */
  shield?: number;
  /** 弓：相手からこの横の距離まで近づいたら止まり、矢を射る（DECISIONS 349） */
  ranged?: number;
  /** 分かれる：HPで倒れると、この雑魚が count 体その場に出てくる（落ちたときは出ない。DECISIONS 349） */
  split?: { kind: MobKind; count: number };
  /** 宝箱（ミミック）：動かず攻撃もしない。倒すと必ず SR 以上の装備を落とす。波の全滅・勝ち負けには数えない（DECISIONS 349） */
  treasure?: boolean;
  /**
   * レア敵（DECISIONS 478）：段（1〜3）・殻（頭以外へのダメージの倍率）・味方の手番が flee 回たつと逃げる・
   * 逃げ足（味方から離れる）・子分を呼ぶ。倒したときのごほうびは data/rare.ts
   */
  rare?: { tier: 1 | 2 | 3; shell: number; flee: number; calls?: { kind: MobKind; count: number } };
}

export const MOBS: Record<MobKind, MobDef> = {
  // DECISIONS 349：盾の絵は盾ゴブリンに回し、ふつうのゴブリンは呪術師の絵にした
  goblin: { kind: 'goblin', look: 'goblin_shaman', name: 'ゴブリン', maxHp: 140, attack: 30, every: 1.2, speed: 90 },
  skeleton: { kind: 'skeleton', look: 'skeleton_warrior', name: '骸骨兵', maxHp: 120, attack: 34, every: 1.4, speed: 75 }, // 起き上がりはやめた（有輝さん「起き上がりは基本廃止で」。DECISIONS 670）
  bomber: { kind: 'bomber', look: 'goblin_bomber', name: '爆弾ゴブリン', maxHp: 90, attack: 0, every: 1, speed: 120, bomb: { damage: 110, radius: 44 } },
  orc: { kind: 'orc', look: 'orc_warrior', name: 'オーク', maxHp: 420, attack: 70, every: 1.6, speed: 60 },
  // DECISIONS 341：速い狼（体力は低いが、すぐ届いて小刻みに噛む）・空を飛ぶハーピー（段差も穴も越えてくる）
  wolf: { kind: 'wolf', look: 'wolf', name: '灰色狼', maxHp: 90, attack: 18, every: 0.7, speed: 210 },
  // DECISIONS 345：序盤のスライム。いちばん弱い。跳ねて進む（平均するとゴブリンより遅い）
  slime: { kind: 'slime', look: 'slime', name: 'スライム', maxHp: 70, attack: 14, every: 1.1, speed: 120, hop: 0.9 },
  harpy: { kind: 'harpy', look: 'harpy', name: 'ハーピー', maxHp: 110, attack: 26, every: 1.2, speed: 130, fly: 34 },
  // DECISIONS 349：倒し方を変えないといけない雑魚
  shield: { kind: 'shield', look: 'goblin_shield', name: '盾ゴブリン', maxHp: 150, attack: 26, every: 1.3, speed: 70, shield: 0.2 },
  archer: { kind: 'archer', look: 'goblin_archer', name: 'ゴブリン弓兵', maxHp: 80, attack: 18, every: 2, speed: 85, ranged: 190 },
  king_slime: { kind: 'king_slime', look: 'king_slime', name: 'キングスライム', maxHp: 300, attack: 30, every: 1.3, speed: 110, hop: 1.3, split: { kind: 'slime', count: 2 } },
  mimic: { kind: 'mimic', look: 'mimic', name: 'ミミック', maxHp: 220, attack: 0, every: 1, speed: 0, treasure: true },
  // レア敵（DECISIONS 478。数値は仮）：殴らない。硬い殻で頭以外はほとんど効かず、しばらくすると逃げる
  gem_lizard: { kind: 'gem_lizard', look: 'gem_lizard', name: '宝晶トカゲ', maxHp: 160, attack: 0, every: 1, speed: 70, treasure: true, rare: { tier: 1, shell: 0.06, flee: 3 } },
  azure_lizard: { kind: 'azure_lizard', look: 'azure_lizard', name: '蒼晶トカゲ', maxHp: 220, attack: 0, every: 1, speed: 110, hop: 0.8, treasure: true, rare: { tier: 2, shell: 0.04, flee: 2 } },
  crystal_king: { kind: 'crystal_king', look: 'crystal_king', name: '晶王竜', maxHp: 700, attack: 0, every: 1, speed: 55, treasure: true, rare: { tier: 3, shell: 0.03, flee: 4, calls: { kind: 'gem_lizard', count: 2 } } },
};
