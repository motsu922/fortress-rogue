/**
 * 連鎖：味方の弾が自分の体を通り抜けると、その弾にキャラ固有の効果が乗る（1発につき仲間2人まで）。魔物にもある（DECISIONS 180）。
 * 味方を射線に並べるほど火力が上がるので、味方の配置に作戦が生まれる。
 * データ駆動：キャラ（ID）ごとの効果と、無ければ職業（もとの職業）ごとの効果。
 */
import type { WarheadDef } from './weapons';
import { slowRate } from './turns';

export const LINK_KINDS = ['power', 'blast', 'poison', 'snare', 'vuln', 'knockback', 'drain', 'fire', 'frost', 'chain', 'heal', 'pull', 'size', 'homing', 'scatter', 'pierce'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
/** アイコンのある効果（2026-12-11：全種類。size・homing・scatter・pierce も link_icons_sheet2 の本番の絵。DECISIONS 389） */
export const LINK_ICON_KINDS: readonly LinkKind[] = LINK_KINDS;
/** 効果ごとのアイコンのテクスチャキー（art/icons_cut/icon_link_{kind}.png。skill_icons.webp にまとめてある） */
export const linkIconKey = (k: LinkKind) => `icon_link_${k}`;

export interface LinkDef {
  /** 連鎖の名前（画面に出る） */
  name: string;
  kind: LinkKind;
  /** 強さ（種類ごとに意味が違う。power は倍率の上乗せ、blast は半径の上乗せ…） */
  value: number;
  /** 複合効果：同時に乗るもう1つの効果（SR・SSR の連鎖） */
  also?: { kind: LinkKind; value: number }[];
  /** 覚醒（SSR）：この連鎖が乗った弾が着弾した瞬間、戦場に起きること（その1発の間だけ。DECISIONS 160） */
  awaken?: AwakenDef;
  /** 見た目の変化（SR の「変化」から）：通り抜けた弾がこの絵（public/chain/proj_<proj>.png）になり、光と軌跡がこの色に。spin＝回りながら飛ぶ（丸い物） */
  look?: LinkLook;
}

export const AWAKEN_KINDS = ['starfall', 'moonArrows', 'barrage', 'abyssRift', 'goldPlatform', 'stormBolts', 'moonBolts', 'seraphLight', 'saintMiracle', 'execute', 'crimsonSlash', 'petalSleep', 'timeStop', 'curseAll', 'dragonBreath', 'encoreSong'] as const;
export type AwakenKind = (typeof AWAKEN_KINDS)[number];
export interface AwakenDef {
  kind: AwakenKind;
  /** 覚醒の名前（カットイン・説明に出る） */
  name: string;
  /** 戦場が変わるときの色（画面の色・光） */
  color: number;
}

/**
 * 着弾の大技（もとの「覚醒」）も、ほかの効果と同じくアイコン＋短い札で見せる（別の名前・「覚醒」の言葉は出さない。DECISIONS 390）。
 * アイコンは固有スキルの絵を借りる（skill_icons.webp の icon_<id>）
 */
export const AWAKEN_ICON: Record<AwakenKind, string> = {
  starfall: 'meteor', moonArrows: 'moon_triple', barrage: 'airstrike', abyssRift: 'abyss_call', goldPlatform: 'island',
  stormBolts: 'storm_cloud', moonBolts: 'moon_thunder', seraphLight: 'holy', saintMiracle: 'sanctuary', execute: 'shadow_step',
  crimsonSlash: 'crimson_slash', petalSleep: 'sleep_pollen', timeStop: 'time_sand', curseAll: 'hex_bullet', dragonBreath: 'flame_wave', encoreSong: 'encore',
};
export const awakenIconKey = (k: AwakenKind) => `icon_${AWAKEN_ICON[k]}`;
/** 大技のアイコンに重ねる短い札 */
export function awakenTag(k: AwakenKind): string {
  switch (k) {
    case 'starfall': return '星×5';
    case 'moonArrows': return '矢×3';
    case 'barrage': return '砲×3';
    case 'abyssRift': return '裂け目';
    case 'goldPlatform': return '足場';
    case 'stormBolts': return '雷×4';
    case 'moonBolts': return '月雷';
    case 'seraphLight': return '大回復';
    case 'saintMiracle': return '全回復';
    case 'execute': return '処刑';
    case 'crimsonSlash': return '斬撃';
    case 'petalSleep': return '眠り';
    case 'timeStop': return '停滞';
    case 'curseAll': return '全呪い';
    case 'dragonBreath': return '竜炎';
    case 'encoreSong': return '歌';
  }
}

/** 着弾の大技の説明 */
export function awakenText(a: AwakenDef): string {
  switch (a.kind) {
    case 'starfall': return '着弾点のまわりの敵へ星が5つ降る';
    case 'moonArrows': return '近くの敵3体へ月光の矢が降る';
    case 'barrage': return '着弾点のまわりに砲弾が3発落ちる';
    case 'abyssRift': return '地面に大きな裂け目を開き、まわりの敵を引きずり込む';
    case 'goldPlatform': return '着弾点に黄金の足場ができ、まわりの敵に弱点の印';
    case 'stormBolts': return '戦場の敵4体へ雷が落ちる';
    case 'moonBolts': return '月の雷が敵から敵へ3回走り、当たった敵をスロウにする';
    case 'seraphLight': return '広い範囲の仲間を大きく回復し、毒・スロウ・眠りを祓う';
    case 'saintMiracle': return '戦場の仲間全員を回復し、毒・スロウ・眠りを祓う';
    case 'execute': return '着弾点のまわりの、HPが3割以下の敵を一撃で倒す';
    case 'crimsonSlash': return '着弾点の左右に赤い斬撃が走り、並んだ敵を斬る';
    case 'petalSleep': return 'まわりの敵を花吹雪で眠らせる（ボスは眠らない）';
    case 'timeStop': return '敵全員をスロウにし、仲間全員の手番を早める';
    case 'curseAll': return '戦場の敵全員に呪いの刻印（次の一撃が1.4倍）';
    case 'encoreSong': return '戦場の仲間全員を回復し、次の1回の攻撃を1.3倍にする';
    case 'dragonBreath': return '着弾点から横へ冥府の竜の炎が走り、火の海を残す（1ターン）';
  }
}

export interface LinkLook {
  proj: string;
  color: number;
  spin?: boolean;
}

/** 弾の絵がある連鎖（SR の17体。tools/chain/cut_sr.py で切り出し）。テクスチャキー chain_proj_<id> */
export const LINK_LOOK_IDS = ['vulcan_titan', 'phantom_mirage', 'crimson_sword', 'dragonblood', 'elf_archer', 'shadow_hunter', 'dusk_mage', 'frost_witch', 'smoke_alchemist', 'iron_gunner', 'cat_blades', 'sakura_miko', 'twilight_priest', 'powder_alchemist', 'quick_gunner', 'acrobat', 'shadow_guard'] as const;
export const linkLookKey = (proj: string) => `chain_proj_${proj}`;

/** 弾に乗った連鎖のうち、見た目を変えるもの（あとから乗ったほうが勝つ） */
export function lookOf(defs: LinkDef[] | undefined): LinkLook | undefined {
  if (!defs) return undefined;
  for (let i = defs.length - 1; i >= 0; i--) if (defs[i].look) return defs[i].look;
  return undefined;
}

/** 連鎖に含まれる効果をすべて（主の効果＋複合の効果） */
export function linkParts(l: LinkDef): { kind: LinkKind; value: number }[] {
  return [{ kind: l.kind, value: l.value }, ...(l.also ?? [])];
}

/** 弾そのものを変える連鎖（弾頭ではなく、弾の大きさ・動き・数を変える。physics/projectile.ts の applyLinkToProjectile） */
export const PROJECTILE_LINKS: readonly LinkKind[] = ['size', 'homing', 'scatter', 'pierce'];

/** 1発の弾に乗る連鎖の最大数 */
export const LINK_MAX = 2;
/** 重ねがけ：1発で2人目の連鎖が乗ると、さらに威力 +25%（DECISIONS 157） */
export const LINK_STACK_POWER = 0.25;

/**
 * 連鎖の段階（レアリティで決まる。DECISIONS 157）
 * R＝付与（効果が乗る）・SR＝変化（弾の見た目と動きも変わる）・SSR＝極（着弾の大技も乗る。もとは「覚醒」。星の覚醒と紛れるので改名。DECISIONS 390）。
 * 2ターン以上続く効果は連鎖にしない（狙わずに押すだけの固有スキルにする）。
 */
export type LinkTier = 'R' | 'SR' | 'SSR';
export const LINK_TIER_NAME: Record<LinkTier, string> = { R: '付与', SR: '変化', SSR: '極' };
export const LINK_TIER_COLOR: Record<LinkTier, number> = { R: 0x7ac8ff, SR: 0xd77bff, SSR: 0xffd84d };
/** 通り抜けの判定を少し太く（弾が体の端をかすめても連鎖する） */
export const LINK_PAD = 4;
/** 魔物の連鎖の判定の太さ（上乗せ）：近くをかすめるだけで連鎖する（DECISIONS 181） */
export const MONSTER_LINK_PAD = 26;

/** 職業（もとの職業）ごとの連鎖 */
export const LINK_BY_BASE: Record<string, LinkDef> = {
  guardian: { name: '騎士の加護', kind: 'power', value: 0.3 },
  storm: { name: 'スロウの矢羽', kind: 'snare', value: 70 },
  vulcan: { name: '魔力の増幅', kind: 'blast', value: 18 },
  vulcan_titan: { name: '毒の調合', kind: 'poison', value: 60 },
  phantom_mirage: { name: '弱点の見極め', kind: 'vuln', value: 0.3 },
  phantom: { name: '突き飛ばし', kind: 'knockback', value: 130 },
  medic: { name: '祈りの光', kind: 'drain', value: 0.35 },
  commander: { name: '冥府の呼び声', kind: 'power', value: 0.25 },
};

/** キャラ固有の連鎖（職業の連鎖より優先） */
export const LINK_BY_ID: Record<string, LinkDef> = {
  crimson_sword: { name: '紅蓮の付与', kind: 'fire', value: 70, also: [{ kind: 'size', value: 6 }], look: { proj: 'crimson_sword', color: 0xff6a20 } },
  dragonblood: { name: '竜血の猛り', kind: 'power', value: 0.4, also: [{ kind: 'size', value: 6 }], look: { proj: 'dragonblood', color: 0xff3a20 } },
  abyss_knight: { name: '深淵の巨弾', kind: 'size', value: 8, also: [{ kind: 'pull', value: 100 }] , awaken: { kind: 'abyssRift', name: '深淵の裂け目', color: 0x8a40ff } },
  seraph_knight: { name: '天翼の祝福', kind: 'heal', value: 110, also: [{ kind: 'power', value: 0.2 }] , awaken: { kind: 'seraphLight', name: '天翼の光', color: 0xfff0b0 } },
  elf_archer: { name: '風の導き', kind: 'homing', value: 160, also: [{ kind: 'power', value: 0.15 }], look: { proj: 'elf_archer', color: 0x7ae070 } },
  shadow_hunter: { name: '影縫い', kind: 'snare', value: 110, also: [{ kind: 'pierce', value: 1 }], look: { proj: 'shadow_hunter', color: 0xa060e0 } },
  storm_dragoon: { name: '蒼雷の導き', kind: 'chain', value: 120, also: [{ kind: 'pierce', value: 1 }] , awaken: { kind: 'stormBolts', name: '蒼雷の嵐', color: 0x6ac8ff } },
  dusk_mage: { name: '宵闇の引力', kind: 'pull', value: 90, also: [{ kind: 'homing', value: 140 }], look: { proj: 'dusk_mage', color: 0xb060ff, spin: true } },
  frost_witch: { name: '氷結の付与', kind: 'frost', value: 50, also: [{ kind: 'scatter', value: 3 }], look: { proj: 'frost_witch', color: 0x8ad8ff } },
  moon_witch: { name: '月雷の共鳴', kind: 'chain', value: 150, also: [{ kind: 'homing', value: 160 }] , awaken: { kind: 'moonBolts', name: '月雷の連鎖', color: 0xc0a0ff } },
  star_princess: { name: '星の増幅', kind: 'blast', value: 20, also: [{ kind: 'scatter', value: 3 }] , awaken: { kind: 'starfall', name: '星降り', color: 0xffe080 } },
  smoke_alchemist: { name: '猛毒の煙', kind: 'poison', value: 90, also: [{ kind: 'size', value: 8 }], look: { proj: 'smoke_alchemist', color: 0x7ae050, spin: true } },
  iron_gunner: { name: '徹甲の加工', kind: 'pierce', value: 2, also: [{ kind: 'power', value: 0.2 }], look: { proj: 'iron_gunner', color: 0xff7040 } },
  cat_blades: { name: '猫の気まぐれ', kind: 'knockback', value: 160, also: [{ kind: 'homing', value: 140 }], look: { proj: 'cat_blades', color: 0xe8e0ff } },
  shadow_assassin: { name: '影の貫き', kind: 'pierce', value: 2, also: [{ kind: 'vuln', value: 0.3 }] , awaken: { kind: 'execute', name: '影の処刑', color: 0xa040ff } },
  glen: { name: '竜の残り火', kind: 'fire', value: 80, also: [{ kind: 'blast', value: 16 }], awaken: { kind: 'dragonBreath', name: '竜炎の息吹', color: 0xff6e27 } },
  setsuna: { name: '白狼の吐息', kind: 'frost', value: 60, also: [{ kind: 'snare', value: 70 }], awaken: { kind: 'timeStop', name: '氷の静寂', color: 0x74eaff } },
  shino: { name: '抜刀', kind: 'pierce', value: 2, also: [{ kind: 'power', value: 0.25 }], awaken: { kind: 'crimsonSlash', name: '紅月一閃', color: 0xff3355 } },
  hood_sword: { name: '紅い執念', kind: 'drain', value: 0.3, also: [{ kind: 'power', value: 0.25 }] , awaken: { kind: 'crimsonSlash', name: '紅の斬閃', color: 0xff3040 } },
  sakura_miko: { name: '桜の加護', kind: 'heal', value: 90, also: [{ kind: 'scatter', value: 3 }], look: { proj: 'sakura_miko', color: 0xff9ac8, spin: true } },
  twilight_priest: { name: '黄昏の吸命', kind: 'drain', value: 0.5, also: [{ kind: 'homing', value: 140 }], look: { proj: 'twilight_priest', color: 0xffa060, spin: true } },
  flower_fairy: { name: '花粉の香り', kind: 'snare', value: 90, also: [{ kind: 'poison', value: 50 }] , awaken: { kind: 'petalSleep', name: '眠りの花吹雪', color: 0xff9ad8 } },
  moon_huntress: { name: '月光の導き', kind: 'homing', value: 200, also: [{ kind: 'vuln', value: 0.3 }] , awaken: { kind: 'moonArrows', name: '月光の矢雨', color: 0xd8e8ff } },
  powder_alchemist: { name: '火薬の詰め足し', kind: 'blast', value: 24, also: [{ kind: 'size', value: 6 }], look: { proj: 'powder_alchemist', color: 0xffb040, spin: true } },
  time_alchemist: { name: '時の遅滞', kind: 'snare', value: 120, also: [{ kind: 'blast', value: 14 }] , awaken: { kind: 'timeStop', name: '時の停滞', color: 0x6ae8e0 } },
  gold_alchemist: { name: '黄金の大玉', kind: 'size', value: 10, also: [{ kind: 'power', value: 0.2 }] , awaken: { kind: 'goldPlatform', name: '黄金の足場', color: 0xffd040 } },
  quick_gunner: { name: '早撃ちの散弾', kind: 'scatter', value: 3, also: [{ kind: 'power', value: 0.15 }], look: { proj: 'quick_gunner', color: 0xff70c0 } },
  magic_marksman: { name: '呪いの刻印', kind: 'vuln', value: 0.45, also: [{ kind: 'homing', value: 160 }] , awaken: { kind: 'curseAll', name: '呪いの刻印', color: 0xff4060 } },
  cannon_princess: { name: '砲術の心得', kind: 'blast', value: 20, also: [{ kind: 'knockback', value: 140 }] , awaken: { kind: 'barrage', name: '砲撃要請', color: 0xffa040 } },
  acrobat: { name: '軽業の分身弾', kind: 'scatter', value: 3, also: [{ kind: 'knockback', value: 120 }], look: { proj: 'acrobat', color: 0xffd040, spin: true } },
  saint: { name: '聖女の癒やし', kind: 'heal', value: 140, also: [{ kind: 'drain', value: 0.3 }] , awaken: { kind: 'saintMiracle', name: '聖女の奇跡', color: 0xffffff } },
  // SR の「変化」（DECISIONS 159）：もとの効果＋弾の動き＋見た目。職業そのものの SR（錬金術師・銃士）と影盾の騎士もここ
  vulcan_titan: { name: '毒瓶の破裂', kind: 'poison', value: 60, also: [{ kind: 'scatter', value: 2 }], look: { proj: 'vulcan_titan', color: 0x7ae050, spin: true } },
  phantom_mirage: { name: '弱点の見極め', kind: 'vuln', value: 0.3, also: [{ kind: 'pierce', value: 1 }], look: { proj: 'phantom_mirage', color: 0x8ac8ff } },
  shadow_guard: { name: '影盾の加護', kind: 'power', value: 0.3, also: [{ kind: 'pierce', value: 1 }], look: { proj: 'shadow_guard', color: 0xb070ff, spin: true } },
  drax: { name: '竜狩りの加護', kind: 'power', value: 0.3, also: [{ kind: 'pierce', value: 1 }], look: { proj: 'shadow_guard', color: 0xb070ff, spin: true } },  // 第四部の敵。影盾の騎士と同じ（DECISIONS 459）
  anemone: { name: '糸あやつりの弾', kind: 'chain', value: 100, also: [{ kind: 'homing', value: 140 }], look: { proj: 'powder_alchemist', color: 0xffc070, spin: true } },
  clock_tinker: { name: 'ねじ巻きの弾', kind: 'power', value: 0.25 },
  marionetta: { name: '千の糸', kind: 'chain', value: 120, also: [{ kind: 'homing', value: 160 }], awaken: { kind: 'barrage', name: '人形劇の幕開け', color: 0xffc0ff } },
  harmonia: { name: '星詠みの歌', kind: 'heal', value: 120, also: [{ kind: 'power', value: 0.2 }], awaken: { kind: 'encoreSong', name: '星のアンコール', color: 0xffc0f0 } },
  // ストーリーの専用キャラ（DECISIONS 479）：敵の同じ姿の連鎖と同じ
  zakar: { name: '冥竜の咆哮', kind: 'blast', value: 20, also: [{ kind: 'chain', value: 120 }], awaken: { kind: 'dragonBreath', name: '冥竜の息吹', color: 0xb040ff } },
  drax_hunter: { name: '竜狩りの加護', kind: 'power', value: 0.3, also: [{ kind: 'pierce', value: 1 }], look: { proj: 'shadow_guard', color: 0xb070ff, spin: true } },
  baldo: { name: '門番の加護', kind: 'power', value: 0.3, also: [{ kind: 'knockback', value: 120 }], look: { proj: 'shadow_guard', color: 0xffd070, spin: true } },
  olga: { name: '師の魔導', kind: 'blast', value: 20, also: [{ kind: 'chain', value: 110 }], awaken: { kind: 'stormBolts', name: '師の雷嵐', color: 0xc090ff } },
  // 組み合わせで活きる新しい4人（DECISIONS 480。数値は仮）
  life_mage: { name: '命の炎', kind: 'fire', value: 80, also: [{ kind: 'power', value: 0.25 }], awaken: { kind: 'dragonBreath', name: '命の業火', color: 0xff5a2a } },
  magnet_tinker: { name: '磁力の弾', kind: 'pull', value: 100, also: [{ kind: 'vuln', value: 0.15 }], look: { proj: 'dusk_mage', color: 0xff5070, spin: true } },
  firework_maker: { name: '花火の火薬', kind: 'blast', value: 22, also: [{ kind: 'scatter', value: 3 }], awaken: { kind: 'barrage', name: '大輪の連発', color: 0xffb040 } },
  flag_captain: { name: '隊長の号令', kind: 'power', value: 0.3, also: [{ kind: 'knockback', value: 100 }], look: { proj: 'shadow_guard', color: 0xffd040, spin: true }, awaken: { kind: 'seraphLight', name: '陽光の凱歌', color: 0xffd040 } },
  abyss_summoner: { name: '冥竜の咆哮', kind: 'blast', value: 20, also: [{ kind: 'chain', value: 120 }] , awaken: { kind: 'dragonBreath', name: '冥竜の息吹', color: 0xb040ff } },
};

/**
 * 魔物の連鎖（DECISIONS 180）：敵の弾が仲間の魔物を通り抜けると乗る。段階は英雄と同じくレアリティで決まる
 * （R＝付与、SR＝変化、SSR＝ボス：覚醒つき）。魔物は弾の絵（look）を持たない。
 */
export const LINK_BY_MONSTER: Record<string, LinkDef> = {
  // 依頼で「プレイヤー以上に極端に強く」（DECISIONS 181）：効果の数値はおよそ英雄の2倍、どれにも大きな威力の上乗せ（R +100%・SR +130%・ボス +160%）。判定も太い（MONSTER_LINK_PAD）、弾は追尾になる（外れにくい）
  goblin_archer: { name: '縫いとめの矢羽', kind: 'snare', value: 150, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  goblin_bomber: { name: '爆薬の上乗せ', kind: 'blast', value: 34, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  goblin_shaman: { name: '呪いの毒', kind: 'poison', value: 120, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  goblin_shield: { name: '盾打ちの印', kind: 'vuln', value: 0.5, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  orc_warrior: { name: 'オークの雄叫び', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }, { kind: 'knockback', value: 120 }] },
  skeleton_warrior: { name: '骨の渇き', kind: 'drain', value: 0.6, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  slime: { name: 'ぷるぷるの弾み', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }] },
  // 狼は群れ専用で連鎖は使われない（DECISIONS 342）。魔物はみな連鎖を持つ決まりなので表には置く
  king_slime: { name: 'ぷるぷるの王冠', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }] },
  mimic: { name: 'お宝の口', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }] },
  wolf: { name: '群れの牙', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }] },
  harpy: { name: '突風の羽ばたき', kind: 'knockback', value: 240, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  troll: { name: '巨体の怪力', kind: 'size', value: 12, also: [{ kind: 'homing', value: 700 }, { kind: 'power', value: 1 }] },
  dark_elf_sniper: { name: '闇の射抜き', kind: 'pierce', value: 2, also: [{ kind: 'homing', value: 700 }, { kind: 'vuln', value: 0.5 }, { kind: 'power', value: 1.3 }] },
  wisp: { name: '鬼火の導き', kind: 'homing', value: 700, also: [{ kind: 'snare', value: 160 }, { kind: 'power', value: 1.3 }] },
  necromancer: { name: '死霊の呪い', kind: 'drain', value: 0.7, also: [{ kind: 'homing', value: 700 }, { kind: 'poison', value: 110 }, { kind: 'power', value: 1.3 }] },
  orc_chief: { name: '族長の号令', kind: 'power', value: 1.3, also: [{ kind: 'homing', value: 700 }, { kind: 'knockback', value: 240 }, { kind: 'blast', value: 20 }] },
  // レア敵（DECISIONS 478）
  gem_lizard: { name: '宝晶のきらめき', kind: 'power', value: 1, also: [{ kind: 'homing', value: 700 }] },
  azure_lizard: { name: '蒼晶のきらめき', kind: 'power', value: 1.2, also: [{ kind: 'homing', value: 700 }] },
  crystal_king: { name: '晶王の輝き', kind: 'power', value: 1.4, also: [{ kind: 'homing', value: 700 }, { kind: 'size', value: 10 }] },
  dragon: { name: '紫晶の吐息', kind: 'fire', value: 130, also: [{ kind: 'homing', value: 700 }, { kind: 'size', value: 14 }, { kind: 'power', value: 1.6 }], awaken: { kind: 'dragonBreath', name: '紫晶竜の咆哮', color: 0xc060ff } },
  hydra: { name: '三つ首の毒液', kind: 'poison', value: 140, also: [{ kind: 'homing', value: 700 }, { kind: 'scatter', value: 3 }, { kind: 'power', value: 1.6 }], awaken: { kind: 'barrage', name: '毒液の雨', color: 0x80e060 } },
  cyclops: { name: '巨人の剛腕', kind: 'power', value: 1.6, also: [{ kind: 'homing', value: 700 }, { kind: 'knockback', value: 280 }, { kind: 'blast', value: 24 }], awaken: { kind: 'crimsonSlash', name: '大地割り', color: 0xff8040 } },
  golem: { name: '水晶の礫', kind: 'blast', value: 34, also: [{ kind: 'homing', value: 700 }, { kind: 'scatter', value: 3 }, { kind: 'power', value: 1.6 }], awaken: { kind: 'starfall', name: '水晶の雨', color: 0x80e8ff } },
};

