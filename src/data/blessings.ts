import type { TankDef } from './tanks';

/** 祝福：遠征の間だけ、パーティ全員に効く強化（重ねて取ると重なる） */
export type BlessingId = 'sharp' | 'iron' | 'vigor' | 'stride' | 'calm_wind' | 'eagle' | 'blast' | 'quick' | 'stamina' | 'regen' | 'leap' | 'guard';

export interface BlessingDef {
  id: BlessingId;
  name: string;
  text: string;
  apply: (d: TankDef) => TankDef;
}

const B = (id: BlessingId, name: string, text: string, apply: (d: TankDef) => TankDef): BlessingDef => ({ id, name, text, apply });

export const BLESSINGS: Record<BlessingId, BlessingDef> = {
  sharp: B('sharp', '鋭刃の祝福', '与えるダメージ +15%', (d) => ({ ...d, firepower: d.firepower * 1.15 })),
  iron: B('iron', '鋼の祝福', '受けるダメージ -12%', (d) => ({ ...d, armor: d.armor * 0.88 })),
  vigor: B('vigor', '活力の祝福', '最大HP +15%', (d) => ({ ...d, maxHp: Math.round(d.maxHp * 1.15) })),
  stride: B('stride', '健脚の祝福', '移動の速さ +15%', (d) => ({ ...d, moveRange: d.moveRange * 1.3 })),
  calm_wind: B('calm_wind', '凪の祝福', '自分の弾が受ける風 -40%', (d) => ({ ...d, windScale: (d.windScale ?? 1) * 0.6 })),
  eagle: B('eagle', '鷹の目の祝福', '頭へのクリティカルの倍率 +0.3', (d) => ({ ...d, weakPointBonus: (d.weakPointBonus ?? 0) + 0.3 })),
  blast: B('blast', '爆炎の祝福', '地形を壊す力 +25%', (d) => ({ ...d, craterMult: d.craterMult * 1.25 })),
  quick: B('quick', '疾風の祝福', '攻撃と技の待ち時間 -12%', (d) => ({ ...d, delayMult: d.delayMult * 0.88 })),
  // スタミナは廃止（DECISIONS 400）。古い遠征の記録のために名前だけ残す。何も変えないので選択肢には出ない
  stamina: B('stamina', '持久の祝福', '（廃止）', (d) => d),
  regen: B('regen', '癒しの祝福', '約2秒ごとにHP 4%回復', (d) => ({ ...d, regen: (d.regen ?? 0) + 0.04 })),
  leap: B('leap', '天駆の祝福', 'ジャンプ・跳躍が高い（×1.25）', (d) => ({ ...d, jumpMult: (d.jumpMult ?? 1) * 1.25 })),
  guard: B('guard', '守りの祝福', '爆風の余波・かすりで受けるダメージ -30%', (d) => ({ ...d, blastTakenMult: (d.blastTakenMult ?? 1) * 0.7 })),
};
export const BLESSING_LIST: BlessingDef[] = Object.values(BLESSINGS);
/** 見下ろし戦闘では効き目の無い祝福（風・地形・ジャンプ・爆風）。遠征の3択には出さない（DECISIONS 716） */
export const VALLEY_DULL: readonly BlessingId[] = ['stamina', 'calm_wind', 'blast', 'leap', 'guard'];
/** 健脚の祝福1つあたりの、見下ろし戦闘の移動の速さ */
export const STRIDE_SPEED = 1.15;

/** 祝福を順に重ねる */
export function applyBlessings(def: TankDef, ids: readonly BlessingId[] | undefined): TankDef {
  let d = def;
  for (const id of ids ?? []) if (BLESSINGS[id]) d = BLESSINGS[id].apply(d);
  return d;
}
