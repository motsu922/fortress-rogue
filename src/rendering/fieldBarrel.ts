/** 爆発する地形用。赤い板、真鍮のたが、火の焼印で茶色いスキル樽と区別する。
 * 18×24のうち、胴は中央下の14×18。余白は輪郭・導火線・接地影。 */
export const FIELD_BARREL = 'field-barrel';

export function drawFieldBarrel() {
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 96;
  const g = canvas.getContext('2d')!;
  const ink = '#200e24';
  const tint = (...colors: string[]) => {
    const v = g.createLinearGradient(7, 0, 65, 0);
    colors.forEach((color, i) => v.addColorStop(i / (colors.length - 1), color));
    return v;
  };
  const ellipse = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
    g.fill();
  };
  const paint = (d: string, color: string | CanvasGradient, stroke = 0) => {
    const p = new Path2D(d);
    g.fillStyle = color;
    g.fill(p);
    if (stroke) {
      g.lineWidth = stroke;
      g.strokeStyle = ink;
      g.stroke(p);
    }
  };
  g.lineJoin = 'round';
  ellipse(36, 91, 36, 5, 'rgba(20,5,20,0.58)');
  const brass = tint('#80361b', '#ffbd47', '#fff3a1', '#e6892d', '#933622', '#ffc25c');
  paint('M13 30 Q3 57 13 87 Q35 99 59 87 Q69 57 59 30Z',
    tint('#721429', '#ca2020', '#ff5734', '#e2271a', '#9d112a', '#450d26'), 4);
  // 胴のふくらみに沿って板の継ぎ目と木目を描く。
  for (const dx of [-18, -8, 5, 16]) {
    const x = 36 + dx;
    g.beginPath();
    g.moveTo(x, 33);
    g.quadraticCurveTo(x + dx * 0.48, 61, x, 87);
    g.strokeStyle = '#631127';
    g.lineWidth = 2.5;
    g.stroke();
    g.save();
    g.translate(2, 0);
    g.strokeStyle = '#fc8052';
    g.lineWidth = 1.3;
    g.stroke();
    g.restore();
  }
  for (const y of [33, 75]) {
    g.save();
    g.translate(0, y);
    paint('M10 0 Q36 10 62 0 L63 10 Q36 21 9 10Z', brass, 3);
    paint('M12 2 Q36 11 60 2 Q37 15 12 2', '#fff4ac');
    for (const x of [16, 36, 56]) {
      const v = x === 36 ? 10 : 7;
      ellipse(x, v, 2.6, 2.6, ink);
      ellipse(x - 0.5, v - 1, 1.5, 1.5, '#ffe9a1');
    }
    g.restore();
  }
  ellipse(36, 31, 27, 9, ink);
  ellipse(36, 30, 24, 7, brass);
  ellipse(36, 30, 19, 4.5, '#772427');
  ellipse(36, 30, 5, 3, ink);
  // 黒鉄のプレートに炎。引きでも明暗差を残す。
  paint('M36 40 L54 60 L36 81 L18 60Z', '#ffbe46', 3);
  paint('M36 44 L50 60 L36 77 L22 60Z', '#301125');
  paint('M34 48 Q46 57 40 61 L45 57 Q47 70 36 71 Q25 70 28 58 Q30 62 32 61 Q37 56 34 48Z', '#ff8920');
  paint('M36 58 Q44 68 36 70 Q30 68 36 58', '#fff9aa');
  for (const [w, color] of [[8, ink], [3, '#ffca70']] as const) {
    g.beginPath();
    g.moveTo(36, 29);
    g.quadraticCurveTo(34, 13, 52, 11);
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }
  ellipse(53, 11, 6, 6, '#ff611e');
  paint('M53 0L55 8L64 11L56 13L53 21L51 14L42 11L50 8Z', '#fff6ad');
  return canvas;
}
