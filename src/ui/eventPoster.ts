/**
 * イベントのポスター（DECISIONS 470）：public/events/<name>.webp（1280×720）を、枠と名前の帯つきの札にして置く。タップで onPress。
 * ポスターは大きいので必要になったときに読む（起動を重くしない）。読み込み前は色の板を出しておく。
 */
import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { COLORS, GOLD, textJP } from './widgets';

export const posterKey = (name: string) => `poster_${name}`;

/** 読み込めたら cb（読み込み済みならすぐ）。失敗したら何もしない */
export function loadPoster(scene: Phaser.Scene, name: string, cb: (key: string) => void) {
  const key = posterKey(name);
  if (scene.textures.exists(key)) return cb(key);
  const done = (k: string) => {
    if (k !== key) return;
    scene.load.off(`filecomplete-image-${key}`, done);
    if (!scene.textures.exists(key)) return;
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    if (scene.sys.isActive()) cb(key);
  };
  scene.load.on(`filecomplete-image-${key}`, done);
  scene.load.image(key, `events/${name}.webp`);
  if (!scene.load.isLoading()) scene.load.start();
}

export interface PosterOpts {
  /** ポスターの絵（public/events/<poster>.webp）。ストーリーの絵を使うときは artKey と artPath */
  poster?: string;
  artKey?: string;
  artPath?: string;
  title: string;
  sub?: string;
  /** 左上の札（「今日」「今週」など） */
  tag?: string;
  color?: number;
  /** 右上の札（「あと2回」など） */
  badge?: string;
  dim?: boolean;
  onPress: () => void;
}

/** 中心 (x, y)・大きさ w×h のポスター。戻り値はコンテナ（名前は呼ぶ側で） */
export function eventPoster(scene: Phaser.Scene, x: number, y: number, w: number, h: number, o: PosterOpts): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const color = o.color ?? COLORS.yellow;
  const bg = scene.add.graphics();
  bg.fillStyle(0x000000, 0.45).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 12);
  bg.fillStyle(0x1c1426, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 12);
  c.add(bg);
  // 絵：枠の中いっぱいに（はみ出す所は切る）
  const art = scene.add.container(0, 0);
  c.add(art);
  const placeArt = (key: string) => {
    if (!c.active) return;
    const img = scene.add.image(0, 0, key).setAlpha(0);
    // 枠いっぱいに（はみ出す分は左右・上下を同じだけ切る）
    const s = Math.max(w / img.width, h / img.height);
    img.setScale(s);
    img.setCrop((img.width - w / s) / 2, (img.height - h / s) / 2, w / s, h / s);
    if (o.dim) img.setTint(0x8a8098);
    art.add(img);
    scene.tweens.add({ targets: img, alpha: 1, duration: 240 });
  };
  if (o.poster) loadPoster(scene, o.poster, placeArt);
  else if (o.artKey && o.artPath) {
    if (scene.textures.exists(o.artKey)) placeArt(o.artKey);
    else {
      scene.load.once(`filecomplete-image-${o.artKey}`, () => scene.sys.isActive() && placeArt(o.artKey!));
      scene.load.image(o.artKey, o.artPath);
      if (!scene.load.isLoading()) scene.load.start();
    }
  }
  // 下の帯：名前とひとこと
  const band = scene.add.graphics();
  const bh = o.sub ? 64 : 44;
  band.fillGradientStyle(0x120a1c, 0x120a1c, 0x120a1c, 0x120a1c, 0.0, 0.0, 0.88, 0.88);
  band.fillRect(-w / 2, h / 2 - bh - 26, w, 26);
  band.fillStyle(0x120a1c, 0.88).fillRect(-w / 2, h / 2 - bh, w, bh - 6);
  band.fillRoundedRect(-w / 2, h / 2 - 12, w, 12, { tl: 0, tr: 0, bl: 12, br: 12 });
  c.add(band);
  const title = textJP(scene, -w / 2 + 18, h / 2 - bh + (o.sub ? 6 : 8), o.title, o.sub ? 26 : 24, COLORS.yellow).setStroke('#1a0e06', 5);
  if (title.width > w - 36) title.setScale((w - 36) / title.width);
  c.add(title);
  if (o.sub) {
    const s = textJP(scene, -w / 2 + 20, h / 2 - 24, o.sub, 15, COLORS.text).setOrigin(0, 0.5);
    if (s.width > w - 40) s.setScale((w - 40) / s.width);
    c.add(s);
  }
  // 枠（金・札の色）
  const frame = scene.add.graphics();
  frame.lineStyle(4, GOLD, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
  frame.lineStyle(2, color, 0.8).strokeRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 9);
  c.add(frame);
  if (o.tag) {
    const t = textJP(scene, 0, 0, o.tag, 16, 0x2a1606).setOrigin(0.5);
    const tw = t.width + 24;
    const tg = scene.add.graphics();
    tg.fillStyle(color, 1).fillRoundedRect(-w / 2 + 12, -h / 2 + 12, tw, 30, 8);
    t.setPosition(-w / 2 + 12 + tw / 2, -h / 2 + 27);
    c.add([tg, t]);
  }
  if (o.badge) {
    const t = textJP(scene, 0, 0, o.badge, 17, 0x2a1606).setOrigin(0.5);
    const tw = t.width + 26;
    const bg2 = scene.add.graphics();
    bg2.fillStyle(0xffd84d, 1).lineStyle(2, 0x2a1606, 1);
    bg2.fillRoundedRect(w / 2 - 12 - tw, -h / 2 + 12, tw, 32, 10).strokeRoundedRect(w / 2 - 12 - tw, -h / 2 + 12, tw, 32, 10);
    t.setPosition(w / 2 - 12 - tw / 2, -h / 2 + 28);
    c.add([bg2, t]);
  }
  // タップ（少し沈む）。指を動かしたら押さない
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  let downAt: { x: number; y: number } | null = null;
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    downAt = { x: p.x, y: p.y };
    scene.tweens.add({ targets: c, scale: 0.97, duration: 70 });
  });
  const up = (fire: boolean) => (p?: Phaser.Input.Pointer) => {
    const was = downAt;
    downAt = null;
    scene.tweens.add({ targets: c, scale: 1, duration: 90 });
    if (!fire || !was || !p) return;
    if (Math.hypot(p.x - was.x, p.y - was.y) > 14) return;
    audio.resume();
    audio.select();
    o.onPress();
  };
  c.on('pointerup', up(true));
  c.on('pointerout', up(false));
  return c;
}
