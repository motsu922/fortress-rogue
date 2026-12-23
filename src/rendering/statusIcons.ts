import type Phaser from 'phaser';

/** Phaser.Textures.FilterMode.LINEAR（型だけ読み込むので値を直接書く） */
const LINEAR = 0;

/**
 * 頭上の状態の印（毒・眠り・移動封じなど）を、わざ・連鎖のアイコンの絵（skill_icons.webp の icon_<id>）で出す。
 * 以前は 6 ドットほどのコード描画の記号で、移動封じと再生が同じ「十」に見えるなど見分けにくかった（DECISIONS 482）。
 * 192 ドットの絵をそのまま 11 ドットに縮めるとギザギザになるので、なめらかに縮めた小さな写しを作って使う。
 */
export type StatusMark = 'poison' | 'burn' | 'guard' | 'ward' | 'decoy' | 'sleep' | 'root' | 'slow' | 'vuln' | 'soul' | 'regen' | 'buff';

/** 印 → 借りるアイコン（skill_icons.json の id） */
export const STATUS_ICON: Record<StatusMark, string> = {
  poison: 'link_poison',
  burn: 'link_fire',
  guard: 'guard',
  ward: 'seraph_leap',
  decoy: 'decoy',
  sleep: 'sleep_pollen',
  root: 'link_snare',
  slow: 'time_sand',
  vuln: 'link_vuln',
  soul: 'soul_chain',
  regen: 'link_heal',
  buff: 'rally',
};

/** 小さな写しの一辺（表示は 11 ドット前後。戦場の拡大で 2〜3 倍になるので少し大きめに作る） */
const COPY = 48;

/** 印の小さな写しのテクスチャキー。元の絵が無ければ null（そのときはコード描画の記号のまま） */
export function statusIconKey(scene: Phaser.Scene, m: StatusMark): string | null {
  const key = `sicon_${m}`;
  if (scene.textures.exists(key)) return key;
  const src = `icon_${STATUS_ICON[m]}`;
  if (!scene.textures.exists(src)) return null;
  const c = scene.textures.createCanvas(key, COPY, COPY);
  if (!c) return null;
  const ctx = c.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // アイコンはまとめた1枚の絵の一部（別名のテクスチャ。DECISIONS 682）なので、コマの切り抜きの位置から写す
  const f = scene.textures.getFrame(src);
  ctx.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, COPY, COPY);
  c.refresh();
  c.setFilter(LINEAR);
  return key;
}

/** その状態で出す印の並び（左から） */
export function statusMarks(s: {
  poison?: { burn?: boolean } | null;
  guarding?: number;
  ward?: number;
  decoy?: boolean;
  asleep?: unknown;
  rooted?: boolean;
  rootedTurn?: boolean;
  slow?: unknown;
  vuln?: number;
  soulMark?: unknown;
  regenBuff?: unknown;
  buff?: unknown;
  smokeBoost?: number;
}): StatusMark[] {
  const out: StatusMark[] = [];
  if (s.poison) out.push(s.poison.burn ? 'burn' : 'poison');
  if ((s.guarding ?? 0) > 0) out.push('guard');
  if (s.ward) out.push('ward');
  if (s.decoy) out.push('decoy');
  if (s.asleep) out.push('sleep');
  if (s.rooted || s.rootedTurn) out.push('root');
  if (s.slow) out.push('slow');
  if (s.vuln) out.push('vuln');
  if (s.soulMark) out.push('soul');
  if (s.regenBuff) out.push('regen');
  if (s.buff || s.smokeBoost) out.push('buff');
  return out;
}
