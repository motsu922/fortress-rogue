import Phaser from 'phaser';

const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');

/** 大きさに関係なく縁と四隅は等倍。色違いごとに96×64の板1枚を共有する。 */
export function buttonSkin(scene: Phaser.Scene, fill: number, edge: number, hot: boolean) {
  const key = `trim-${fill}-${edge}-${+hot}`;
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const path = (inset: number) => {
    const r = 9 - inset * 0.5;
    const x = 96 - inset, y = 64 - inset;
    c.beginPath();
    c.moveTo(inset + r, inset);
    c.lineTo(x - r, inset);
    c.lineTo(x, inset + r);
    c.lineTo(x, y - r);
    c.lineTo(x - r, y);
    c.lineTo(inset + r, y);
    c.lineTo(inset, y - r);
    c.lineTo(inset, inset + r);
    c.closePath();
  };
  const ramp = (stops: [number, string][]) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  };
  const metal = ramp([[0, '#fff4bf'], [0.25, hex(edge)], [0.61, '#916133'], [0.78, '#ffe6a6'], [1, '#9e6339']]);
  path(0);
  c.fillStyle = '#100e22';
  c.fill();
  path(2);
  c.fillStyle = metal;
  c.fill();
  path(hot ? 5 : 4);
  c.fillStyle = hex(fill);
  c.fill();
  c.fillStyle = ramp([[0, '#090719c0'], [0.13, '#ffffff28'], [0.48, '#dccfff0a'], [0.49, '#10091715'], [0.83, '#08092755'], [1, '#000016ac']]);
  c.fill();
  path(7.5);
  c.strokeStyle = hot ? '#fff3c9' : hex(edge) + '80';
  c.stroke();
  for (const x of [0, 96]) for (const y of [0, 64]) {
    c.save();
    c.translate(x, y);
    c.scale(x ? -1 : 1, y ? -1 : 1);
    c.fillStyle = hot ? '#fff2b6' : hex(edge);
    c.beginPath();
    c.moveTo(5, 10);
    c.lineTo(10, 5);
    c.lineTo(14, 5);
    c.lineTo(5, 14);
    c.fill();
    c.translate(11, 11);
    c.rotate(Math.PI / 4);
    c.fillStyle = '#533152';
    c.fillRect(-3, -3, 6, 6);
    c.fillStyle = hot ? '#ffec92' : '#e4b76a';
    c.fillRect(-2, -2, 4, 4);
    c.restore();
  }
  const texture = scene.textures.addCanvas(key, canvas);
  texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** 同じ星数なら、編成・召喚・詳細画面で同じ1枚を使う。 */
export function starStrip(scene: Phaser.Scene, stars: number) {
  const key = 'stars-' + stars;
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = 288;
  canvas.height = 48;
  const c = canvas.getContext('2d')!;
  c.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const red = i < stars - 6, filled = i < stars;
    const paint = c.createLinearGradient(0, 4, 0, 44);
    paint.addColorStop(0, red ? '#ffe7be' : '#fff9c5');
    paint.addColorStop(0.45, red ? '#ff7271' : '#ffe566');
    paint.addColorStop(1, red ? '#d5164d' : '#ea8c1f');
    c.beginPath();
    for (let j = 0; j < 10; j++) {
      const a = Math.PI * j / 5 - Math.PI / 2;
      const r = j % 2 ? 10 : 21;
      c.lineTo(i * 48 + 24 + r * Math.cos(a), 25 + r * Math.sin(a));
    }
    c.closePath();
    c.strokeStyle = '#0b0a19';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = filled ? paint : '#29233e';
    c.fill();
    c.strokeStyle = filled ? (red ? '#ffd3c4' : '#fff0a4') : '#83758e';
    c.lineWidth = 2;
    c.stroke();
  }
  scene.textures.addCanvas(key, canvas)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}
