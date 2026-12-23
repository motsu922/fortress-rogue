// dayMeadow_mid.png (620×211) の原寸で切り出す。共有の原画には書き込まない。
function layer(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

export class MeadowBreeze {
  private hill = layer(620, 211);
  private blade = layer(58, 58);
  private bank = layer(620, 91);
  constructor(private art: HTMLCanvasElement) {
    const c = this.hill,
      b = this.blade;
    c.drawImage(art, 0, 0);
    // 空に突き出た右上の羽根を複製。軸を原点にして4枚回す。
    b.beginPath();
    b.moveTo(1, 56);
    b.lineTo(18, 32);
    b.lineTo(38, 8);
    b.lineTo(52, 20);
    b.lineTo(26, 45);
    b.closePath();
    b.clip();
    b.drawImage(art, -154, 8);
    // 羽根の後ろの壁と屋根だけを補う。
    c.clearRect(111, 0, 87, 42);
    c.clearRect(173, 36, 26, 59);
    for (let y = 28; y < 74; y++) {
      const w = Math.min(35, Math.floor((y - 28) * 0.94));
      c.fillStyle = '#50405a';
      c.fillRect(141 - w, y, 2 * w + 1, 1);
      if (w > 2 && y < 70) {
        c.fillStyle = y % 7 === 0 ? '#8f5f66' : '#b5746a';
        c.fillRect(143 - w, y, w + 1, 1);
        c.fillStyle = y % 7 === 0 ? '#654f68' : '#876376';
        c.fillRect(143, y, w - 3, 1);
      }
    }
    c.drawImage(art, 150, 94, 18, 6, 118, 74, 31, 19);
    c.fillStyle = '#b4a69c';
    c.fillRect(149, 74, 24, 9);
    c.fillStyle = '#77627a';
    c.fillRect(118, 73, 55, 2);
    c.drawImage(art, 147, 83, 22, 16, 147, 83, 22, 16);
    c.fillStyle = '#605065';
    c.fillRect(126, 78, 7, 11);
    c.fillStyle = '#f8d693';
    c.fillRect(128, 79, 3, 7);
    // 遠くの丘に薄く空の色を重ね、手前のキャラの輪郭を残す。
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = '#c4e5ff';
    c.globalAlpha = 0.19;
    c.fillRect(0, 0, 620, 211);
    // 原画の下端を手前の河岸に使い、橋と水面を足場の下に出す。
    const river = this.bank;
    river.beginPath();
    for (let x = 0; x <= 620; x++) {
      const distance = Math.abs(x - 480);
      const crest = distance < 74 ? 0 : Math.round(41 + 10 * Math.cos(x * 0.036) + 5 * Math.sin(x * 0.082));
      river.lineTo(x, Math.min(crest, Math.max(0, distance - 74)));
    }
    river.lineTo(620, 91);
    river.lineTo(0, 91);
    river.closePath();
    river.clip();
    river.drawImage(art, 0, 120, 620, 91, 0, 0, 620, 91);
  }

  draw(g: CanvasRenderingContext2D, width: number, offset: number, step: number, wind: number) {
    const t = step / 10,
      phase = t * 0.31;
    const start = ((((Math.round(offset * 0.56) + 365) % 620) + 620) % 620) - 620;
    const y = 52;
    for (let x = start; x < width; x += 620) {
      // 木の梢は上の方だけを1～2ドットずつずらす。
      for (let j = 0; j < 100; j += 10) {
        const q = Math.round(
          Math.sin(t * 1.6 + j * 0.014) * (100 - j) * 0.018 * Math.min(1, 0.65 + Math.abs(wind) * 0.11),
        );
        g.drawImage(this.hill.canvas, 0, j, 84, 10, x + q, y + j, 84, 10);
        g.drawImage(this.hill.canvas, 84, j, 123, 10, x + 84, y + j, 123, 10);
        g.drawImage(this.hill.canvas, 207, j, 413, 10, x + 207 + q, y + j, 413, 10);
      }
      g.drawImage(this.hill.canvas, 0, 100, 620, 111, x, y + 100, 620, 111);
      g.save();
      g.translate(x + 151, y + 51);
      g.rotate(phase);
      for (let k = 0; k < 4; k++) {
        g.drawImage(this.blade.canvas, 0, -56);
        g.rotate(Math.PI / 2);
      }
      g.restore();
      g.drawImage(this.art, 151, 39, 13, 13, x + 145, y + 45, 13, 13);

      // 台地の下まで花の咲く草地を続ける。
      g.drawImage(this.hill.canvas, 0, 207, 620, 4, x, y + 211, 620, 74);
    }
    const bankStart = ((((offset + 51) % 620) + 620) % 620) - 620;
    for (let x = bankStart; x < width; x += 620) {
      g.drawImage(this.bank.canvas, x, 269);
      for (let j = 0; j < 9; j++) {
        g.fillStyle = j % 2 ? '#c6f4ff' : '#87d8ff';
        const v = (j * 7 + step) % 31;
        g.fillRect(Math.round(x + 469 + ((j * 13) % 19) - v * 0.42), 309 + v, 3 + (j % 5), 1);
      }
    }
  }
}
