/**
 * ストーリーの重要な敵のわざ（DECISIONS 476）。HP・攻撃力・防御などの数値は変えず、わざを戦況を動かす性能にする。
 * ストーリーのそのステージに出たときだけ効く（遠征・対戦・図鑑の同じ魔物や、同じ見た目の雑魚の敵は今のまま）。
 * わざは今あるわざの仕組み（場・吹き飛ばし・移動封じ・貫通・盾・使い魔など）を組み合わせて作る。
 */
import type { TankDef, TankId } from './tanks';
import type { WarheadDef, WeaponDef, WeaponId } from './weapons';

export type BossKitId = 'shadow_dragon' | 'gate_hound' | 'zakar_final' | 'blood_giant' | 'blood_hydra' | 'bone_dragon' | 'chief' | 'hydra' | 'dragon' | 'golem' | 'giant' | 'zakar' | 'zakar_first' | 'drax' | 'baldo' | 'hero_zakar' | 'hero_drax' | 'hero_baldo' | 'hero_olga';

export interface BossKit {
  /** 一覧・記録用の呼び名 */
  label: string;
  /** わざごとの作り変え（元のわざ → 強くしたわざ）。名前は weaponNames で付ける */
  weapons: Partial<Record<WeaponId, (w: WeaponDef) => WeaponDef>>;
  weaponNames?: Partial<Record<WeaponId, string>>;
  /** 特性の表示（数値の特性はそのまま。説明だけ足す） */
  traitNote?: string;
}

const wh = (w: WeaponDef, add: Partial<WarheadDef>): WeaponDef => ({ ...w, warhead: { ...w.warhead, ...add } });
const child = (w: WeaponDef, add: Partial<WarheadDef>): WeaponDef => (w.split ? { ...w, split: { ...w.split, child: { ...w.split.child, ...add } } } : w);
const desc = (w: WeaponDef, description: string, cooldownTurns?: number): WeaponDef => ({ ...w, description, ...(cooldownTurns !== undefined ? { cooldownTurns } : {}) });

/** 号令を戦場の味方ほぼ全員に（半径・早まる量） */
const BIG_RALLY = { radius: 260, attack: 1.3, actions: 2, haste: 80 };
/** 守りの壁に、近くの味方への盾を足す */
const WALL_SHIELD = { radius: 120, amount: 350 };
/** 足止めの網（移動封じ＋スロウ） */
const NET: Partial<WarheadDef> = { root: true, snare: { delay: 90 }, blastRadius: 50, craterRadius: 14, craterShape: 'circle', rockPower: 0.4 };

/** 冥府の門：隕石の代わりに、落ちた所へ冥府の兵（使い魔）を呼ぶ */
const ZAKAR_GATE = (w: WeaponDef): WeaponDef =>
  desc({ ...w, behavior: 'standard', meteor: undefined, hitPad: undefined, muzzleSpeed: 520, warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, turret: { hp: 700, turns: 3, damage: 120, range: 650, kind: 'shadow' } } },
    '冥府の門を開き、落ちた所に冥府の兵を呼ぶ。兵は自分の手番3回が終わるまで、毎ターン近くの敵を撃つ。', 2);

/**
 * 仲間になったストーリーの専用キャラのわざ（DECISIONS 479）。敵のときの組を下敷きに、仲間として釣り合うよう少し軽くする。数値は仮。
 * 冥府の兵：HP 500・威力 100・自分の手番3回（敵のザカールは 700・120）。消えるときの爆発はキャラの特性（familiarBurst）
 */
const HERO_ZAKAR_GATE = (w: WeaponDef): WeaponDef => {
  const g = ZAKAR_GATE(w);
  return desc({ ...g, warhead: { ...g.warhead, turret: { hp: 500, turns: 3, damage: 100, range: 650, kind: 'shadow' } } },
    '冥府の門を開き、落ちた所に冥府の兵を呼ぶ。兵は自分の手番3回のあいだ、毎ターン近くの敵を撃つ。時間切れで消えるとき、その場で爆ぜる。', 2);
};

