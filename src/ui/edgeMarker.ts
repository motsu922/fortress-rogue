interface Point { x: number; y: number }

/** 円の直径は38。画面の縁に沿って最も近い空きを探し、満杯のときだけ内側にもう一列作る。 */
export function edgeMarker(
  x: number, y: number, side: -1 | 0 | 1, min: number, max: number,
  placed: readonly Point[], count: number,
): Point {
  const step = 44;
  if (!count) return { x, y };
  const limit = Math.floor((max - min) / step) * 2;
  for (let lane = 0; lane < (side ? 2 : 1); lane++) {
    const column = x - side * lane * 68;
    const center = side ? y : x;
    for (let i = 0; i <= limit; i++) {
      const pos = center + (i % 2 ? -(i + 1) : i) * step / 2;
      if (pos < min || pos > max) continue;
      const cx = side ? column : pos;
      const cy = side ? pos : y;
      let j = 0;
      while (j < count && (Math.abs(placed[j].x - cx) >= step || Math.abs(placed[j].y - cy) >= step)) j++;
      if (j === count) return { x: cx, y: cy };
    }
  }
  return { x, y };
}
