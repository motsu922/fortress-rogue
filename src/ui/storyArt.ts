/**
 * ストーリーの一枚絵（章の扉絵・出来事の絵：public/story/<id>.webp、1280×720）と紋章のかけらのアイコン。
 * 一枚絵は大きいので必要になったときに読む（起動を重くしない）。DECISIONS 178。
 */
import Phaser from 'phaser';
import type { StoryArt } from '../data/story';
import { coverScreen, LOGICAL_H } from './services';

/** 章の札はストーリーだけで、地図と枠は遠征でも使う。 */
export function loadStageFrames(scene: Phaser.Scene, story: boolean) {
  const ids = ['stage_frame', 'stage_frame_boss', 'parchment_map'];
  if (story) ids.push('stage_medallion', 'stamp_clear', 'padlock', 'next_marker', 'difficulty_0', 'difficulty_1', 'difficulty_2', 'reward_tile', 'chapter_tab', 'scene_window');
  for (const id of ids) if (!scene.textures.exists('ui_' + id)) scene.load.image('ui_' + id, `ui/${id}.webp`);
}

/** ストーリーには出ず、遠征だけで使う一枚絵（DECISIONS 469） */
export type ExtraArt = 'ev_merchant' | 'ev_treasure' | 'ev_relic_altar';

export const storyArtKey = (id: StoryArt | ExtraArt) => `story_${id}`;

/** 読み込めたら cb（読み込み済みならすぐ）。失敗したら何もしない */
export function loadStoryArt(scene: Phaser.Scene, id: StoryArt | ExtraArt, cb: (key: string) => void) {
  const key = storyArtKey(id);
  if (scene.textures.exists(key)) return cb(key);
  const done = (k: string) => {
    if (k !== key) return;
    scene.load.off(`filecomplete-image-${key}`, done);
    if (!scene.textures.exists(key)) return;
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (scene.sys.isActive()) cb(key);
  };
  scene.load.on(`filecomplete-image-${key}`, done);
  scene.load.image(key, `story/${id}.webp`);
  if (!scene.load.isLoading()) scene.load.start();
}

/** 一枚絵を画面いっぱいに（1280×720）。読み込み後にふわっと出る。戻り値の画像は読み込み前は空のコンテナに入る */
export function storyBackdrop(scene: Phaser.Scene, id: StoryArt, opts: { alpha?: number; depth?: number; parent?: Phaser.GameObjects.Container; dialogue?: boolean } = {}): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  if (opts.depth !== undefined) box.setDepth(opts.depth);
  opts.parent?.add(box);
  loadStoryArt(scene, id, (key) => {
    if (!box.active) return;
    const img = scene.add.image(640, 360, key).setAlpha(0);
    if(opts.dialogue && scene.scale.height>=scene.scale.width) img.setScale(Math.max(1280/img.width,720/img.height));
    else coverScreen(scene, img);
    // 横長の端末で会話中に見切れる分を、絵の構図に合わせて上下に配分する（DECISIONS 760・761）。
    if (opts.dialogue) {
      const overflow = Math.max(0, img.displayHeight - Math.max(scene.scale.height, LOGICAL_H));
      // 空の紋章や高い位置の顔を守る絵は上をそろえ、下寄りの顔や手元を見せる絵は中央を保つ。
      if (['ev_shatter', 'ch1', 'ch2', 'ch3', 'ev_ending', 'ev_starspring', 'ch6', 'ch8'].includes(id)) {
        img.y += overflow / 2;
      } else if (!['ch7', 'ch12', 'ev_ending4'].includes(id)) {
        img.y += overflow / 4;
      }
    }
    box.add(img);
    scene.tweens.add({ targets: img, alpha: opts.alpha ?? 1, duration: 260 });
  });
  return box;
}

export const SHARD_KEY = 'story_shard';
export function loadShardImage(scene: Phaser.Scene) {
  scene.load.image(SHARD_KEY, 'sprites/ui/shard.png');
}

/** 紋章のかけら（中心 x, y・大きさ size）。絵が無いときは金の菱形 */
export function shardIcon(scene: Phaser.Scene, x: number, y: number, size: number, dim = false): Phaser.GameObjects.GameObject {
  if (scene.textures.exists(SHARD_KEY)) {
    const img = scene.add.image(x, y, SHARD_KEY).setDisplaySize(size, size);
    if (dim) img.setTint(0x9088a8).setAlpha(0.45);
    return img;
  }
  const g = scene.add.graphics();
  g.fillStyle(dim ? 0x403850 : 0xf0c050, 1).fillTriangle(x, y - size / 2, x + size / 3, y, x - size / 3, y).fillTriangle(x, y + size / 2, x + size / 3, y, x - size / 3, y);
  return g;
}