// 第四部の新しい敵（DECISIONS 460）：連鎖も元の魔物と同じ。名前だけ変える
Object.assign(LINK_BY_MONSTER, {
  dragonblood_soldier: { ...LINK_BY_MONSTER.orc_warrior, name: '竜血の雄叫び' },
  earth_drake: { ...LINK_BY_MONSTER.troll, name: '地竜の怪力' },
  thunder_wyvern: { ...LINK_BY_MONSTER.harpy, name: '子竜の羽ばたき' },
  dragon_hunter_archer: { ...LINK_BY_MONSTER.dark_elf_sniper, name: '竜狩りの射抜き' },
  dragonbone_warrior: { ...LINK_BY_MONSTER.skeleton_warrior, name: '竜骨の渇き' },
  dragonblood_shaman: { ...LINK_BY_MONSTER.goblin_shaman, name: '竜血の毒' },
  dragonblood_chief: { ...LINK_BY_MONSTER.orc_chief, name: '竜血の号令' },
  dragonblood_giant: { ...LINK_BY_MONSTER.cyclops, name: '竜血の剛腕' },
  dragonblood_hydra: { ...LINK_BY_MONSTER.hydra, name: '竜血の毒液' },
  dragon_soulfire: { ...LINK_BY_MONSTER.wisp, name: '魂火の導き' },
});