export const BOSS_KITS: Record<BossKitId, BossKit> = {
  chief: {
    label: '族長',
    weapons: {
      rally: (w) => desc(wh(w, { buff: BIG_RALLY }), '戦場の仲間ほぼ全員の攻撃を、次の2回の攻撃まで1.3倍にし、手番を大きく早める。', 3),
      split: (w) => desc(child(w, { snare: { delay: 60 } }), '最高点で5つに分かれて降る。当たった敵はスロウになる。'),
    },
    weaponNames: { rally: '族長の大号令' },
  },
  hydra: {
    label: 'ヒュドラ',
    weapons: {
      poison: (w) => desc(wh(w, { zone: { kind: 'miasma', radius: 100, turns: 3, amount: 70 } }), '毒の息。当たった敵は毒を受け、着いた所に毒の沼の雲が3手番のあいだ残る。雲の中で手番を始めた敵は毒を受け、受けるダメージが増える。', 2),
      split: (w) => desc(child(w, { poison: { turns: 2, damage: 50 } }), '三つの首から毒液を吐き、5つに分かれて降る。当たった敵は毒を受ける。'),
    },
    weaponNames: { poison: '毒沼の息' },
  },
  dragon: {
    label: '紫晶竜',
    weapons: {
      meteor: (w) => desc(wh(w, { zone: { kind: 'fire', radius: 90, turns: 3, amount: 140 } }), '竜星を落とす。落ちた所は3手番のあいだ燃え続け、その中で手番を始めた敵は焼かれる。', 2),
      normal: (w) => desc(wh(w, { knockback: 140 }), '紫の炎の息。当たった敵を大きく吹き飛ばす。崖の近くなら落ちることも。'),
    },
    weaponNames: { meteor: '竜星・焦土', normal: '竜の咆哮' },
  },
  golem: {
    label: '水晶ゴーレム',
    weapons: {
      bulwark: (w) => desc(wh(w, { shield: WALL_SHIELD }), '水晶の壁を建て、壁の近くの仲間に、ダメージを肩代わりする水晶の盾を張る。', 2),
      piercer: (w) => desc({ ...wh(w, { root: true }), pierceUnits: { max: 3, damageMult: 0.85 } }, '地形と敵の体を貫く水晶の槍。一列に並んだ敵を3体まで貫き、当たった敵は次の手番で歩けない。'),
    },
    weaponNames: { bulwark: '水晶の結界' },
  },
  giant: {
    label: '巨人',
    weapons: {
      quake: (w) => desc(wh(w, { knockback: 160, craterRadius: 40 }), '地面を広く叩き割り、まわりの敵を大きく吹き飛ばす。崖の近くなら落ちることも。', 2),
      rally: (w) => desc(wh(w, { buff: BIG_RALLY }), '戦場の仲間ほぼ全員の攻撃を、次の2回の攻撃まで1.3倍にし、手番を大きく早める。', 3),
    },
    weaponNames: { quake: '大地砕き', rally: '巨人の雄叫び' },
  },
  zakar: {
    label: 'ザカール',
    weapons: {
      meteor: (w) => ZAKAR_GATE(w),
      airstrike: (w) => desc(w.airstrike ? { ...w, airstrike: { ...w.airstrike, bombs: 7, bomb: { ...w.airstrike.bomb, vuln: 0.3 } } } : w, '合図の着弾点に冥府の竜を呼び、上空から火の玉を7つ一列に落とす。当たった敵は、次に受ける一撃が1.3倍になる。'),
    },
    weaponNames: { meteor: '冥府の門', airstrike: '冥竜の大群' },
  },
  // ザカールの初登場（3-4）は軽く：冥府の兵だけ。竜の群れは今のまま（有輝さん 12/19「3-4を軽くして組み込む」）
  zakar_first: {
    label: 'ザカール（初登場）',
    weapons: {
      meteor: (w) => ZAKAR_GATE(w),
    },
    weaponNames: { meteor: '冥府の門' },
  },
  drax: {
    label: 'ドラクス',
    weapons: {
      terrain: (w) => desc(wh(w, NET), '竜狩りの網を投げる。当たった敵は次の手番で歩けず、スロウになる。', 2),
      bulwark: (w) => desc(wh(w, { shield: WALL_SHIELD }), '竜血の壁を建て、壁の近くの仲間にダメージを肩代わりする盾を張る。', 2),
    },
    weaponNames: { terrain: '竜狩りの網' },
  },
  baldo: {
    label: 'バルド',
    weapons: {
      terrain: (w) => desc(wh(w, NET), '影の鎖で縛る。当たった敵は次の手番で歩けず、スロウになる。', 2),
      bulwark: (w) => desc(wh(w, { shield: WALL_SHIELD }), '門の大盾を建て、盾の近くの仲間にダメージを肩代わりする影の守りを張る。', 2),
    },
    weaponNames: { terrain: '影の鎖', bulwark: '門の大盾' },
  },
  shadow_dragon: {
    label: '影の紫晶竜',
    weaponNames: { normal: '影縫い', meteor: '影の紋章' },
    weapons: {
      normal: w => desc(wh(w, { root: true }), '影を縫い付け、次の手番の移動を封じる。'),
      meteor: w => desc(wh(w, { zone: { kind: 'magnet', radius: 95, amount: 55, turns: 2 } }), '影の核を落とし、周囲の敵を引き寄せる。', 2),
    },
  },
  gate_hound: {
    label: '冥府の番犬',
    weaponNames: { normal: '鎖の牙', poison: '冥府の鎖', split: '三首の追撃' },
    weapons: {
      normal: w => desc(wh(w, { root: true }), '牙で捕まえて次の手番の歩行を封じる。'),
      poison: w => desc({ ...wh(w, { poison: undefined, ...NET }), fx: { ...w.fx, color: 0xa79aff, trailColor: 0x855cee } }, '鎖で歩行を封じ、手番を遅らせる。', 2),
      split: w => desc(child(w.split ? { ...w, split: { ...w.split, count: 3 } } : w, { vuln: .2 }), '三つの牙で次の一撃を1.2倍にする。'),
    },
  },
  zakar_final: {
    label: '冥門のザカール',
    weaponNames: { normal: '魂の刻印', meteor: '魂の牢獄', airstrike: '冥門の封印' },
    weapons: {
      normal: w => desc(wh(w, { vuln: .25 }), '魂に傷を刻み、次に受ける一撃を1.25倍にする。'),
      meteor: w => desc(wh(w, { root: true, snare: { delay: 60 } }), '魂を縛り、移動を封じて手番を遅らせる。', 2),
      airstrike: w => desc(w.airstrike ? { ...w, airstrike: { ...w.airstrike, bombs: 4, bomb: { ...w.airstrike.bomb, root: true } } } : w, '四つの封印で移動を封じる。'),
    },
  },
  blood_giant: {
    label: '竜血の巨人',
    weaponNames: { normal: '溶岩弾', quake: '煮えたぎる大地', rally: '竜鱗の鎧' },
    weapons: {
      normal: w => desc(wh(w, { knockback: 95 }), '溶岩の塊をぶつけて吹き飛ばす。'),
      quake: w => desc(wh(w, { zone: { kind: 'fire', radius: 98, amount: 105, turns: 2 } }), '砕いた大地を2手番の間燃やす。', 2),
      rally: w => desc(wh(w, { buff: undefined, shield: { radius: 175, amount: 230 } }), '周囲の仲間を竜鱗の盾で守る。', 3),
    },
  },
  blood_hydra: {
    label: '竜血のヒュドラ',
    weaponNames: { poison: '腐食の猛毒', split: '竜血散弾' },
    weapons: {
      poison: w => desc(wh(w, { poison: { turns: 2, damage: 90 }, vuln: .25 }), '猛毒で防御を崩し、次に受ける一撃を1.25倍にする。', 2),
      split: w => desc(child(w, { snare: { delay: 45 } }), '粘つく竜血で手番を遅らせる。'),
    },
  },
  bone_dragon: {
    label: '目覚めた亡骸',
    weaponNames: { normal: '骨の槍', meteor: '墓標落とし', split: '骨翼の欠片' },
    weapons: {
      normal: w => desc({ ...w, pierceUnits: { max: 3, damageMult: .75 } }, '三人まで貫く骨の槍を放つ。'),
      meteor: w => desc(wh(w, { craterRadius: 48, knockback: 120 }), '骨の塊を落として足場を掘り抜き、吹き飛ばす。', 2),
      split: w => desc(child(w, { vuln: .15 }), '砕け散る骨が刺さり、次に受ける一撃が1.15倍になる。'),
    },
  },
  hero_zakar: {
    label: 'ザカール（仲間）',
    weapons: {
      meteor: (w) => HERO_ZAKAR_GATE(w),
      airstrike: (w) => desc(w.airstrike ? { ...w, airstrike: { ...w.airstrike, bomb: { ...w.airstrike.bomb, vuln: 0.25 } } } : w, '合図の着弾点に冥府の竜を呼び、上空から火の玉を一列に落とす。当たった敵は、次に受ける一撃が1.25倍になる。'),
    },
  },
  hero_baldo: {
    label: 'バルド（仲間）',
    weapons: {
      bulwark: (w) => desc(wh(w, { shield: { radius: 120, amount: 300 } }), '門の大盾を建て、盾の近くの仲間にダメージを肩代わりする守りを張る。', 2),
      // 門前払いの威力は前のまま（アルトの突進を420にしてもバルドは強くしない。DECISIONS 693）
      knock_strike: (w) => (w.melee ? { ...w, melee: { ...w.melee, damage: 180 } } : w),
    },
  },
  hero_olga: {
    label: 'オルガ（仲間）',
    weapons: {
      rally: (w) => desc(wh(w, { buff: { radius: 140, attack: 1.5, actions: 1, haste: 40, cdCut: 2, blast: 1.25 } }), '着弾点から140以内の仲間の次の攻撃が1.5倍、爆発半径が1.25倍。手番が早まり、わざの待ちが2手番ぶん縮む。', 1),
    },
  },
  hero_drax: {
    label: 'ドラクス（仲間）',
    weapons: {
      terrain: (w) => desc(wh(w, NET), '竜狩りの網を投げる。当たった敵は次の手番で歩けず、スロウになる。網にかかった敵には、ドラクスの一撃が1.3倍。', 2),
      bulwark: (w) => desc(wh(w, { shield: { radius: 120, amount: 250 } }), '竜血の壁を建て、壁の近くの仲間にダメージを肩代わりする盾を張る。', 2),
    },
  },
};

