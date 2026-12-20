/**
 * 状態の反応（2026-12-17・DECISIONS 462 の試し）：仲間の付けた状態に、別の仲間の攻撃が重なると反応が起きる。
 * - 引火：毒の敵に火の攻撃 → 残りの毒をまとめて受ける（燃焼は除く。HP1 は残す）
 * - 溶解：凍結した敵に火の攻撃 → ×1.5、凍結は解ける
 * - 感電：雷の連鎖は、弱点の印・脆弱の付いた敵へ先に跳び、×1.5
 * - 眠りの不意打ち：眠っている敵への跳び掛かりは、背中から当たった扱い
 * データ駆動：倍率と「火の攻撃」になるキャラはここで決める。on を false にすると全部止まる（試算の比較用）。
 */
import type { TankId } from './tanks';
import type { WeaponId, WarheadDef } from './weapons';

export const REACTIONS = {
  on: true,
  /** 溶解の倍率 */
  melt: 1.5,
  /** 感電の倍率 */
  shock: 1.5,
  /** 感電：印・脆弱の敵はこの割合の距離とみなして先に選ぶ */
  shockPull: 0.5,
  /** 引火：毒の残り（1回分×残りの手番）に掛ける倍率 */
  ignite: 1,
};

/** 攻撃がすべて火になるキャラ */
export const FIRE_USERS: readonly TankId[] = ['crimson_sword', 'powder_alchemist', 'glen'];
/** 火の攻撃になるわざ */
export const FIRE_WEAPONS: readonly WeaponId[] = ['meteor', 'fire_field', 'flame_wave', 'rekindle'];

/** 反応の種類（status イベントの value に入れる） */
export const REACT = { ignite: 1, melt: 2, shock: 3, ambush: 4, ninja: 5, wing: 6, shadow: 7, bloom: 8 } as const;
export const REACT_TEXT: Record<number, string> = { 1: '引火！', 2: '溶解！', 3: '感電！', 4: '寝込みを襲う！', 5: '忍びの追撃！', 6: '光の追撃！', 7: '影の追撃！', 8: '開花！' };
export const REACT_COLOR: Record<number, number> = { 1: 0xff8040, 2: 0x80e0ff, 3: 0xfff060, 4: 0xc090ff, 5: 0xff789a, 6: 0xffec92, 7: 0xac8aff, 8: 0xff99d6 };

export function isFireHit(ownerId: TankId, wh: WarheadDef, weaponId: WeaponId | undefined): boolean {
  if (!REACTIONS.on) return false;
  if (wh.zone?.kind === 'fire') return true;
  if (FIRE_USERS.includes(ownerId)) return true;
  return weaponId !== undefined && FIRE_WEAPONS.includes(weaponId);
}
