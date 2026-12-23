import type Phaser from 'phaser';
import { strikeZones } from '../combat/bossStrike';
import { bossArt, type BossFilm } from '../data/bossArts';
import type { TankId } from '../data/tanks';
import { filmOf, type Film } from '../data/skillFilms';
import { blend } from '../rendering/blend';
import { SKILL_BURSTS, SKILL_SIGILS, type PixelSheet } from '../data/skillPixels';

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
  for (const f of films) {
    for (const [kind, table] of [['burst', SKILL_BURSTS], ['sigil', SKILL_SIGILS]] as const) {
      const sheet = (table as Partial<Record<string, PixelSheet>>)[f];
      if (!sheet) continue;
      const key = pixelKey(f as Film, kind);
      keep.add(key);
      if (!scene.textures.exists(key)) {
        scene.load.spritesheet(key, `fields/skills/px/${f}-${kind}.png`, { frameWidth: sheet.w, frameHeight: sheet.h });
      }
    }
  }
  for (const key of scene.textures.getTextureKeys()) {
    if ((key.startsWith(prefix) || key.startsWith(pxPrefix)) && !keep.has(key)) scene.textures.remove(key);
  }
}

const pxPrefix = 'skill-px-';
export const pixelKey = (film: Film, kind: 'burst' | 'sigil') => `${pxPrefix}${film}-${kind}`;

/** 大技に重ねるドット絵。加算合成・最近傍で、Blender 映像の光の上に粒を乗せる。 */
export function pixelSprite(scene: Phaser.Scene, film: Film, kind: 'burst' | 'sigil') {
  const sheet = (kind === 'burst' ? SKILL_BURSTS : SKILL_SIGILS)[film];
  const key = pixelKey(film, kind);
  if (!sheet || !scene.textures.exists(key)) return;
  const sprite = scene.add.sprite(0, 0, key, 0).setName(key).setBlendMode(blend.glow)
    .setOrigin(sheet.ox, sheet.oy).setScale(sheet.scale).setVisible(false);
  sprite.texture.setFilter(1); // Phaser.Textures.FilterMode.NEAREST
  return { sprite, sheet };
}

export function filmSprite(scene: Phaser.Scene, film: Film | BossFilm) {
  const key = prefix + film;
  if (!scene.textures.exists(key)) return;
  const sprite = scene.add.image(0, 0, key, 0).setName(key).setBlendMode(blend.glow);
  sprite.texture.setFilter(0); // Phaser.Textures.FilterMode.LINEAR
  return sprite;
}

export const filmFrame = (t: number) => Math.max(0, Math.min(23, Math.floor(t * 24)));