/**
 * 魔物の連鎖の強さは戦闘の難しさで変える（DECISIONS 188）。「むずかしい」は DECISIONS 181 のまま（極端に強い）。
 * 「ふつう」は追尾を短く・威力の上乗せを半分・判定を細く、「やさしい」は追尾なし・上乗せ1/4・判定ほぼ英雄なみ。
 * 序盤（ストーリー第1章・遠征の浅い所）で始めたばかりの人が詰まらないように。
 */
export const MONSTER_LINK_SCALE = {
  easy: { homing: 0, power: 0.25, pad: 6 },
  normal: { homing: 250, power: 0.3, pad: 10 },
  hard: { homing: 700, power: 1, pad: MONSTER_LINK_PAD },
} as const;
/**
 * ストーリーの雑魚の魔物の連鎖（DECISIONS 434・436）：英雄の敵とボスは除く。ステージの難しさによらず、この難しさの魔物の連鎖に弱める。
 * none にすると連鎖なし（434 で一度そうしたが、楽すぎたので 436 で弱めて戻した）
 */
export const STORY_MOB_LINK: { level: 'none' | 'easy' | 'normal' } = { level: 'normal' };
const scaledCache = new Map<string, LinkDef>();
export function monsterLinkScaled(id: string, l: LinkDef, difficulty: 'easy' | 'normal' | 'hard' = 'hard'): LinkDef {
  if (difficulty === 'hard') return l;
  const key = `${id}@${difficulty}`;
  const hit = scaledCache.get(key);
  if (hit) return hit;
  const sc = MONSTER_LINK_SCALE[difficulty];
  const fix = (p: { kind: LinkKind; value: number }) => (p.kind === 'power' ? { ...p, value: p.value * sc.power } : p.kind === 'homing' ? { ...p, value: sc.homing } : p);
  const main = fix({ kind: l.kind, value: l.value });
  // 主効果が追尾（鬼火）で「やさしい」なら、弱い追尾を残す（連鎖の意味がなくならないように）
  if (main.kind === 'homing' && main.value <= 0) main.value = 250;
  const out: LinkDef = { ...l, kind: main.kind, value: main.value, also: (l.also ?? []).map(fix).filter((p) => !(p.kind === 'homing' && p.value <= 0)) };
  scaledCache.set(key, out);
  return out;
}

