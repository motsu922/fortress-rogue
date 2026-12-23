import * as T from 'three';
import { Scenery } from './scenery';
import type { LandscapeTheme } from '../rendering/landscapeTheme';

type Region = Exclude<LandscapeTheme, 'dayMeadow'>;
const palettes = {
  sunsetCanyon: ['#7d3986', '#f16d59', '#ffcf6b', '#732650', '#ffb05c'],
  twilightHighland: ['#111439', '#373581', '#de81bc', '#211645', '#a6cdff'],
  skyRuins: ['#1762ca', '#55bdff', '#f2faff', '#819fed', '#ffffff'],
};

export function horizon(region: Region) {
  const c = document.createElement('canvas');
  c.width = 1800;
  c.height = 800;
  const g = c.getContext('2d')!;
  let seed = 675;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [top, mid, low, shadow, glow] = palettes[region];
  const night = region === 'twilightHighland',
    sky = region === 'skyRuins';
  const grad = g.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, top);
  grad.addColorStop(0.32, mid);
  grad.addColorStop(0.58, low);
  grad.addColorStop(1, sky ? '#9bb8ec' : shadow);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1800, 800);
  const disc = (x: number, y: number, r: number, ratio = 1) => {
    g.beginPath();
    g.ellipse(x, y, r, r * ratio, 0, 0, Math.PI * 2);
    g.fill();
  };
  if (night) {
    for (let i = 0; i < 1750; i++) {
      const x = rand() * 1800,
        y = i < 900 ? rand() * 440 : 270 - 0.19 * x + rand() * 110;
      g.fillStyle = i % 21 ? '#dfedff88' : '#fffaff';
      disc(x, y, rand() ** 4 * 2 + 0.32);
      if (i % 60 === 0) {
        g.fillRect(x - 5, y, 10, 1);
        g.fillRect(x, y - 5, 1, 10);
      }
    }
  }
  const x = night ? 1160 : sky ? 410 : 775,
    y = night ? 123 : sky ? 85 : 209;
  const halo = g.createRadialGradient(x, y, 0, x, y, night ? 212 : 480);
  halo.addColorStop(0, glow);
  halo.addColorStop(0.34, glow + '70');
  halo.addColorStop(1, glow + '00');
  g.fillStyle = halo;
  disc(x, y, 510);
  if (!sky) {
    g.save();
    g.fillStyle = night ? '#fff6eb' : '#fff4bc';
    disc(x, y, night ? 69 : 79);
    g.clip();
    if (night) {
      for (let i = 0; i < 46; i++) {
        g.fillStyle = '#b2a6e432';
        disc(x + rand() * 132 - 66, y + rand() * 132 - 66, rand() * 18);
      }
    } else {
      for (let j = 0; j < 6; j++) {
        g.fillStyle = '#ffa54d';
        g.fillRect(x - 80, y + 14 + j * 11, 160, 1 + j);
      }
    }
    g.restore();
  }
  for (let i = 0; i < (sky ? 185 : 64); i++) {
    const a = rand() * 2000 - 100,
      b = sky ? (i < 145 ? 310 + rand() * 560 : rand() * 200) : 80 + rand() * 385;
    const r = 22 + rand() * (sky ? 74 : 100);
    if (!sky && Math.abs(a - x) < 245 && Math.abs(b - y) < 90) continue;
    if (sky && b < 210 && a > 540 && a < 1320) continue;
    for (let j = 0; j < 6; j++) {
      const u = a + rand() * r * 2,
        v = b + rand() * r * 0.28,
        w = r * (0.29 + rand() * 0.55);
      g.fillStyle = sky ? '#a4b9ef' : '#4c2a6020';
      disc(u, v, w, sky ? 0.7 : 0.12);
      g.fillStyle = sky ? '#e0eeff' : night ? '#cb92ec30' : '#ffc47e70';
      disc(u - 4, v - w * (sky ? 0.27 : 0.056), w * 0.98, sky ? 0.6 : 0.066);
    }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// 遠景はひとつのメッシュに集約。軌道や当たり判定に干渉しない。
export function landmarks(scene: T.Scene, region: Region, stage: string) {
  const s = new Scenery(),
    box = new T.BoxGeometry(),
    cone = new T.CylinderGeometry(0.02, 1, 1, 8),
    rock = new T.IcosahedronGeometry(1);
  let seed = stage.length * 189 + 17;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, a = 0) =>
    s.solid(box, x, y, z, w, h, d, c, a);
  const stone = (x: number, y: number, z: number, w: number, h: number, c: number) =>
    s.solid(rock, x, y, z, w, h, w, c, rand(), rand() * 4);
  const pillar = (x: number, y: number, z: number, k: number, c: number, trim: number) => {
    block(x, y + 14 * k, z, 4 * k, 28 * k, 4 * k, c);
    for (const dy of [1, 25, 28]) block(x, y + dy * k, z, 6 * k, 2 * k, 6 * k, dy === 25 ? trim : c);
  };
  const ring = (x: number, y: number, z: number, r: number, color: number, gap: number) => {
    for (let j = 0; j < 36; j++) {
      if (j === gap || j === gap + 1 || j === gap + 9) continue;
      const a = (j * Math.PI) / 18;
      block(x + r * Math.cos(a), y + r * Math.sin(a), z, r * 0.12, r * 0.17, r * 0.1, color, a);
    }
  };
  if (region === 'sunsetCanyon') {
    // 層ごとに張り出しと色が違う砂岩
    const mesa = (x: number, y: number, z: number, r: number) => {
      const col = [0xffbc65, 0xd85c3e, 0xa13743, 0x913545, 0xe76742, 0xaf3e39, 0x762c46, 0xa34949, 0x672643];
      const bounds = [0, 3, 13, 16, 36, 40, 52, 72, 82, 260];
      for (let i = 0; i < col.length; i++) {
        const h = bounds[i + 1] - bounds[i],
          w = r * (i === 0 ? 1.09 : 1 + i * 0.035);
        const geo = new T.CylinderGeometry(w, w * (i === 8 ? 1.75 : 1.04), h, 8);
        s.solid(geo, x, y - bounds[i] - h / 2, z, 1, 1, 0.83, col[i], 0, 0.36);
      }
      if (z > -425) {
        for (let j = 0; j < 20; j++) {
          const a = j * 2.4,
            d = r * (0.85 - 0.036 * j);
          const u = x + Math.cos(a) * d,
            v = z + Math.sin(a) * d * 0.8;
          const size = 1.1 + Math.sin(x * 6 + j) * 0.74;
          s.solid(rock, u, y + 0.5, v, size * 1.6, size, size, 0xca6b42, a, a);
          if (j % 7 === 0) {
            const h = size * 8;
            block(u, y + h * 0.5, v, 1.9, h, 2, 0x336459);
            block(u + 2, y + h * 0.55, v, 4, 1.5, 1.5, 0x437660);
            block(u + 3.5, y + h * 0.55 + 2, v, 1.6, 5, 1.5, 0x437660);
            block(u, y + h, v, 1.7, 1.6, 1.8, 0xc93e47);
          }
        }
      }
    };
    for (let i = 0; i < 28; i++) mesa(i * 52 - 720, rand() * 125 - 15, -590 - rand() * 220, 28 + rand() * 62);
    for (const side of [-1, 1])
      for (let i = 0; i < 16; i++) {
        const z = 66 - i * 34;
        mesa(side * (93 - z * 0.52 + rand() * 64), rand() * 95 - 32, z, 35 + rand() * 44);
      }
    mesa(-92, 15, -307, 42);
    mesa(111, 15, -307, 46);
    if (stage === 'fortress') {
      for (let i = -3; i <= 3; i++) {
        const x = 38 + i * 28,
          h = 74 - Math.abs(i) * 11;
        if (i % 2 === 0) {
          s.solid(cone, x, h + 23, -320, 22, 36, 22, 0x63394f);
          block(x, h + 45, -320, 1, 17, 1, 0x572338);
          s.triangle([x, h + 53, -320], [x + 19, h + 49, -320], [x, h + 45, -320], 0xd63438);
        }
        block(x, h - 54, -320, 29, 114, 24, 0x984151);
        block(x, h + 3, -320, 33, 5, 30, 0xffa453);
        for (let j = -1; j <= 1; j++) block(x + j * 11, h + 8, -320, 5, 6, 27, 0x9f4553);
        block(x, h - 5, -307, 3, 9, 2, 0xffdf69);
      }
    } else {
      const col = 0x742d3a;
      if (stage === 'bridge') for (const x of [-160, 185]) mesa(x, 69, -354, 37);
      for (const x of [-86, 105]) {
        for (const dx of [-4, 4]) block(x + dx, 30, -300, 3, 47, 5, col);
        block(x, 49, -300, 16, 3, 5, col);
      }
      for (let j = 0; j <= 48; j++) {
        const x = -86 + 4 * j,
          y = 22 - 14 * Math.sin((j * Math.PI) / 48);
        block(x, y, -300, 4.3, 2, 10, col);
        block(x, y + 6, -294, 4.3, 1, 1, 0xef9457);
        const h = 23 - 17 * Math.sin((j * Math.PI) / 48);
        block(x, y + h, -300, 4.3, 1.5, 2, col);
        if (j % 3 === 0) block(x, y + h / 2, -300, 1, h, 1, col);
      }
    }
    for (let i = 0; i < 6; i++) mesa((i - 3) * 57, -74 + rand() * 22, -103, 26);
  } else if (region === 'skyRuins') {
    const island = (x: number, y: number, z: number, k: number) => {
      const base = new T.CylinderGeometry(1, 0.12, 1, 9);
      s.solid(base, x, y - 19 * k, z, 45 * k, 39 * k, 33 * k, 0x5378b2);
      for (let i = 0; i < 22; i++) {
        const a = i * 0.29;
        stone(x + Math.cos(a) * 39 * k, y - 5 * k, z + Math.sin(a) * 27 * k, k * 8, k * 10, 0x8195ba);
        stone(x + Math.cos(a) * 39 * k, y + 1 * k, z + Math.sin(a) * 27 * k, k * 7, k * 4, 0x55b8a8);
      }
      block(x, y + 2 * k, z, 66 * k, 5 * k, 27 * k, 0xffedc6);
      for (let i = -2; i <= 2; i++) pillar(x + i * 13 * k, y + 4 * k, z, k, 0xfff2d7, 0xdb8433);
      block(x, y + 35 * k, z, 66 * k, 5 * k, 16 * k, 0xffefca);
      for (const sign of [-1, 1])
        block(x + sign * 16 * k, y + 43 * k, z, 37 * k, 4 * k, 16 * k, 0x52bece, -sign * 0.35);
      for (let j = 0; j < 3; j++)
        block(
          x + (12 + j * 2) * k,
          y - (33 + j * 6) * k,
          z + 33 * k,
          2 * k,
          (64 + j * 12) * k,
          k,
          j === 1 ? 0xffffff : 0x95eeff,
        );
    };
    for (let i = 0; i < 11; i++) island(i * 110 - 540, rand() * 103 - 32, -530 - rand() * 235, 0.65 + rand() * 0.42);
    ring(61, 70, -387, 65, 0xffe5a4, 3);
    ring(61, 70, -389, 55, 0xffffff, 19);
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      const x = 61 + 65 * Math.sin(a),
        y = 70 + 65 * Math.cos(a);
      block(x, y, -378, 8, 8, 7, 0xd79e34, 0.785);
      block(x, y, -374, 5, 5, 2, 0x33bbe2, 0.785);
    }
    island(61, 32, -365, 1.18);
    island(-143, 22, -197, 0.94);
    island(131, -26, -88, 0.73);
    for (let i = 0; i < 27; i++)
      stone(rand() * 600 - 300, rand() * 136 - 74, -140 - rand() * 200, 2 + rand() * 5, 6, 0x7e9dd4);
  } else {
    for (let k = 0; k < 3; k++)
      for (let i = -15; i <= 15; i++) {
        const z = -560 + k * 195,
          x = i * (55 - k * 11),
          h = rand() * 86 + 146 - k * 24;
        const tip = [x + Math.sin(i * 17) * 53, h - 129, z];
        for (let j = 0; j < 8; j++) {
          const foot = (a: number) => [x + 133 * Math.cos(a * 0.785), -129, z + 88 * Math.sin(a * 0.785)];
          const line = (a: number) =>
            foot(a).map((v, axis) => tip[axis] + (v - tip[axis]) * (0.11 + 0.07 * Math.cos(a * 4 + i)));
          s.quad(
            foot(j),
            foot(j + 1),
            line(j + 1),
            line(j),
            [0x61478d, 0x423a76, 0x262959][k],
            0.78 + 0.26 * Math.sin(j * 4),
          );
          s.triangle(line(j), line(j + 1), tip, [0xa892c1, 0x666197, 0x474779][k], 0.68 + 0.27 * Math.cos(j * 2));
        }
      }
    for (let i = 0; i < 84; i++) {
      const x = rand() * 680 - 340,
        z = -100 - rand() * 160,
        y = -49 + Math.sin(x * 0.023) * 15;
      stone(x, y, z, 36, 24, 0x291f51);
      s.solid(cone, x, y + 29, z, 9, 32 + rand() * 37, 9, 0x161c44);
    }
    for (const x of stage === 'terraces' ? [-185, -125, -65, -5, 55, 115, 175] : [-134, 119]) {
      for (const side of [-1, 1]) pillar(x + side * 24, -34, -235, 2.7, 0x48365d, 0xdaa472);
      for (let j = 0; j <= 16; j++) {
        const a = (j * Math.PI) / 16;
        block(x + 24 * Math.cos(a), 43 + 24 * Math.sin(a), -235, 10, 5, 12, 0x493967, a);
      }
      block(x, 52, -235, 6, 6, 7, 0x84fbff, Math.PI / 4);
    }
    for (let i = 0; i < 20; i++) {
      const x = rand() * 400 - 200,
        z = rand() * 100 - 103;
      stone(x, -58, z, 28, 19, 0x161935);
      for (let j = 0; j < 3; j++)
        s.solid(cone, x + j * 4, -37, z, 3, 10 + rand() * 25, 3, j === 1 ? 0x9064e0 : 0x47bbdc, j * 0.31 - 0.31);
    }
  }
  scene.add(s.mesh());
  return [];
}
