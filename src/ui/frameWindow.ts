/** 飾り絵の枠の窓（絵の幅・高さに対する割合：左・右・上・下）。中の絵はこの中だけに描く（StoryScene・遠征で共用） */
export const FRAME_WINDOW: Record<string, [number, number, number, number]> = {
  ui_stage_frame: [0.03, 0.969, 0.089, 0.929],
  ui_stage_frame_boss: [0.073, 0.926, 0.101, 0.848],
  ui_scene_window: [0.06, 0.939, 0.136, 0.755],
};
/** 枠の窓の四角（少しだけ枠の下にもぐらせる） */
export function windowRect(x: number, y: number, w: number, h: number, f: [number, number, number, number]) {
  const m = 2;
  return { x: x + w * f[0] - m, y: y + h * f[2] - m, w: w * (f[1] - f[0]) + m * 2, h: h * (f[3] - f[2]) + m * 2 };
}
