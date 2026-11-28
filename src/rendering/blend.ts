import Phaser from 'phaser';

/**
 * 透過キャンバス向けの加算合成。
 * Phaser 標準の ADD は転送先アルファを係数に使うため、3D背景を透かすための透過キャンバス上では
 * 透明部分が下の発光を暗くし、四角い跡が出る。色だけを加算しアルファは変えないモードを使う。
 */
export const blend = { glow: Phaser.BlendModes.ADD as number };

export function registerBlendModes(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl as WebGLRenderingContext | undefined;
  if (!gl || typeof r.addBlendMode !== 'function') return;
  blend.glow = r.addBlendMode([gl.ONE, gl.ONE, gl.ZERO, gl.ONE], gl.FUNC_ADD);
}
