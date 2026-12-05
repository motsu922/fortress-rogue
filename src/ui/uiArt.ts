import Phaser from 'phaser';

/**
 * 戦闘画面の UI の絵（public/ui/*.webp。DECISIONS 233）。読み込む前・無いときは、今までどおりゲームが線で描く。
 * 元の画像は art/source/ui/*_raw.png（切り分けは docs/ART_PROMPTS_UI_RICH.md の部品の一覧に対応）。
 */
export const UI_ART = [
  'fire_btn_0',
  'fire_btn_1',
  'fire_btn_2',
  'power_frame',
  'power_fill',
  'skill_frame_1',
  'medal_ally',
  'medal_enemy',
  'medal_now',
  'atb_frame',
  'panel_big',
  'ribbon',
] as const;
export type UiArtKey = (typeof UI_ART)[number];

export const uiKey = (k: UiArtKey) => `ui:${k}`;
export const hasUi = (scene: Phaser.Scene, k: UiArtKey) => scene.textures.exists(uiKey(k));

/** まだ読み込んでいない UI の絵を読み込む。終わったら onDone（全部あればすぐ） */
export function loadUiArt(scene: Phaser.Scene, onDone: () => void): void {
  const missing = UI_ART.filter((k) => !hasUi(scene, k));
  if (!missing.length) return onDone();
  for (const k of missing) scene.load.image(uiKey(k), `ui/${k}.webp`);
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
    if (scene.sys.isActive()) onDone();
  });
  scene.load.start();
}

/** 行動順のメダル：穴の中心（画像の高さに対する割合）と穴の直径（幅に対する割合） */
export const MEDAL_HOLE: Record<'medal_ally' | 'medal_enemy' | 'medal_now', { cy: number; d: number }> = {
  medal_ally: { cy: 0.5, d: 0.48 },
  medal_enemy: { cy: 0.5, d: 0.5 },
  medal_now: { cy: 0.572, d: 0.545 },
};
/** パワーバーの枠：中の溝の位置（枠の大きさに対する割合） */
export const POWER_GROOVE = { x0: 0.1076, x1: 0.9003, y0: 0.322, y1: 0.728 };
/** 足元の行動ゲージの枠：中の溝 */
export const ATB_GROOVE = { x0: 0.18, x1: 0.82, y0: 0.31, y1: 0.69 };
