/**
 * わざ・連鎖のアイコンをまとめた1枚の絵（public/sprites/icons/skill_icons.webp、192 ドットの升目。DECISIONS 682）。
 *
 * 以前は読み込んだあと 134 個のキャンバスに1つずつ写していた（キャンバスの画素＋GPU の画像で約 40MB）。
 * いまは1枚のテクスチャのまま、
 *   - その1枚に、アイコンごとの名前付きのコマ（`icon_<id>`）を足し、
 *   - `icon_<id>` という名前でも同じ1枚の同じ GPU の画像を指す軽い別名のテクスチャ（コマ1つ）を置く。
 * 別名があるので、今までどおり `textures.exists('icon_x')`・`add.image(x, y, 'icon_x')`・`setTexture('icon_x')` が使える
 * （新しく書く所は iconFrame で (テクスチャ, コマ) を取ってもよい）。
 * 別名は画素を持たない（コマの切り抜きの位置だけ）ので、画像のメモリは1枚分（1920×2688×4 ≒ 20.6MB）だけ。
 */
import Phaser from 'phaser';

export const SKILL_ICONS_KEY = 'skill_icons';

export interface IconSheetMap {
  size: number;
  cols: number;
  ids: string[];
}

/** 別名のテクスチャ（中身の画像は SKILL_ICONS_KEY のものを借りているだけ） */
const aliases = new Set<string>();

/**
 * まとめたアイコンの絵に名前付きのコマと別名を置く。すでに同じ名前のテクスチャがあるもの
 * （個別のファイルで読んだアイコンなど）はそちらを優先して、別名を置かない。置いた別名の数を返す。
 */
export function registerIconAtlas(textures: Phaser.Textures.TextureManager, map: IconSheetMap | undefined): number {
  if (!map || !textures.exists(SKILL_ICONS_KEY)) return 0;
  const base = textures.get(SKILL_ICONS_KEY);
  const source = base.source[0];
  if (!source) return 0;
  const { size, cols, ids } = map;
  const list = textures.list as Record<string, Phaser.Textures.Texture>;
  let n = 0;
  ids.forEach((id, i) => {
    const key = `icon_${id}`;
    const x = (i % cols) * size;
    const y = Math.floor(i / cols) * size;
    if (x + size > source.width || y + size > source.height) return;
    if (!base.has(key)) base.add(key, 0, x, y, size, size);
    if (textures.exists(key)) return;
    // 画素を持たない別名：同じ TextureSource（同じ GPU の画像）を指し、__BASE のコマだけそのアイコンの位置にする
    const alias = new Phaser.Textures.Texture(textures, key, []);
    alias.source.push(source);
    alias.add('__BASE', 0, x, y, size, size);
    // 捨てるときに借りている画像まで消さない（Texture.destroy は source を全部 destroy する）
    alias.destroy = function (this: Phaser.Textures.Texture) {
      this.source = [];
      aliases.delete(key);
      Phaser.Textures.Texture.prototype.destroy.call(this);
    };
    list[key] = alias;
    aliases.add(key);
    n++;
  });
  return n;
}

/** アイコンのキー（icon_<id>）が、まとめた絵の別名か */
export function isIconAlias(key: string) {
  return aliases.has(key);
}

/**
 * アイコン（icon_<id>）を描くときの (テクスチャ, コマ)。個別のファイルで読んだアイコンはそのテクスチャ、
 * まとめた絵のアイコンは (skill_icons, icon_<id>)。無ければ null。
 */
export function iconFrame(textures: Phaser.Textures.TextureManager, key: string): { key: string; frame?: string } | null {
  if (textures.exists(key) && !aliases.has(key)) return { key };
  if (textures.exists(SKILL_ICONS_KEY) && textures.get(SKILL_ICONS_KEY).has(key)) return { key: SKILL_ICONS_KEY, frame: key };
  return null;
}
