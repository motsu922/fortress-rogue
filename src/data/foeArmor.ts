/**
 * 見下ろし戦闘の敵の防御（DECISIONS 721、数値は仮）。編成で答えを変えさせるための3種類。
 *  shell（甲殻）：何を当てても1ずつ（技は型ごとの手数ぶん）。HPは「当てる回数」で、攻撃が止まると戻る。軽技の英雄が得意
 *  plate（重装）：value 以下のダメージを弾く。大技の一撃で貫く
 *  hide（厚皮）：1回ごとに value を引く（最低1）
 */
export type ArmorKind = 'shell' | 'plate' | 'hide';
export const ARMOR_KINDS: readonly ArmorKind[] = ['shell', 'plate', 'hide'];
export interface Armor { kind: ArmorKind; value: number }
export const ARMORS: Record<ArmorKind, { name: string; color: string; tip: string; good: string }> = {
  shell: { name: '甲殻', color: '#7fe3ff', tip: '1ずつしか通らない。手数で削ろう', good: '手数の技' },
  plate: { name: '重装', color: '#ffb35c', tip: '弱い攻撃を弾く。大技で貫こう', good: '一撃の技' },
  hide: { name: '厚皮', color: '#c9e07a', tip: '1回ごとにダメージが減る。軽い連打は不利', good: '重い技' },
};
const SHELL = /^(mob_dango|mob_crab|mob_scarab|mob_hermit)$/;
const PLATE = /^(mob_frost|golem|cyclops|abyss_knight|shadow_guard|drax|dragonblood|dragonblood_giant|guardian)$/;
const HIDE = /^(mob_cactus|mob_ram|orc_warrior|orc_chief|troll|dragonblood_soldier|dragonbone_warrior|earth_drake|crystal_king)$/;
export const ARMOR = {
  /** この順番のステージから出る（0 = 1-1）。重装は、大技を持つルミナが加わった後 */
  from: { shell: 1, plate: 6, hide: 6 },
  /** 甲殻のHP（当てる回数）。取り巻き・主な敵 */
  hits: [9, 18], hitsPerRank: .06,
  /** 甲殻が1戻るまでの秒数と、最後に当ててから戻り始めるまでの秒数。攻撃を続けていれば戻らない（DECISIONS 732） */
  mend: 1, calm: 4,
  /** この秒数の間に同じ英雄が当てた弾は1回と数える（通常攻撃・技） */
  sameHit: [.6, .12],
  /** 重装が弾くダメージの上限と、ステージが進むごとの伸び。弾くのでHPは少なめ */
  limit: 200, limitPerRank: 2, plateHp: .8,
  hide: 14, hidePerRank: .35,
} as const;

export function armorOf(id: string, rank: number): Armor | undefined {
  const kind: ArmorKind | undefined = SHELL.test(id) ? 'shell' : PLATE.test(id) ? 'plate' : HIDE.test(id) ? 'hide' : undefined;
  if (!kind || rank < ARMOR.from[kind]) return;
  return { kind, value: kind === 'plate' ? Math.round((ARMOR.limit + rank * ARMOR.limitPerRank) / 10) * 10 : kind === 'hide' ? Math.round(ARMOR.hide + rank * ARMOR.hidePerRank) : 1 };
}
/** 防御に合わせたHP。hp は防御が無いときの値、main は報酬を持つ主な敵 */
export const armoredHp = (a: Armor | undefined, hp: number, rank: number, main: boolean) =>
  a?.kind === 'shell' ? Math.round(ARMOR.hits[main ? 1 : 0] * (1 + rank * ARMOR.hitsPerRank * .5)) : a?.kind === 'plate' ? Math.round(hp * ARMOR.plateHp) : hp;
/** 実際に通るダメージ。0 は弾かれた */
export const throughArmor = (a: Armor | undefined, n: number, hits = 1) =>
  !a ? n : a.kind === 'shell' ? Math.min(hits, n) : a.kind === 'plate' ? (n <= a.value ? 0 : n) : Math.max(1, n - a.value);
