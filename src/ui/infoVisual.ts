/**
 * 文字の代わりにアイコン・帯で見せるための、絵に依存しない計算（DECISIONS 681）。
 * Phaser を読まないので Node のテストで確かめられる。
 */
import type { NodeKind } from '../meta/expedition';

/** レアリティの色（SelectScene の RARITY_COLOR と同じ値） */
export const RATE_COLOR = { R: 0x6ab0ff, SR: 0xd77bff, SSR: 0xffd84d } as const;

export interface RateSegment {
  rarity: 'R' | 'SR' | 'SSR';
  /** 確率（0〜1） */
  p: number;
  /** 帯の中の左端（0 から） */
  x: number;
  /** 帯の中の幅（ドット） */
  w: number;
}

/**
 * 装備の落ちる割合（R は残り）を、幅 width の1本の帯に分ける。0 でない割合は少なくとも minW の幅にする
 * （0.5% でも色が見えるように）。幅の合計はいつも width。
 */
export function rateSegments(rates: { SR: number; SSR: number }, width: number, minW = 8): RateSegment[] {
  const ssr = Math.max(0, Math.min(1, rates.SSR));
  const sr = Math.max(0, Math.min(1 - ssr, rates.SR));
  const list: { rarity: RateSegment['rarity']; p: number }[] = [
    { rarity: 'R', p: 1 - sr - ssr },
    { rarity: 'SR', p: sr },
    { rarity: 'SSR', p: ssr },
  ].filter((s) => s.p > 0) as { rarity: RateSegment['rarity']; p: number }[];
  const raw = list.map((s) => Math.max(minW, s.p * width));
  // 細い所を広げた分だけ、一番太い所から引く
  const over = raw.reduce((a, b) => a + b, 0) - width;
  const big = raw.indexOf(Math.max(...raw));
  raw[big] = Math.max(minW, raw[big] - over);
  const ws = raw.map((w) => Math.round(w));
  ws[big] += width - ws.reduce((a, b) => a + b, 0);
  let x = 0;
  return list.map((s, i) => {
    const seg = { ...s, x, w: ws[i] };
    x += ws[i];
    return seg;
  });
}

/** 割合を短く（0.5% / 4.5% / 95%） */
export const shortPct = (p: number) => `${Math.round(p * 1000) / 10}%`;


/**
 * 遠征のマスの種類のアイコン（マスの絵が読めないときの代わり。漢字1文字だった所）。
 * [UI_ICON_IDS の ID か、menu: を付けた MENU_ART_IDS の ID]
 */
export const NODE_UI_ICON: Record<NodeKind, string> = {
  battle: 'swords',
  elite: 'axe',
  rest: 'potion_red',
  treasure: 'treasure',
  shop: 'menu:shop',
  event: 'compass',
  boss: 'castle',
};

/** 横一列に並べた幅の列（gap あき）の合計の幅 */
export const rowWidth = (widths: number[], gap: number) => (widths.length ? widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1) : 0);

/** 合計の幅が max を超えるなら縮める倍率（超えなければ 1） */
export const fitScale = (width: number, max: number) => (width > max && width > 0 ? max / width : 1);
