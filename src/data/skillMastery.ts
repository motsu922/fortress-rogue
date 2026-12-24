import { damageStyleOf } from './control';
import { heroTypeOf } from './heroTypes';
import type { TankId } from './tanks';
import { cooldownTurns } from './turns';
import { DEFAULT_DELAYS } from './delays';
import { scaleWeaponArea, type WeaponDef } from './weapons';
import { MAX_SKILL_LEVEL, revivalRate } from './skillLevels';

/** 進化・本人の型を反映した技に一度だけ適用。育成プレビューと戦闘で共用する。 */
export function masterSkill(id: TankId, w: WeaponDef, delays = DEFAULT_DELAYS): WeaponDef & { mastery: NonNullable<WeaponDef['mastery']> } {
  const cd = cooldownTurns(w, delays);
  const h = w.warhead;
  const bonus = (label: string, changes: Partial<WeaponDef>, effect?: NonNullable<WeaponDef['mastery']>['effect']) =>
    ({ ...w, ...changes, mastery: { label, effect } });
  if (w.revive) return bonus(`HP${Math.round(revivalRate(w.revive, MAX_SKILL_LEVEL) * 100)}%で復活`, { revive: revivalRate(w.revive, MAX_SKILL_LEVEL) });
  // ネジは支援タイプでも使い魔を軸に戦う。条件を整える技を先に判定する。
  if (damageStyleOf(id) === 'control') {
    if (h.bloom) return bonus('開花の弱体1つごとの加算＋20%', {
      warhead: {...h, bloom: {...h.bloom, perDebuff: Math.round(h.bloom.perDebuff * 1.2)}},
    });
    if (w.volleyMult) return bonus('使い魔ごとに半威力で＋1発', {}, 'extraShot');
    if (w.id === 'sleep_pollen' || w.id === 'big_magnet' || w.id === 'fire_field' || w.id === 'wrath_burst')
      return bonus('効果半径＋20%', scaleWeaponArea(w, 1.2, 1.2));
  } else if (heroTypeOf(id) === 'support') {
    if (cd === 0) return bonus('HP割合が低い味方に最大HP8%の盾', {}, 'shield');
    if (cd >= 2) return bonus('HP割合が低い味方の次の攻撃＋20%', {}, 'inspire');
  }
  if ((id === 'glen' && w.id === 'fire_field') || (id === 'setsuna' && w.id === 'frozen_ground'))
    return bonus('初手から設置・変身可能', {}, 'opening');
  if (id === 'glen' && w.id === 'flame_wave') return bonus('火の海で毎手番使える', { cooldownTurns: 0 });
  if (w.cast === 'hail') return bonus('雹の半径＋20%', scaleWeaponArea(w, 1, 1.2));
  if (cd === 1 || (cd > 0 && w.id === 'smoke_step')) {
    return bonus('初手から使用可能', {}, 'opening');
  }
  if (cd >= 2) return bonus('開幕・再使用の待ち時間－1ターン', { cooldownTurns: cd - 1 });
  if (w.iaiBodies) return bonus('斬り抜ける距離＋1体分', { iaiBodies: w.iaiBodies + 1 });
  if (w.melee) return bonus('間合い＋20%', { melee: { ...w.melee, reach: Math.round(w.melee.reach * 1.2) } });
  if (w.leap) return bonus('跳び出す速さ＋10%', { leap: { ...w.leap, speed: Math.round(w.leap.speed * 1.1) } });
  if (w.guard) return bonus('手番の初回に最大HPの5%回復', {}, 'recover');
  if (h.turret) return bonus('使い魔の活動＋1ターン', { warhead: { ...h, turret: { ...h.turret, turns: h.turret.turns + 1 } } });
  return bonus(h.keg ? '樽の爆発半径＋20%' : '効果半径＋20%', scaleWeaponArea(w, 1.2, 1.2));
}

/** 本人固有の説明文にある基礎値も合わせる。 */
export function masteryDescription(text: string, w: WeaponDef): string {
  if (!w.mastery) return text;
  if (w.iaiBodies) return text.replace('6体分', w.iaiBodies + '体分');
  if (w.warhead.turret) return text.replace('手番3回', '手番' + w.warhead.turret.turns + '回');
  return text;
}
