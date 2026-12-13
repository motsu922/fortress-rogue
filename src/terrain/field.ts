/**
 * ストーリーのステージに地形を足す（DECISIONS 426）。屋根・壁・砦は板（slabs）、浮島は islands に足す。
 * 足したステージは、戦闘ごとの配置の変化と左右反転をしない（作った形のまま遊ぶ）。
 */
import type { FieldPiece } from '../core/types';
import type { StageDef } from '../data/stages';

export function withField(stage: StageDef, field: FieldPiece[]): StageDef {
  const slabs = [...(stage.slabs ?? [])];
  const islands = [...stage.islands];
  for (const f of field) {
    if (f.kind === 'slab') slabs.push({ x: f.x, y: f.y, w: f.w, h: f.h, material: f.material });
    else islands.push({ x: f.x, y: f.y, w: f.w, h: f.h });
  }
  return { ...stage, slabs, islands, fixedLayout: true, fixedSide: true };
}
