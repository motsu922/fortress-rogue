import type { SpriteManifest } from '../rendering/spriteSheets';
import { FOES, PARTY } from '../data/scroll';

declare global {
  interface Window { meadowFiles?: Record<string, string> }
}
export const url = (path: string) => window.meadowFiles?.[path] ?? './' + path;
export const paths = {
  far: 'backgrounds/dayMeadow_far.png', near: 'backgrounds/dayMeadow_mid.png',
  soil: 'terrain/dayMeadow.png', skills: 'sprites/icons/skill_icons.webp',
  iai: 'sprites/icons/icon_iai.webp', sword: 'sprites/icons/icon_ui_swords.png',
};
export const sounds = ['slash', 'shino_flash', 'explode_s', 'bow', 'levelup', 'jump', 'select', 'buff', 'reward', 'defeat', 'charge', 'magic_cast'] as const;
type Sound = typeof sounds[number];

export function sources(m: SpriteManifest) {
  const files: Record<string, string> = { ...paths };
  for (const p of PARTY) files['face' + p.id] = 'portraits/' + p.id + '.webp';
  for (const id of [...PARTY.map(p => p.id), ...Object.keys(FOES)]) files[id] = 'sprites/' + m.units![id].file;
  for (const id of ['slash', 'fire', 'magic', 'spark', 'gold', 'meteor', 'moon', 'dirt', 'holy']) files[id] = 'sprites/' + m.effects![id].file;
  for (const id of ['arrow', 'bomb', 'orb']) files[id] = 'sprites/' + m.projectiles![id].file;
  return files;
}

export async function loadMeadow() {
  const manifest: SpriteManifest = await (await fetch(url('sprites/manifest.json'))).json();
  const images: Record<string, HTMLImageElement> = {};
  await Promise.all(Object.entries(sources(manifest)).map(async ([key, path]) => {
    const image = new Image();
    image.src = url(path);
    await image.decode();
    images[key] = image;
  }));
  return { manifest, images };
}
export type MeadowArt = Awaited<ReturnType<typeof loadMeadow>>;

// スマホの同時再生数を制限。同じ音の連打で再生中の音を毎フレーム巻き戻さない。
export class MeadowSound {
  enabled = true;
  private music = new Audio(url('audio/bgm_grass.mp3'));
  private effects = new Map<Sound, HTMLAudioElement>();
  constructor() {
    this.music.loop = true;
    this.music.volume = .19;
  }
  play(on: boolean) {
    if (this.enabled && on) void this.music.play().catch(() => {});
    else {
      this.music.pause();
      for (const fx of this.effects.values()) fx.pause();
    }
  }
  sound(id: Sound) {
    if (!this.enabled) return;
    let fx = this.effects.get(id);
    if (!fx) {
      fx = new Audio(url('audio/sfx/sfx_' + id + '.mp3'));
      fx.volume = .32;
      this.effects.set(id, fx);
    }
    if (!fx.paused) return;
    fx.currentTime = 0;
    void fx.play().catch(() => {});
  }
}