/** そのキャラの連鎖（キャラ固有→職業の順） */
export function linkFor(id: string, base?: string): LinkDef | undefined {
  return LINK_BY_ID[id] ?? LINK_BY_MONSTER[id] ?? LINK_BY_BASE[base ?? id];
}

/** 連鎖の説明（キャラ詳細などに出す） */
/** 連鎖のひとこと（戦闘中に頭の上へ出す短い説明。複合効果は「＋」でつなぐ） */
/** アイコンに重ねる短い数値（例「+30%」「毒60」「×3」）。DECISIONS 389 */
export function linkPartTag(p: { kind: LinkKind; value: number }): string {
  switch (p.kind) {
    case 'power': return `+${Math.round(p.value * 100)}%`;
    case 'blast': return `爆+${p.value}`;
    case 'poison': return `毒${p.value}`;
    case 'snare': return `遅${Math.round(slowRate(p.value) * 100)}%`;
    case 'vuln': return `×${Math.round((1 + p.value) * 100) / 100}`;
    case 'knockback': return '吹飛';
    case 'drain': return `吸${Math.round(p.value * 100)}%`;
    case 'fire': return `火${p.value}`;
    case 'frost': return '吹雪';
    case 'chain': return `雷${p.value}`;
    case 'heal': return `癒${p.value}`;
    case 'pull': return '引寄';
    case 'size': return `大+${p.value}`;
    case 'homing': return '追尾';
    case 'scatter': return `×${p.value}`;
    case 'pierce': return `貫${p.value}`;
  }
}

