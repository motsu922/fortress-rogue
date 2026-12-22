import type Phaser from 'phaser';
import { strikeZones } from '../combat/bossStrike';
import { bossArt, type BossFilm } from '../data/bossArts';
import type { TankId } from '../data/tanks';
import { filmOf, type Film } from '../data/skillFilms';
import { blend } from '../rendering/blend';

const prefix = 'skill-film-';
export function requestSkillFilms(scene: Phaser.Scene, units: readonly { tankId: TankId; bossStage?: string }[]) {
  const films = new Set<Film | BossFilm>();
  for (const u of units) {
    const name = u.bossStage ? bossArt(u.bossStage, u.tankId)?.film : filmOf(u.tankId);
    if (name) films.add(name);
    if (u.bossStage && name) {
      const origin = { x: 0, y: 0 };
      for (const z of strikeZones(u.bossStage, origin, origin)) if (z.film) films.add(z.film);
    }
  }
  const big = [...films].filter(f => f !== 'flare' && f !== 'prism').length;
  // 通常は高精細版。SSRが4種類以上同時に出る場合は1本約3.4MiBに抑える。
  const keep = new Set<string>();
  for (const f of films) {
    const small = big > 3 || f === 'prism' || f === 'flare';
    const key = prefix + f;
    keep.add(key);
    const width = small ? 256 : 448;
    if (scene.textures.exists(key)) {
      if (scene.textures.getFrame(key, 0)?.width === width) continue;
      scene.textures.remove(key);
    }
    scene.load.spritesheet(key, 'fields/skills/' + f + (small ? '-small' : '') + '.webp',
      { frameWidth: width, frameHeight: width * 9 / 16 });
  }
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith(prefix) && !keep.has(key)) scene.textures.remove(key);
  }
}

export function filmSprite(scene: Phaser.Scene, film: Film | BossFilm) {
  const key = prefix + film;
  if (!scene.textures.exists(key)) return;
  const sprite = scene.add.image(0, 0, key, 0).setName(key).setBlendMode(blend.glow);
  sprite.texture.setFilter(0); // Phaser.Textures.FilterMode.LINEAR
  return sprite;
}

export const filmFrame = (t: number) => Math.max(0, Math.min(23, Math.floor(t * 24)));
