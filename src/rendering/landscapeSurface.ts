import type { LandscapeTheme } from './landscapeTheme';
import { Material, type Terrain } from '../terrain/terrain';

// 同じ座標なら部分更新でも同じ草・花・岩を描く。
function noise(x: number, y: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  n = Math.imul(n ^ (n >>> 13), 1597334677);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// 戦闘面を通る草の帯を斜め上から平行投影。崖の奥行きは地形が変わる時だけ焼き込む。
export function paintLandscape(
  g: CanvasRenderingContext2D,
  t: Terrain,
  scorch: Uint8Array,
  left: number,
  right: number,
  theme: LandscapeTheme,
) {
  const meadow = theme === 'dayMeadow';
  const rim = {
    sunsetCanyon: ['#ffdf85', '#f59b48', '#be5836', '#792f37', '#411f30'],
    skyRuins: ['#fff9c1', '#98e4c0', '#4bad91', '#286474', '#283058'],
    twilightHighland: ['#b4eeff', '#669dd2', '#535cac', '#343066', '#17132f'],
    dayMeadow: ['#def783', '#abcf39', '#669d24', '#417b28', '#16373a'],
  }[theme];
  g.save();
  g.beginPath();
  g.rect(left, 0, right - left, t.height);
  g.clip();
  g.globalCompositeOperation = 'source-atop';
  const shade = g.createLinearGradient(0, meadow ? 365 : 150, 0, 505);
  shade.addColorStop(
    0,
    meadow
      ? '#b8532240'
      : theme === 'twilightHighland'
        ? '#261e5b78'
        : theme === 'skyRuins'
          ? '#2d59934d'
          : '#e46b3350',
  );
  shade.addColorStop(0.42, '#51283b77');
  shade.addColorStop(1, '#201634df');
  g.fillStyle = shade;
  g.fillRect(left, 0, right - left, t.height);
  const tops: number[][] = [];
  for (let x = Math.max(0, left - 12); x < Math.min(t.width, right + 12); x++) {
    for (let y = 0; y < t.height; y++) {
      const i = y * t.width + x;
      if (!t.cells[i] || t.cells[i - t.width]) continue;
      const grass = t.cells[i] === Material.Grass && scorch[i] < 85;
      const n = noise(x, y);
      if (!grass) {
        if (scorch[i] > 0) {
          g.fillStyle = '#211525';
          g.fillRect(x, y, 1, 4 + Math.floor(n * 4));
          g.fillStyle = '#bf6641';
          g.fillRect(x, y, 1, 1);
        }
        continue;
      }
      if (!meadow) {
        const depth = 4 + Math.round(n * 3 + Math.sin(x * 0.34));
        g.fillStyle = rim[4];
        g.fillRect(x, y, 1, depth + 4);
        g.fillStyle = rim[3];
        g.fillRect(x, y, 1, depth + 2);
        g.fillStyle = rim[2];
        g.fillRect(x, y, 1, depth);
        tops.push([x, y, depth, n]);
        continue;
      }
      const lip = Math.floor(8 + Math.sin(x * 0.15) * 2 + Math.cos(x * 0.45) + n * 3);
      tops.push([x, y, lip, n]);
      g.fillStyle = '#200f22ad';
      g.fillRect(x, y, 1, lip + 6);
      g.fillStyle = '#16373a';
      g.fillRect(x, y, 1, lip + 2);
      g.fillStyle = n < 0.45 ? '#337333' : '#417b28';
      g.fillRect(x, y, 1, lip);
      g.fillStyle = n < 0.6 ? '#669d24' : '#83b525';
      g.fillRect(x, y, 1, Math.round(lip * 0.72));
    }
  }
  g.globalCompositeOperation = 'source-over';
  if (!meadow) {
    for (const [x, y, , n] of tops) {
      g.fillStyle = rim[3];
      g.fillRect(x, y - 7, 1, 7);
      g.fillStyle = rim[1];
      g.fillRect(x, y - 6, 1, 7);
      g.fillStyle = rim[0];
      g.fillRect(x, y - 6, 1, 1);
      g.fillRect(x, y + 1, 1, n > 0.7 ? 2 : 1);
      if (n < 0.26) {
        g.fillStyle = rim[2];
        g.fillRect(x, y - 4, 1, 2);
      }
    }
    for (const [x, y, , n] of tops)
      if (n < 0.065) {
        const h = 3 + Math.floor(noise(x, 4) * 6);
        g.fillStyle = rim[2];
        g.fillRect(x - 1, y - 5 - h, 3, h);
        g.fillStyle = rim[0];
        g.fillRect(x - 1, y - 5 - h, 1, h);
        g.fillStyle = rim[1];
        g.fillRect(x, y - 6 - h, 1, h);
      }
  } else {
    for (const [x, y, , n] of tops) {
      g.fillStyle = n < 0.45 ? '#538327' : '#7aab31';
      g.fillRect(x, y - 10 - Math.floor(n * 4), 1, 12);
      g.fillStyle = '#def783';
      g.fillRect(x, y - 10, 1, 2);
      g.fillStyle = n < 0.55 ? '#abcf39' : '#b4d840';
      g.fillRect(x, y - 8, 1, 6);
      g.fillStyle = '#9ac22d';
      g.fillRect(x, y - 2, 1, 6);
      g.fillStyle = n > 0.5 ? '#ffe957' : '#d1e83b';
      g.fillRect(x, y + 3, 1, 1 + Math.round(n * 2));
    }
    for (const [x, y, lip, n] of tops) {
      if (n < 0.085) {
        const h = y - 10 - Math.floor(noise(x, 3) * 7);
        g.fillStyle = '#367543';
        g.fillRect(x, h, 1, y - 8 - h);
        g.fillStyle = noise(x, 2) < 0.26 ? '#ff7760' : '#fffce1';
        g.fillRect(x - 2, h, 5, 2);
        g.fillRect(x - 1, h - 1, 3, 4);
        g.fillStyle = '#f49e28';
        g.fillRect(x, h, 1, 2);
      }
      if (n > 0.92) {
        g.fillStyle = '#cce350';
        g.fillRect(x, y - 4, 3, 1);
        g.fillStyle = '#649926';
        g.fillRect(x - 1, y + 1, 2, 1);
      }
      if (n > 0.965 && t.get(x, y + lip + 10)) {
        for (let j = 0; j < 3 + noise(x, 8) * 7; j++) {
          const a = x + Math.round(1.8 * Math.sin(j)),
            b = y + lip - 4 + j * 2;
          if (!t.get(a, b + 3)) break;
          g.fillStyle = '#183437';
          g.fillRect(a - 1, b, 4, 4);
          g.fillStyle = j % 2 ? '#79a930' : '#468432';
          g.fillRect(a - 1, b, 3, 2);
        }
      }
    }
  }
  // 空洞や島も含めたマスクの上面と左側面を奥へ押し出す。
  // 前面が空いている場所だけに描き、段差で面が重なっても隙間を作らない。
  g.globalCompositeOperation = 'destination-over';
  for (let x = left; x < Math.min(t.width, right + 9); x++) {
    for (let y = 0; y < t.height; y++) {
      const i = y * t.width + x;
      if (!t.cells[i]) continue;
      const side = x === 0 || !t.cells[i - 1];
      const top = !t.cells[i - t.width];
      if (!side && !top) continue;
      if (t.cells[i] === Material.Shield) continue;
      const green = t.cells[i] === Material.Grass && scorch[i] < 85;
      const n = noise(x, Math.floor(y / 6));
      g.fillStyle =
        t.cells[i] === Material.Wood
          ? '#8a553a'
          : green
            ? meadow
              ? '#70982c'
              : rim[3]
            : top
              ? scorch[i]
                ? '#683634'
                : '#a46846'
              : n < 0.5
                ? '#553544'
                : '#452939';
      for (let z = 1; z <= (t.cells[i] === Material.Wood ? 3 : 9); z++)
        g.fillRect(x - Math.round(z * 0.75), y - z, 2, 1);
    }
  }
  g.restore();
}