/** アイコンと数値だけでは分からない補足（無ければ空）。DECISIONS 389 */
function partNote(p: { kind: LinkKind; value: number }): string {
  switch (p.kind) {
    case 'poison': return '毒は3ターン続く';
    case 'vuln': return '弱点の印：当たった敵の次の一撃が強くなる';
    case 'drain': return '吸命：与えたダメージの一部で撃った味方を回復';
    case 'fire': return '着弾点に火の海（1ターン）';
    case 'frost': return '着弾点に吹雪（1ターン・敵の歩ける距離が半分）';
    case 'chain': return '着弾点から近くの敵へ雷が走る';
    case 'heal': return '着弾点のそばの仲間を回復';
    case 'pull': return '着弾点へまわりの敵を引き寄せる';
    case 'size': return '大きくなった弾は威力も+15%';
    case 'scatter': return '分かれた弾1つの威力は6割';
    case 'pierce': return '敵を貫いて飛び続ける';
    default: return '';
  }
}

/** 連鎖の説明のうち、アイコンで分からない部分だけ（補足と覚醒）。空なら説明なし。DECISIONS 389 */
export function linkNoteText(l: LinkDef): string {
  const notes = linkParts(l).map(partNote).filter((s) => s);
  if (l.awaken) notes.push(awakenText(l.awaken));
  return notes.join('・');
}

