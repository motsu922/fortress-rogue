/**
 * 後から読む魔物のシート（DECISIONS 493）を Phaser のローダーで読み込む・捨てる。
 */
import Phaser from 'phaser';
import { loadedDeferredSheets, pendingSheet, registerSheet, unregisterSheet, type SheetLoad } from './spriteSheets';

/** 読み込み中のシート → 読み終わったら呼ぶもの */
const waiting = new Map<string, (() => void)[]>();

function register(scene: Phaser.Scene, l: SheetLoad) {
  const tex = scene.textures.get(l.key);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  registerSheet(l.lookup, l.key, l.def, (tex.getSourceImage() as { width: number }).width);
}

/**
 * まだ読んでいないシートを読み込む。読み終わる（失敗も含む）たびに onLoaded を呼ぶ。
 * inPreload のときはシーンの preload の中なので、読み込みの開始はシーンに任せる（create は読み終わってから）。
 * 読むものが無ければ false。
 */
export function requestSheets(scene: Phaser.Scene, lookups: Iterable<string>, onLoaded?: () => void, inPreload = false): boolean {
  let queued = false;
  for (const lookup of new Set(lookups)) {
    const l = pendingSheet(lookup);
    if (!l) continue;
    if (scene.textures.exists(l.key)) {
      register(scene, l);
      continue;
    }
    queued = true;
    const cbs = waiting.get(lookup);
    if (cbs) {
      if (onLoaded) cbs.push(onLoaded);
      continue;
    }
    waiting.set(lookup, onLoaded ? [onLoaded] : []);
    const finish = () => {
      scene.load.off(`filecomplete-spritesheet-${l.key}`, ok);
      scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, abort);
      const list = waiting.get(lookup) ?? [];
      waiting.delete(lookup);
      for (const cb of list) cb();
    };
    const ok = () => {
      if (scene.textures.exists(l.key)) register(scene, l);
      finish();
    };
    const fail = (file: { key: string }) => {
      if (file.key === l.key) finish();
    };
    // 読み終わる前に画面を離れたら、ローダーごと止まるので待ちを消す（次に頼まれたらまた読む）
    const abort = () => {
      scene.load.off(`filecomplete-spritesheet-${l.key}`, ok);
      scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
      waiting.delete(lookup);
    };
    scene.load.once(`filecomplete-spritesheet-${l.key}`, ok);
    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, abort);
    scene.load.spritesheet(l.key, `sprites/${l.file}`, { frameWidth: l.frameWidth, frameHeight: l.frameHeight });
  }
  if (queued && !inPreload && !scene.load.isLoading()) scene.load.start();
  return queued;
}

/** 後から読むシートのうち keep に無いものを捨てる（戦闘の前。ほかの画面はもう閉じている） */
export function releaseSheets(textures: Phaser.Textures.TextureManager, keep: Set<string>) {
  for (const l of loadedDeferredSheets()) {
    if (keep.has(l.lookup) || waiting.has(l.lookup)) continue;
    unregisterSheet(l.lookup);
    if (textures.exists(l.key)) textures.remove(l.key);
  }
}
