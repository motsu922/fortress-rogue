/**
 * ポップなダメージ数字の絵（DECISIONS 489）。Phaser に頼らず Canvas に描くだけ（クレジットを使わない・画像ファイルも足さない）。
 * 1文字ずつ：影 → 黒っぽい太い縁 → 白い縁 → 上から下へのグラデーション → 上半分のつや。少し斜めに傾けて元気よく。
 * 文字は丸くて太い「Mochiy Pop One」（OFL、@fontsource。数字だけ使うので latin だけ読む）。
 */

export type PopPalette = 'white' | 'yellow' | 'orange' | 'red' | 'crit' | 'heal' | 'chain' | 'poison' | 'fire' | 'ice' | 'miasma' | 'counter';

/** 色：上・下のグラデーションと、外側の縁 */
export const POP_PALETTES: Record<PopPalette, { top: string; mid?: string; bottom: string; edge: string; rim: string }> = {
  white: { top: '#ffffff', bottom: '#c4d2ec', edge: '#1e2638', rim: '#ffffff' },
  yellow: { top: '#fffbd0', mid: '#ffe040', bottom: '#ffaa00', edge: '#4a2000', rim: '#ffffff' },
  orange: { top: '#ffe2b0', mid: '#ffa030', bottom: '#ff5a08', edge: '#481000', rim: '#ffffff' },
  red: { top: '#ffc4b4', mid: '#ff4a3a', bottom: '#c8000e', edge: '#360004', rim: '#ffffff' },
  crit: { top: '#fff4f0', mid: '#ff3a24', bottom: '#a00008', edge: '#1a0000', rim: '#ffe860' },
  heal: { top: '#eaffe0', mid: '#6cf060', bottom: '#14a830', edge: '#062a0c', rim: '#ffffff' },
  // 雷撃：白から電気の黄色、縁は濃い青
  chain: { top: '#ffffff', mid: '#fff27a', bottom: '#ffc400', edge: '#0a1a5a', rim: '#9ae0ff' },
  // 毒：黄緑から緑、縁は濃い紫
  poison: { top: '#f4ffc0', mid: '#9cf03a', bottom: '#2e9a10', edge: '#2a0840', rim: '#d8a8ff' },
  // 炎（炎上・火の海・命を燃やす）：黄色から赤、縁は焦げ茶
  fire: { top: '#fff6b0', mid: '#ff9a1a', bottom: '#e01e00', edge: '#2a0800', rim: '#ffe080' },
  // 氷（吹雪・凍結）：白から水色・青、縁は濃い紺
  ice: { top: '#ffffff', mid: '#a8ecff', bottom: '#2a8ae8', edge: '#061a3a', rim: '#e8faff' },
  // 瘴気：薄紫から紫、縁はほぼ黒
  miasma: { top: '#f0dcff', mid: '#b070f0', bottom: '#5a1aa0', edge: '#12041e', rim: '#c8a0ff' },
  // 反撃：鋼の白から赤、縁は黒
  counter: { top: '#ffffff', mid: '#ffb0a0', bottom: '#e83a2a', edge: '#140404', rim: '#c8d0e0' },
};

/** 並べる文字 */
export const POP_CHARS = '0123456789+-';
export const POP_FONT = '"Mochiy Pop One", "Hiragino Maru Gothic ProN", "Arial Rounded MT Bold", "Arial Black", sans-serif';
/** 1文字の枠（描く大きさ）。表示ではこれを縮めて使う */
export const POP_CELL_W = 132;
export const POP_CELL_H = 168;
/** 文字の大きさ（px） */
export const POP_FONT_PX = 116;

type Ctx = CanvasRenderingContext2D;
type MakeCanvas = (w: number, h: number) => { getContext(t: '2d'): Ctx | null; width: number; height: number };

/**
 * 1色分の文字を横一列に描く。戻り値は各文字の左端と幅（つめて並べるのに使う）。
 * makeCanvas は作業用の小さな画面（つやを文字の形だけに乗せるため）。
 */
export function drawPopGlyphs(ctx: Ctx, makeCanvas: MakeCanvas, palette: PopPalette): { x: number; w: number }[] {
  const p = POP_PALETTES[palette];
  const out: { x: number; w: number }[] = [];
  const work = makeCanvas(POP_CELL_W, POP_CELL_H);
  const wc = work.getContext('2d')!;
  const font = `${POP_FONT_PX}px ${POP_FONT}`;
  const base = POP_CELL_H * 0.76;
  for (let i = 0; i < POP_CHARS.length; i++) {
    const ch = POP_CHARS[i];
    const x0 = i * POP_CELL_W;
    const cx = x0 + POP_CELL_W / 2;
    ctx.save();
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    // 少し斜めに（文字の真ん中を軸に）
    ctx.translate(cx, base);
    ctx.transform(1, 0, -0.1, 1, 0, 0);
    // 1) 影
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 22;
    ctx.strokeText(ch, 5, 7);
    ctx.fillText(ch, 5, 7);
    // 2) 外側の太い縁
    ctx.strokeStyle = p.edge;
    ctx.lineWidth = 22;
    ctx.strokeText(ch, 0, 0);
    // 3) 内側の白い縁（シールのように）
    ctx.strokeStyle = p.rim;
    ctx.lineWidth = 9;
    ctx.strokeText(ch, 0, 0);
    ctx.restore();
    // 4) 中身：グラデーション＋上半分のつや（作業用の画面で文字の形の中だけに塗る）
    wc.clearRect(0, 0, POP_CELL_W, POP_CELL_H);
    wc.save();
    wc.font = font;
    wc.textAlign = 'center';
    wc.textBaseline = 'alphabetic';
    wc.translate(POP_CELL_W / 2, base);
    wc.transform(1, 0, -0.1, 1, 0, 0);
    const top = -POP_FONT_PX * 0.74;
    const g = wc.createLinearGradient(0, top, 0, 4);
    g.addColorStop(0, p.top);
    if (p.mid) g.addColorStop(0.5, p.mid);
    g.addColorStop(1, p.bottom);
    wc.fillStyle = g;
    wc.fillText(ch, 0, 0);
    wc.globalCompositeOperation = 'source-atop';
    wc.fillStyle = 'rgba(255,255,255,0.55)';
    wc.beginPath();
    wc.ellipse(-6, top + POP_FONT_PX * 0.2, POP_FONT_PX * 0.5, POP_FONT_PX * 0.22, -0.12, 0, Math.PI * 2);
    wc.fill();
    // 下の縁に少し暗い影（立体感）
    wc.fillStyle = 'rgba(0,0,0,0.18)';
    wc.fillRect(-POP_FONT_PX, -POP_FONT_PX * 0.16, POP_FONT_PX * 2, POP_FONT_PX * 0.3);
    wc.restore();
    ctx.drawImage(work as unknown as CanvasImageSource, x0, 0);
    // 幅（つめて並べる）：文字の幅＋縁
    ctx.font = font;
    const w = Math.min(POP_CELL_W, ctx.measureText(ch).width + 22);
    out.push({ x: x0 + (POP_CELL_W - w) / 2, w });
  }
  return out;
}