export function linkShort(l: LinkDef): string {
  const one = (p: { kind: LinkKind; value: number }): string => {
    switch (p.kind) {
      case 'power': return `威力+${Math.round(p.value * 100)}%`;
      case 'blast': return '爆発↑';
      case 'poison': return '毒';
      case 'snare': return 'スロウ';
      case 'vuln': return '弱点の印';
      case 'knockback': return '吹き飛ばし';
      case 'drain': return '吸命';
      case 'fire': return '火の海';
      case 'frost': return '吹雪';
      case 'chain': return '雷の連鎖';
      case 'heal': return '回復';
      case 'pull': return '引き寄せ';
      case 'size': return '弾が大きく';
      case 'homing': return '追尾';
      case 'scatter': return `散弾×${p.value}`;
      case 'pierce': return `貫通×${p.value}`;
    }
  };
  const parts = linkParts(l).map(one);
  if (l.awaken) parts.push(awakenTag(l.awaken.kind));
  return parts.join('＋');
}

/** 連鎖の説明（複合効果は「＋」でつなぐ） */
export function linkText(l: LinkDef): string {
  const t = linkParts(l).map((p) => partText(p)).join('＋');
  // 着弾の大技（SSR）も、ほかの効果と同じく「＋」でつなぐ（DECISIONS 390）
  return l.awaken ? `${t}＋${awakenText(l.awaken)}` : t;
}

