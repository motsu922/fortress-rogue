import Phaser from 'phaser';
import { registerBlendModes } from '../rendering/blend';
import { FX_ATLAS, generateFxTextures, generateMiscTextures, generatePilotTextures, generateProjectileTextures, generateTankTextures } from '../rendering/sprites';

/** 起動：ドット絵・エフェクト用テクスチャを生成 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    registerBlendModes(this.game);
    for (const t of [...generateTankTextures(), ...generatePilotTextures(), ...generateMiscTextures(), ...generateProjectileTextures()]) this.textures.addCanvas(t.key, t.canvas);
    // エフェクト用テクスチャは1枚のアトラスにまとめる（1テクスチャで描画でき、バッチ効率が良い）
    const parts = generateFxTextures();
    const pad = 4;
    const width = parts.reduce((w, p) => w + p.canvas.width + pad, pad);
    const height = Math.max(...parts.map((p) => p.canvas.height)) + pad * 2;
    const atlas = document.createElement('canvas');
    atlas.width = width;
    atlas.height = height;
    const ctx = atlas.getContext('2d')!;
    const frames: { key: string; x: number; w: number; h: number }[] = [];
    let x = pad;
    for (const p of parts) {
      ctx.drawImage(p.canvas, x, pad);
      frames.push({ key: p.key, x, w: p.canvas.width, h: p.canvas.height });
      x += p.canvas.width + pad;
    }
    const tex = this.textures.addCanvas(FX_ATLAS, atlas)!;
    for (const f of frames) tex.add(f.key, 0, f.x, pad, f.w, f.h);
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.scene.start('Title');
  }
}
