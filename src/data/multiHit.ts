/**
 * 1回当てると、続けて何発も入る技（多段ヒット。DECISIONS 756、数値は仮）。
 * 合計の威力は1発の時と同じで、時間を空けて分けるだけ。防御は合計で1回だけ計算するので、重装・厚皮・甲殻との相性も変わらない。
 * 隕石・狙撃・紅月一閃のような「一撃」の技は、あえて入れない。
 */
const HITS: Record<string, number> = {
  'storm:bouncer': 3,
  'vulcan:thunder': 3, 'olga:thunder': 3,
  'medic:holy': 4,
  'crimson_sword:crimson_slash': 4, 'crimson_sword:flame_wave': 3,
  'gambler:bouncer': 3,
  'iron_gunner:drill_shot': 5,
  'glen:flame_wave': 6,
  'marionetta:puppet_thread': 4,
  'abyss_knight:soul_chain': 4,
  'elf_archer:leaf_arrow': 4,
  'shadow_hunter:shadow_step': 3,
  'storm_dragoon:thunder_spear': 4,
  'cat_blades:swap_blade': 3,
  'magnet_tinker:magnet_crush': 5,
  'flower_fairy:bloom': 5,
};
export const MULTI = {
  /** 次の1発までの秒数 */
  gap: .1,
  /** 最後の1発の重さ（ほかは1） */
  last: 1.8,
} as const;
export const hitsOf = (hero: string, weapon: string): number => HITS[hero + ':' + weapon] ?? 1;
/** 合計を変えずに分ける。合計が発数より少なければ、1ずつの発数に減らす */
export function splitHits(total: number, hits: number): number[] {
  const n = Math.min(hits, Math.floor(total));
  if (n <= 1) return [total];
  const each = Math.max(1, Math.floor(total / (n - 1 + MULTI.last)));
  return [...Array<number>(n - 1).fill(each), total - each * (n - 1)];
}