function partText(l: { kind: LinkKind; value: number }): string {
  switch (l.kind) {
    case 'power': return `通り抜けた味方の弾の威力 +${Math.round(l.value * 100)}%`;
    case 'blast': return `通り抜けた味方の弾の爆発が大きくなる（半径 +${l.value}）`;
    case 'poison': return `通り抜けた味方の弾に毒（3ターン・毎ターン ${l.value}）`;
    case 'snare': return `通り抜けた味方の弾にスロウ（当たった敵の動きが${Math.round(slowRate(l.value) * 100)}%遅くなる）`;
    case 'vuln': return `通り抜けた味方の弾が当たった敵は、次の一撃 ${Math.round((1 + l.value) * 100) / 100}倍`;
    case 'knockback': return '通り抜けた味方の弾が、当たった敵を吹き飛ばす';
    case 'drain': return `通り抜けた味方の弾は、与えたダメージの ${Math.round(l.value * 100)}% だけ撃った味方を回復`;
    case 'fire': return `通り抜けた味方の弾の着弾点に火の海（1ターン・${l.value}）`;
    case 'frost': return `通り抜けた味方の弾の着弾点に吹雪（1ターン・敵の歩ける距離が半分）`;
    case 'chain': return `通り抜けた味方の弾から、近くの敵へ雷が走る（${l.value}）`;
    case 'heal': return `通り抜けた味方の弾の着弾点のそばの仲間を回復（${l.value}）`;
    case 'pull': return '通り抜けた味方の弾の着弾点へ、まわりの敵を引き寄せる';
    case 'size': return `通り抜けた味方の弾が大きくなる（当たり判定 +${l.value}・爆発も大きく・威力 +15%）`;
    case 'homing': return '通り抜けた味方の弾が、近くの敵へ曲がって飛ぶ';
    case 'scatter': return `通り抜けた味方の弾が ${l.value} つに分かれて広がる（1つの威力は 6割）`;
    case 'pierce': return `通り抜けた味方の弾が、敵を ${l.value} 体まで貫いて飛び続ける`;
  }
}

