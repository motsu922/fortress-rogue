/**
 * 遠征の絵（DECISIONS 469）：マスの種類と秘宝のアイコン（public/sprites/expedition/、有輝さん作）と、
 * マスの説明・商人・出来事・結果に出す一枚絵（ストーリーの絵の転用＋遠征用の3枚）。
 * アイコンは遠征の画面の preload で読む。一枚絵は大きいので出すときに読む（storyArt と同じ）。
 * 絵が読めない時は、これまでのコードで描いた丸・菱形のまま。
 */
import Phaser from 'phaser';
import type { StoryArt } from '../data/story';
import type { RelicId } from '../data/relics';
import type { NodeKind } from '../meta/expedition';
import type { EventId } from '../meta/expedition';
import { loadStoryArt } from './storyArt';
import type { ExtraArt } from './storyArt';
import { FRAME_WINDOW, windowRect } from './frameWindow';

const NODE_KINDS: NodeKind[] = ['battle', 'elite', 'rest', 'treasure', 'shop', 'event', 'boss'];
const RELIC_IDS: RelicId[] = ['hunter_mark', 'vampire_fang', 'gale_boots', 'seeker_feather', 'oath_last', 'berserk_band', 'rock_hammer', 'sky_greaves', 'guide_ring', 'alchemy_tome', 'glass_sword', 'star_hourglass'];

export const nodeIconKey = (k: NodeKind) => `exp_node_${k}`;
export const relicIconKey = (id: RelicId) => `exp_relic_${id}`;

/** 遠征の画面の preload で呼ぶ（読み込み済みの物は読まない） */
export function loadExpeditionIcons(scene: Phaser.Scene) {
  const files: [string, string][] = [
    ...NODE_KINDS.map((k): [string, string] => [nodeIconKey(k), `sprites/expedition/node_${k}.png`]),
    ...RELIC_IDS.map((id): [string, string] => [relicIconKey(id), `sprites/expedition/relic_${id}.png`]),
  ];
  for (const [key, url] of files) if (!scene.textures.exists(key)) scene.load.image(key, url);
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, (k: string) => {
    if (k.startsWith('exp_') && scene.textures.exists(k)) scene.textures.get(k).setFilter(Phaser.Textures.FilterMode.LINEAR);
  });
}

export const hasNodeIcon = (scene: Phaser.Scene, k: NodeKind) => scene.textures.exists(nodeIconKey(k));

/** マスの種類のアイコン（中心 x, y・一辺 size）。絵が無ければ null */
export function nodeIcon(scene: Phaser.Scene, x: number, y: number, k: NodeKind, size: number): Phaser.GameObjects.Image | null {
  if (!hasNodeIcon(scene, k)) return null;
  return scene.add.image(x, y, nodeIconKey(k)).setDisplaySize(size, size);
}

/** 秘宝のアイコン（中心 x, y・一辺 size）。絵が無ければ紫の菱形 */
export function relicIcon(scene: Phaser.Scene, x: number, y: number, id: RelicId, size: number): Phaser.GameObjects.GameObject {
  if (scene.textures.exists(relicIconKey(id))) return scene.add.image(x, y, relicIconKey(id)).setDisplaySize(size, size);
  const g = scene.add.graphics();
  const s = size * 0.3;
  g.fillStyle(0xb070ff, 1).fillTriangle(x, y - s, x + s * 0.8, y, x - s * 0.8, y).fillTriangle(x, y + s, x + s * 0.8, y, x - s * 0.8, y);
  g.fillStyle(0xffffff, 0.7).fillTriangle(x - s * 0.2, y - s * 0.55, x + s * 0.1, y - s * 0.25, x - s * 0.5, y - s * 0.25);
  return g;
}

type Art = StoryArt | ExtraArt;

/** マスの説明に出す一枚絵（同じ種類でも深度やマスで絵を替える） */
export function nodeArt(k: NodeKind, nodeId: number, depth: number): Art {
  switch (k) {
    case 'battle':
      return nodeId % 2 ? 'ch12' : 'ch2';
    case 'elite':
      return 'ev_gate';
    case 'rest':
      return 'ev_ending2';
    case 'treasure':
      return 'ev_treasure';
    case 'shop':
      return 'ev_merchant';
    case 'event':
      return nodeId % 2 ? 'ev_starspring' : 'ev_flowers';
    case 'boss':
      return depth % 2 ? 'ev_hydra' : 'ev_shadowdragon';
  }
}

/** 出来事の画面の背景 */
export function eventArt(id: EventId): Art {
  return id === 'spring' || id === 'shrine' ? 'ev_starspring' : id === 'peddler' ? 'ev_merchant' : id === 'trapped_chest' ? 'ev_treasure' : 'ev_flowers';
}

/**
 * 四角 (x, y, w, h) を一枚絵で覆う（はみ出す分は切る）。読み込み後にふわっと出す。
 * parent の index の位置に入れる（枠や文字の下に敷くため）
 */
export function artInRect(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, index: number, id: Art, x: number, y: number, w: number, h: number, alpha = 1) {
  const box = scene.add.container(0, 0);
  parent.addAt(box, Math.min(index, parent.length));
  loadStoryArt(scene, id, (key) => {
    if (!box.active) return;
    const img = scene.add.image(x + w / 2, y + h / 2, key);
    const s = Math.max(w / img.width, h / img.height);
    const cw = w / s;
    const ch = h / s;
    img.setCrop((img.width - cw) / 2, (img.height - ch) / 2, cw, ch).setScale(s).setAlpha(0);
    box.add(img);
    scene.tweens.add({ targets: img, alpha, duration: 260 });
  });
  return box;
}

/** 開いた画面（openModal）の地に一枚絵を薄く敷く。題名の札より下 */
export function modalBackdrop(scene: Phaser.Scene, m: { c: Phaser.GameObjects.Container; x: number; y: number; w: number; h: number }, id: Art, alpha = 0.4) {
  return artInRect(scene, m.c, 1, id, m.x + 8, m.y + 8, m.w - 16, m.h - 16, alpha);
}

/** 飾り絵の枠（ストーリーの戦場の札と同じ）に一枚絵を入れる。枠が無ければ金の線で囲む */
export function framedArt(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, id: Art, x: number, y: number, w: number, h: number, boss: boolean) {
  const frameKey = boss ? 'ui_stage_frame_boss' : 'ui_stage_frame';
  const framed = scene.textures.exists(frameKey);
  const I = framed ? windowRect(x - 7, y - 7, w + 14, h + 14, FRAME_WINDOW[frameKey]) : { x: x + 4, y: y + 4, w: w - 8, h: h - 8 };
  const under = scene.add.graphics();
  under.fillStyle(0x0c0614, 1).fillRect(I.x, I.y, I.w, I.h);
  parent.add(under);
  artInRect(scene, parent, parent.length, id, I.x, I.y, I.w, I.h, 1);
  if (framed) parent.add(scene.add.image(x + w / 2, y + h / 2, frameKey).setDisplaySize(w + 14, h + 14));
  else {
    const g = scene.add.graphics();
    g.lineStyle(4, 0xd8b45a, 1).strokeRect(x, y, w, h);
    parent.add(g);
  }
}
