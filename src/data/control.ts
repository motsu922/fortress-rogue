import { HERO_SKILLS } from './heroSkills';
import type { TankId } from './tanks';
import type { WarheadDef } from './weapons';

/** 火力を出す手順。攻撃・守護・支援・特殊の役割とは別に、主なダメージ源で分類する。 */
export type DamageStyle = 'aggro' | 'control';
export const DAMAGE_STYLE_NAME = { aggro: 'アグロ系', control: 'コントロール系' } as const;
const SETUP: Partial<Record<TankId, string>> = {
  flower_fairy: '弱体を2〜3個重ねて開花',
  marionetta: '撃てる使い魔を2体以上そろえて号令',
  anemone: '使い魔を置き、糸の守りで追撃',
  clock_tinker: 'ぜんまい兵を置き、整備で追撃',
  magnet_tinker: '印を付けた敵を2体以上まとめて攻撃',
  powder_alchemist: '設置した爆薬樽を味方の爆風で起爆',
  dragonblood: '攻撃を受けて逆鱗をため、接近して解放',
  abyss_knight: '影の兵を敵のそばに集めて号令',
};

export function damageStyleOf(id: TankId): DamageStyle {
  return SETUP[id] ? 'control' : 'aggro';
}

export function damageHint(id: TankId): string {
  return HERO_SKILLS[id]?.play ?? SETUP[id] ?? '下準備なしで直接ダメージを与える';
}

// DECISIONS 609。条件を満たした一撃だけに加算する。実機での調整前の仮値。
export const CONTROL = {
  bloomExtra: 180, magnetExtra: 0.5, kegMult: 1.5, ownVolley: 2,
} as const;

export function bloomPower(f: NonNullable<WarheadDef['bloom']>, count: number): number {
  const extra = Math.max(0, Math.min(3, count) - 1);
  return f.damage + count * f.perDebuff + extra * CONTROL.bloomExtra;
}

export function crushMult(m: NonNullable<WarheadDef['magnetCrush']>, count: number): number {
  return 1 + m.perMark * Math.min(count, m.max) + (count >= 2 ? CONTROL.magnetExtra : 0);
}

/** 爆風で早めに起爆した分だけを強化。時間切れ・敵による起爆は設置時の威力。 */
export function triggeredKeg(blast: WarheadDef, allied: boolean): WarheadDef {
  return allied ? { ...blast, damage: Math.round(blast.damage * CONTROL.kegMult) } : blast;
}