/** 弾頭に連鎖を乗せる（元の弾頭は変えず、新しい弾頭を返す） */
export function applyLink(w: WarheadDef, l: { kind: LinkKind; value: number }): WarheadDef {
  switch (l.kind) {
    case 'power': return { ...w, damage: Math.round(w.damage * (1 + l.value)) };
    case 'blast': return { ...w, blastRadius: w.blastRadius + l.value, craterRadius: w.craterRadius + Math.round(l.value / 3) };
    case 'poison': return { ...w, poison: { turns: 3, damage: Math.max(w.poison?.damage ?? 0, l.value) } };
    case 'snare': return { ...w, snare: { delay: (w.snare?.delay ?? 0) + l.value } };
    case 'vuln': return { ...w, vuln: Math.max(w.vuln ?? 0, l.value) };
    case 'knockback': return { ...w, knockback: Math.max(w.knockback ?? 0, l.value) };
    case 'drain': return { ...w, drain: Math.max(w.drain ?? 0, l.value) };
    case 'fire': return w.zone ? w : { ...w, zone: { kind: 'fire', radius: 56, turns: 1, amount: l.value } };
    case 'frost': return w.zone ? w : { ...w, zone: { kind: 'frost', radius: 60, turns: 1, amount: l.value } };
    case 'chain': return { ...w, chain: { range: 160, damage: Math.max(w.chain?.damage ?? 0, l.value), count: Math.max(w.chain?.count ?? 1, 1) } };
    case 'heal': return { ...w, heal: { radius: Math.max(w.heal?.radius ?? 0, 90), amount: (w.heal?.amount ?? 0) + l.value } };
    case 'pull': return { ...w, pull: { radius: Math.max(w.pull?.radius ?? 0, 130), strength: Math.max(w.pull?.strength ?? 0, l.value + 40) } };
    // 弾の大きさ：弾頭は爆発を少し大きく・威力を少し上げる（当たり判定は弾の linkPad）
    case 'size': return { ...w, damage: Math.round(w.damage * 1.15), blastRadius: w.blastRadius + l.value, craterRadius: w.craterRadius + Math.round(l.value / 2) };
    // 散弾：1つあたりの威力を下げる（数は弾の側で増やす）
    case 'scatter': return { ...w, damage: Math.round(w.damage * 0.6) };
    // 追尾・貫通：弾頭は変えない（弾の動きだけ）
    case 'homing':
    case 'pierce':
      return w;
  }
}

/** 装備の「連鎖効果の増幅」：量のある効果（威力・半径・毒の量など）だけを 1+amp 倍（数・回数の効果はそのまま。DECISIONS 308） */
const LINK_AMP_KINDS = new Set(['power', 'blast', 'poison', 'snare', 'vuln', 'knockback', 'drain', 'fire', 'frost', 'heal', 'pull', 'size']);
const ampCache = new WeakMap<object, Map<number, ReturnType<typeof linkFor>>>();
export function amplifiedLink(l: NonNullable<ReturnType<typeof linkFor>>, amp: number) {
  let m = ampCache.get(l);
  if (!m) ampCache.set(l, (m = new Map()));
  const hit = m.get(amp);
  if (hit) return hit;
  const f = (p: { kind: string; value: number }) => (LINK_AMP_KINDS.has(p.kind) ? p.value * (1 + amp) : p.value);
  const out = { ...l, value: f(l), also: l.also?.map((p) => ({ ...p, value: f(p) })) };
  m.set(amp, out);
  return out;
}