/** ステージごとの重要な敵（ステージID → 敵のID → わざの組） */
export const STORY_BOSS_KITS: Record<string, Partial<Record<TankId, BossKitId>>> = {
  '1-6': { orc_chief: 'chief' },
  '2-6': { hydra: 'hydra' },
  '3-4': { abyss_summoner: 'zakar_first' },
  '3-6': { dragon: 'dragon' },
  '4-6': { golem: 'golem' },
  '5-6': { cyclops: 'giant' },
  '6-3': { abyss_summoner: 'zakar' },
  '6-6': { dragon: 'shadow_dragon' },
  '7-6': { hydra: 'gate_hound' },
  '8-6': { abyss_summoner: 'zakar' },
  '9-5': { shadow_guard: 'baldo' },
  '9-6': { abyss_summoner: 'zakar_final', dragon: 'dragon' },
  '10-6': { dragonblood_giant: 'blood_giant' },
  '11-4': { dragonblood_chief: 'chief' },
  '11-5': { drax: 'drax' },
  '11-6': { dragonblood_hydra: 'blood_hydra' },
  '12-3': { dragonblood_chief: 'chief' },
  '12-5': { drax: 'drax' },
  '12-6': { dragon: 'bone_dragon' },
};

/** ストーリーのそのステージでの、この敵のわざの組（無ければ undefined） */
export function storyBossKit(stageId: string, tankId: TankId): BossKitId | undefined {
  return STORY_BOSS_KITS[stageId]?.[tankId];
}

/** わざの組を当てる：わざの名前を付け替え、わざを作り変える（数値の性能は変えない） */
export function applyBossKit(def: TankDef, weapons: Partial<Record<WeaponId, WeaponDef>>, base: Record<WeaponId, WeaponDef>, id: BossKitId): TankDef {
  const kit = BOSS_KITS[id];
  for (const [wid, make] of Object.entries(kit.weapons) as [WeaponId, (w: WeaponDef) => WeaponDef][]) {
    if (!def.weapons.includes(wid)) continue;
    weapons[wid] = make(weapons[wid] ?? base[wid]);
  }
  return { ...def, weaponNames: { ...def.weaponNames, ...kit.weaponNames } };
}
