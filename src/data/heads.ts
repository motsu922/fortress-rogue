import type { LocalRect } from './tanks';

/**
 * 頭の当たり（クリティカル）の範囲を、キャラの絵に合わせて決める表（DECISIONS 474）。
 *
 * - 座標は戦闘の当たり判定と同じ世界座標（UNIT_SIZE で拡大した後）。x は前方が正、y は足元が0で上が負。
 * - 各キャラの待機の絵（public/sprites のシート）に重ねて、顔と髪（帽子・兜は頭にかぶさる部分まで）を囲んだ。
 *   帽子の先・羽根飾り・長い髪・杖の先は入れない。
 * - 体の当たり判定（hitbox）の中に収める（はみ出すと、頭だけに当たる弾が素通りする）。
 *   頭が体の当たり判定の外まで出ている魔物（灰色狼・ハーピー・地竜・雷の子竜など）は、当たり判定の中の頭の側だけにした。
 * - ここに無いキャラ（絵の無い旧職業）は tanks.ts の weakPoints のまま。
 * - 仮の数字：有輝さんの確認待ち。
 */
const r = (x: number, y: number, w: number, h: number, label = '頭'): LocalRect[] => [{ x, y, w, h, label }];

/** 英雄の頭（ちびキャラの顔と髪）。ほとんどの英雄はこの位置にそろっている */
const HERO = r(-6, -31, 12, 13);

export const HEAD_FIT: Record<string, LocalRect[]> = {
  // レア敵（DECISIONS 478）：紫晶竜の頭を、小さくした絵に合わせて縮めた
  gem_lizard: [{ x: 4, y: -40, w: 24, h: 29, label: '頭' }],
  azure_lizard: [{ x: 7, y: -36, w: 24, h: 28, label: '頭' }],
  crystal_king: [{ x: 10, y: -84, w: 38, h: 42, label: '頭' }],
  // 英雄（基本の位置）
  storm: HERO, phantom: HERO, vulcan_titan: HERO, medic: HERO, commander: HERO, vulcan: HERO, phantom_mirage: HERO,
  crimson_sword: HERO, dragonblood: HERO, abyss_knight: HERO, seraph_knight: HERO, elf_archer: HERO, shadow_hunter: HERO,
  moon_witch: HERO, smoke_alchemist: HERO, anemone: HERO, iron_gunner: HERO, cat_blades: HERO, shadow_assassin: HERO,
  hood_sword: HERO, shino: HERO, glen: HERO, setsuna: HERO, sakura_miko: HERO, twilight_priest: HERO, flower_fairy: HERO, powder_alchemist: HERO,
  quick_gunner: HERO, magic_marksman: HERO, acrobat: HERO, harmonia: HERO, marionetta: HERO, gambler: HERO,
  shadow_guard: HERO, drax: HERO, abyss_summoner: HERO,
  drax_hunter: HERO, zakar: HERO, baldo: HERO, olga: HERO,
  // 組み合わせで活きる新しい4人（DECISIONS 480）：イグニス・レオナは専用の絵、マグナはクロノアの絵（練り直し中で使っていない絵）
  life_mage: HERO, flag_captain: HERO,
  firework_maker: HERO, // 専用の絵に作り直した（DECISIONS 568）
  magnet_tinker: r(-6, -29, 12, 13),
  // 英雄（絵の頭の位置が違う人）
  guardian: r(-5, -31, 12, 13), // 兜の中の顔がやや前
  porter: r(-5, -32, 12, 13), // 大柄で顔が前
  saint: r(-6, -30, 12, 13),
  star_princess: r(-6, -30, 12, 13), // 冠の下
  moon_huntress: r(-6, -30, 12, 13),
  clock_tinker: r(-6, -30, 12, 13),
  rookie_guard: r(-5, -30, 12, 13),
  time_alchemist: r(-6, -29, 12, 13),
  gold_alchemist: r(-6, -29, 12, 13),
  storm_dragoon: r(-6, -28, 12, 13), // 兜が高い
  cannon_princess: r(-6, -28, 12, 13), // 冠が大きい
  frost_witch: r(-5, -27, 12, 13), // 帽子が大きく顔が低い
  dusk_mage: r(-6, -26, 12, 13), // 帽子が大きく顔が低い
  apprentice_mage: r(-6, -25, 12, 13), // 帽子が大きく顔が低い
  // 魔物（頭の位置が絵ごとに違う）
  goblin_archer: r(-6, -25, 12, 11),
  goblin_bomber: r(-6, -25, 12, 12),
  goblin_shaman: r(-5, -22, 11, 12), // 頭蓋の面（羽根飾りは入れない）
  goblin_shield: r(-7, -27, 12, 12),
  orc_warrior: r(-4, -37, 15, 13), // 顔が前に出ている（とさかは入れない）
  orc_chief: r(-3, -40, 16, 14),
  necromancer: r(-5, -30, 13, 12),
  skeleton_warrior: r(-4, -34, 13, 12),
  harpy: r(2, -27, 8, 8), // 頭は当たり判定の右上の外まで出ている
  dark_elf_sniper: r(-4, -33, 12, 10),
  troll: r(2, -31, 13, 13), // 前かがみで頭が前・低い
  wisp: r(0, -24, 8, 12), // 描き直しで顔が右（前）側になった（602）
  wolf: r(7, -16, 6, 12), // 頭は前（当たり判定の前の端まで）
  slime: r(-3, -14, 11, 9), // 目のあたり
  king_slime: r(-1, -17, 14, 12), // 目のあたり
  mimic: r(-7, -21, 14, 9, '蓋'),
  dragonblood_soldier: r(2, -37, 11, 14),
  earth_drake: r(9, -16, 6, 10), // 頭は当たり判定の前の外。前の端だけ
  thunder_wyvern: r(5, -24, 5, 11), // 頭は当たり判定の右の外。首の付け根だけ
  dragon_hunter_archer: r(-4, -31, 12, 11),
  dragonbone_warrior: r(-1, -32, 10, 14), // 竜の頭骨
  dragonblood_shaman: r(-4, -27, 12, 11),
  dragonblood_chief: r(-3, -40, 16, 15),
  // 第四部の3体の専用の絵（DECISIONS 482。それまでは元の魔物の色違い）
  dragon_soulfire: r(1, -18, 8, 11), // 竜の頭の形の炎。顔は前（当たり判定の前の端まで）
  // ボス（DECISIONS 605）：大きく凶悪に描き直した絵（約1.3倍で表示）に合わせた。体の当たりは tanks.ts の hitbox
  dragon: r(42, -124, 38, 38, '竜の頭'), // 頭は前。当たり判定の前の端まで
  cyclops: r(-6, -130, 20, 18, '目'),
  golem: r(-14, -118, 30, 28), // 目の光る顔
  hydra: [
    { x: 32, y: -222, w: 50, h: 40, label: '首' },
    { x: 60, y: -167, w: 50, h: 32, label: '首' },
    { x: 60, y: -112, w: 50, h: 35, label: '首' },
    { x: -6, y: -164, w: 36, h: 28, label: '首' },
  ],
  dragonblood_giant: r(-6, -138, 40, 40), // 角のある頭
  dragonblood_hydra: [
    { x: 28, y: -205, w: 50, h: 42, label: '頭' },
    { x: 55, y: -145, w: 52, h: 34, label: '頭' },
    { x: 60, y: -108, w: 50, h: 34, label: '頭' },
  ],
};
