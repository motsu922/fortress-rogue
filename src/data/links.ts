/**
 * 連鎖：味方の弾が自分の体を通り抜けると、その弾にキャラ固有の効果が乗る（1発につき仲間2人まで）。魔物には無い。
 * 味方を射線に並べるほど火力が上がるので、味方の配置に作戦が生まれる。
 * データ駆動：キャラ（ID）ごとの効果と、無ければ職業（もとの職業）ごとの効果。
 */
import type { WarheadDef } from './weapons';

export const LINK_KINDS = ['power', 'blast', 'poison', 'snare', 'vuln', 'knockback', 'drain', 'fire', 'frost', 'chain', 'heal', 'pull', 'size', 'homing', 'scatter', 'pierce'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
/** アイコンの絵が届いている効果（届いたらここに足す。無い効果はキャラ詳細で文字だけ） */
export const LINK_ICON_KINDS: readonly LinkKind[] = ['power', 'blast', 'poison', 'snare', 'vuln', 'knockback', 'drain', 'fire', 'frost', 'chain', 'heal', 'pull'];
/** 効果ごとのアイコンのテクスチャキー（public/sprites/icons/icon_link_{kind}.png） */
export const linkIconKey = (k: LinkKind) => `icon_link_${k}`;

export interface LinkDef {
  /** 連鎖の名前（画面に出る） */
  name: string;
  kind: LinkKind;
  /** 強さ（種類ごとに意味が違う。power は倍率の上乗せ、blast は半径の上乗せ…） */
  value: number;
  /** 複合効果：同時に乗るもう1つの効果（SSR の連鎖） */
  also?: { kind: LinkKind; value: number }[];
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
 * R＝付与（効果が乗る）・SR＝変化（弾の見た目と動きも変わる）・SSR＝覚醒（その1発の間に戦場の環境も変わる）。
 * 2ターン以上続く効果は連鎖にしない（狙わずに押すだけの固有スキルにする）。
 */
export type LinkTier = 'R' | 'SR' | 'SSR';
export const LINK_TIER_NAME: Record<LinkTier, string> = { R: '付与', SR: '変化', SSR: '覚醒' };
export const LINK_TIER_COLOR: Record<LinkTier, number> = { R: 0x7ac8ff, SR: 0xd77bff, SSR: 0xffd84d };
/** 通り抜けの判定を少し太く（弾が体の端をかすめても連鎖する） */
export const LINK_PAD = 4;

/** 職業（もとの職業）ごとの連鎖 */
export const LINK_BY_BASE: Record<string, LinkDef> = {
  guardian: { name: '騎士の加護', kind: 'power', value: 0.3 },
  storm: { name: '足止めの矢羽', kind: 'snare', value: 70 },
  vulcan: { name: '魔力の増幅', kind: 'blast', value: 18 },
  vulcan_titan: { name: '毒の調合', kind: 'poison', value: 60 },
  phantom_mirage: { name: '弱点の見極め', kind: 'vuln', value: 0.3 },
  phantom: { name: '突き飛ばし', kind: 'knockback', value: 130 },
  medic: { name: '祈りの光', kind: 'drain', value: 0.35 },
  commander: { name: '冥府の呼び声', kind: 'power', value: 0.25 },
};

/** キャラ固有の連鎖（職業の連鎖より優先） */
export const LINK_BY_ID: Record<string, LinkDef> = {
  crimson_sword: { name: '紅蓮の付与', kind: 'fire', value: 70 },
  dragonblood: { name: '竜血の猛り', kind: 'power', value: 0.4 },
  abyss_knight: { name: '深淵の巨弾', kind: 'size', value: 8, also: [{ kind: 'pull', value: 100 }] },
  seraph_knight: { name: '天翼の祝福', kind: 'heal', value: 110, also: [{ kind: 'power', value: 0.2 }] },
  elf_archer: { name: '風の導き', kind: 'homing', value: 160 },
  shadow_hunter: { name: '影縫い', kind: 'snare', value: 110 },
  storm_dragoon: { name: '蒼雷の導き', kind: 'chain', value: 120, also: [{ kind: 'pierce', value: 1 }] },
  dusk_mage: { name: '宵闇の引力', kind: 'pull', value: 90 },
  frost_witch: { name: '氷結の付与', kind: 'frost', value: 50 },
  moon_witch: { name: '月雷の共鳴', kind: 'chain', value: 150, also: [{ kind: 'homing', value: 160 }] },
  star_princess: { name: '星の増幅', kind: 'blast', value: 20, also: [{ kind: 'scatter', value: 3 }] },
  smoke_alchemist: { name: '猛毒の煙', kind: 'poison', value: 90 },
  iron_gunner: { name: '徹甲の加工', kind: 'pierce', value: 2 },
  cat_blades: { name: '猫の気まぐれ', kind: 'knockback', value: 160 },
  shadow_assassin: { name: '影の貫き', kind: 'pierce', value: 2, also: [{ kind: 'vuln', value: 0.3 }] },
  hood_sword: { name: '紅い執念', kind: 'drain', value: 0.3, also: [{ kind: 'power', value: 0.25 }] },
  sakura_miko: { name: '桜の加護', kind: 'heal', value: 90 },
  twilight_priest: { name: '黄昏の吸命', kind: 'drain', value: 0.5 },
  flower_fairy: { name: '花粉の香り', kind: 'snare', value: 90, also: [{ kind: 'poison', value: 50 }] },
  moon_huntress: { name: '月光の導き', kind: 'homing', value: 200, also: [{ kind: 'vuln', value: 0.3 }] },
  powder_alchemist: { name: '火薬の詰め足し', kind: 'blast', value: 24 },
  time_alchemist: { name: '時の遅滞', kind: 'snare', value: 120, also: [{ kind: 'blast', value: 14 }] },
  gold_alchemist: { name: '黄金の大玉', kind: 'size', value: 10, also: [{ kind: 'power', value: 0.2 }] },
  quick_gunner: { name: '早撃ちの散弾', kind: 'scatter', value: 3 },
  magic_marksman: { name: '呪いの刻印', kind: 'vuln', value: 0.45, also: [{ kind: 'homing', value: 160 }] },
  cannon_princess: { name: '砲術の心得', kind: 'blast', value: 20, also: [{ kind: 'knockback', value: 140 }] },
  acrobat: { name: '軽業の分身弾', kind: 'scatter', value: 3 },
  saint: { name: '聖女の癒やし', kind: 'heal', value: 140, also: [{ kind: 'drain', value: 0.3 }] },
  abyss_summoner: { name: '冥竜の咆哮', kind: 'blast', value: 20, also: [{ kind: 'chain', value: 120 }] },
};

/** そのキャラの連鎖（キャラ固有→職業の順） */
export function linkFor(id: string, base?: string): LinkDef | undefined {
  return LINK_BY_ID[id] ?? LINK_BY_BASE[base ?? id];
}

/** 連鎖の説明（キャラ詳細などに出す） */
/** 連鎖のひとこと（戦闘中に頭の上へ出す短い説明。複合効果は「＋」でつなぐ） */
export function linkShort(l: LinkDef): string {
  const one = (p: { kind: LinkKind; value: number }): string => {
    switch (p.kind) {
      case 'power': return `威力+${Math.round(p.value * 100)}%`;
      case 'blast': return '爆発↑';
      case 'poison': return '毒';
      case 'snare': return '足止め';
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
  return linkParts(l).map(one).join('＋');
}

/** 連鎖の説明（複合効果は「＋」でつなぐ） */
export function linkText(l: LinkDef): string {
  return linkParts(l).map((p) => partText(p)).join('＋');
}

function partText(l: { kind: LinkKind; value: number }): string {
  switch (l.kind) {
    case 'power': return `通り抜けた味方の弾の威力 +${Math.round(l.value * 100)}%`;
    case 'blast': return `通り抜けた味方の弾の爆発が大きくなる（半径 +${l.value}）`;
    case 'poison': return `通り抜けた味方の弾に毒（3ターン・毎ターン ${l.value}）`;
    case 'snare': return `通り抜けた味方の弾に足止め（当たった敵の手番 +${l.value}）`;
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
