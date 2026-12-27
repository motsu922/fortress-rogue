/**
 * 戦闘の数字をドット絵で描く（DECISIONS 752）。7×9 の字に濃い縁と影を付けて一度だけ描き、整数倍に拡大する。
 * 小数の倍率・回転・ぼかしを使わないので、キャラのドットと粗さがそろい、描画も軽い。
 */
type Ctx = CanvasRenderingContext2D;
export type PopPalette = 'white' | 'yellow' | 'orange' | 'red' | 'crit' | 'energy' | 'heal' | 'poison' | 'fire' | 'ice' | 'thunder';

/** 字の色：上の光・上半分・下半分・縁 */
const INK: Record<PopPalette, readonly [string, string, string, string]> = {
  white: ['#ffffff', '#e9eefc', '#aebbdc', '#20243a'],
  yellow: ['#fffcd8', '#ffe45a', '#f0a01c', '#4a2008'],
  orange: ['#fff0c0', '#ffb03c', '#ea5f18', '#481006'],
  red: ['#ffdccc', '#ff5c44', '#c4142a', '#360410'],
  crit: ['#ffffff', '#ffe45a', '#ff7a1c', '#5a0612'],
  // ダメージに使わない水色（DECISIONS 754）
  energy: ['#f0ffff', '#4ff0ff', '#0f9be8', '#062a5c'],
  // 回復と特殊なダメージ（DECISIONS 755）
  heal: ['#f0ffe0', '#7dff72', '#1fb84a', '#063a1c'],
  poison: ['#fbe6ff', '#d98aff', '#9330e0', '#2a0648'],
  fire: ['#fff6a8', '#ff7d2e', '#e0241c', '#3c0406'],
  ice: ['#f2f9ff', '#a9ccff', '#3f73f2', '#0a1a58'],
  thunder: ['#ffffff', '#fbff6a', '#e6d400', '#3a1470'],
};
const GLYPHS: Record<string, readonly string[]> = {
  0: ['.#####.', '#######', '##...##', '##...##', '##...##', '##...##', '##...##', '#######', '.#####.'],
  1: ['..###', '.####', '#####', '..###', '..###', '..###', '..###', '..###', '..###'],
  2: ['.#####.', '#######', '##...##', '.....##', '...####', '.####..', '###....', '#######', '#######'],
  3: ['######.', '#######', '.....##', '.....##', '..####.', '.....##', '.....##', '#######', '######.'],
  4: ['....###', '...####', '..##.##', '.##..##', '##...##', '#######', '#######', '.....##', '.....##'],
  5: ['#######', '#######', '##.....', '######.', '#######', '.....##', '.....##', '#######', '######.'],
  6: ['..####.', '.#####.', '###....', '######.', '#######', '##...##', '##...##', '#######', '.#####.'],
  7: ['#######', '#######', '.....##', '....###', '....##.', '...###.', '...##..', '..###..', '..###..'],
  8: ['.#####.', '#######', '##...##', '##...##', '.#####.', '##...##', '##...##', '#######', '.#####.'],
  9: ['.#####.', '#######', '##...##', '##...##', '#######', '.######', '....###', '.#####.', '.####..'],
  '+': ['.......', '..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..', '.......'],
  H: ['##...##', '##...##', '##...##', '#######', '#######', '##...##', '##...##', '##...##', '##...##'],
  I: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..', '######', '######'],
  T: ['######', '######', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..'],
};
/** 縁と影を足した字の高さ（ドット） */
export const GLYPH_H = 12;

const tiles = new Map<string, HTMLCanvasElement>();
function tile(ch: string, palette: PopPalette) {
  const key = palette + ch, prior = tiles.get(key);
  if (prior) return prior;
  const rows = GLYPHS[ch], canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  canvas.width = rows[0].length + 2; canvas.height = GLYPH_H;
  const [light, top, low, edge] = INK[palette];
  const each = (f: (x: number, y: number) => void) => rows.forEach((row, y) => [...row].forEach((on, x) => on === '#' && f(x + 1, y + 1)));
  c.fillStyle = edge; each((x, y) => c.fillRect(x - 1, y - 1, 3, 4));
  each((x, y) => { c.fillStyle = y === 1 ? light : y < 6 ? top : low; c.fillRect(x, y, 1, 1); });
  tiles.set(key, canvas);
  return canvas;
}

/** x, y は中央。unit は1ドットの大きさ（整数）。空白は半字あける */
export function pixelText(c: Ctx, text: string, x: number, y: number, unit: number, palette: PopPalette) {
  // 縁どうしを1ドット重ねて詰める
  const width = (ch: string) => ch === ' ' ? 4 : tile(ch, palette).width - 1;
  let left = Math.round(x - ([...text].reduce((w, ch) => w + width(ch), 1) * unit) / 2);
  const top = Math.round(y - GLYPH_H * unit / 2);
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  for (const ch of text) {
    if (ch !== ' ') { const img = tile(ch, palette); c.drawImage(img, left, top, img.width * unit, GLYPH_H * unit); }
    left += width(ch) * unit;
  }
  c.imageSmoothingEnabled = smooth;
}

const BURST_W = 44, BURST_H = 32;
let star: HTMLCanvasElement | undefined;
/** 会心の後ろに出るギザギザの星 */
export function pixelBurst(c: Ctx, unit: number) {
  if (!star) {
    star = document.createElement('canvas'); star.width = BURST_W; star.height = BURST_H;
    const s = star.getContext('2d')!;
    for (const [k, ink] of [[1, '#2a0610'], [.88, '#d8301c'], [.7, '#ffc832'], [.42, '#fff4a8']] as const) {
      s.fillStyle = ink;
      for (let y = 0; y < BURST_H; y++) for (let x = 0; x < BURST_W; x++) {
        const dx = (x + .5 - BURST_W / 2) / (BURST_W / 2), dy = (y + .5 - BURST_H / 2) / (BURST_H / 2);
        const wave = Math.abs(((Math.atan2(dy, dx) / Math.PI * 7 + 14) % 1) * 2 - 1);
        if (Math.hypot(dx, dy) < k * (.62 + .38 * wave)) s.fillRect(x, y, 1, 1);
      }
    }
  }
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.drawImage(star, -BURST_W * unit / 2, -BURST_H * unit / 2, BURST_W * unit, BURST_H * unit);
  c.imageSmoothingEnabled = smooth;
}
