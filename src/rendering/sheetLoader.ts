/**
 * 後から読む魔物のシート（DECISIONS 493）・使い魔のシート（DECISIONS 682）を Phaser のローダーで読み込む・捨てる。
 */
import Phaser from 'phaser';
import {
  familiarAnimKey, loadedDeferredSheets, loadedFamiliarKinds, pendingFamiliar, pendingSheet, registerFamiliar, registerSheet, unregisterFamiliar, unregisterSheet,
  type FamiliarAnim, type FamiliarDef, type SheetLoad,
} from './spriteSheets';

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

/** 使い魔のシートのテクスチャキー */
export const familiarTextureKey = (kind: string) => `fam_sheet_${kind}`;

/** 読み込んだ使い魔のシートを登録し、行ごとの動きをアニメーションとして作る（DECISIONS 265） */
export function registerFamiliarSheet(scene: Phaser.Scene, kind: string, def: FamiliarDef) {
  const key = familiarTextureKey(kind);
  if (!scene.textures.exists(key)) return;
  const tex = scene.textures.get(key);
  const width = (tex.getSourceImage() as { width: number }).width;
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  registerFamiliar(kind, key, def, width);
  const cols = Math.max(1, Math.floor(width / def.frameWidth));
  for (const [a, an] of Object.entries(def.animations) as [FamiliarAnim, { row: number; frames: number; fps: number }][]) {
    const k = familiarAnimKey(kind, a);
    if (scene.anims.exists(k)) continue;
    scene.anims.create({ key: k, frames: scene.anims.generateFrameNumbers(key, { start: an.row * cols, end: an.row * cols + an.frames - 1 }), frameRate: an.fps, repeat: a === 'idle' ? -1 : 0 });
  }
}

const famWaiting = new Set<string>();

/**
 * 使い魔のシートを読む（起動時には読まない。DECISIONS 682）。戦闘が始まったら、その戦闘で呼べる使い魔の種類だけ頼む。
 * 読み終わる前に呼ばれた使い魔は、今までどおりコード描画の絵で出る。
 */
export function requestFamiliars(scene: Phaser.Scene, kinds: Iterable<string>, inPreload = false) {
  let queued = false;
  for (const kind of new Set(kinds)) {
    const def = pendingFamiliar(kind);
    if (!def || famWaiting.has(kind)) continue;
    const key = familiarTextureKey(kind);
    if (scene.textures.exists(key)) {
      registerFamiliarSheet(scene, kind, def);
      continue;
    }
    famWaiting.add(kind);
    queued = true;
    const off = () => {
      scene.load.off(`filecomplete-spritesheet-${key}`, ok);
      scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, off);
      famWaiting.delete(kind);
    };
    const ok = () => {
      off();
      registerFamiliarSheet(scene, kind, def);
    };
    const fail = (file: { key: string }) => {
      if (file.key === key) off();
    };
    scene.load.once(`filecomplete-spritesheet-${key}`, ok);
    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
    // 読み終わる前に画面を離れたら待ちを消す（次の戦闘で頼まれたらまた読む）
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
    scene.load.spritesheet(key, `sprites/${def.file}`, { frameWidth: def.frameWidth, frameHeight: def.frameHeight });
  }
  // preload の中なら Phaser が preload の後に読み始め、読み終わってから create に進む
  if (queued && !inPreload && !scene.load.isLoading()) scene.load.start();
}

/** 使い魔のシートのうち keep に無いものを捨てる（アニメーションも。作り直すときに古いコマを指さないように） */
export function releaseFamiliars(scene: Phaser.Scene, keep: Set<string>) {
  for (const kind of loadedFamiliarKinds()) {
    if (keep.has(kind) || famWaiting.has(kind)) continue;
    unregisterFamiliar(kind);
    for (const a of ['appear', 'idle', 'aim', 'shoot', 'hit', 'break'] as FamiliarAnim[]) if (scene.anims.exists(familiarAnimKey(kind, a))) scene.anims.remove(familiarAnimKey(kind, a));
    const key = familiarTextureKey(kind);
    if (scene.textures.exists(key)) scene.textures.remove(key);
  }
}
