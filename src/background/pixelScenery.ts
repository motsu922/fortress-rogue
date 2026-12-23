import type { BackgroundThemeId } from '../data/stages';

export function sceneryTheme(theme: BackgroundThemeId) {
  switch (theme) {
    case 'dayMeadow':
    case 'sunsetCanyon':
    case 'twilightHighland':
    case 'skyRuins':
      return theme;
    default:
      return undefined;
  }
}
export type SceneryTheme = NonNullable<ReturnType<typeof sceneryTheme>>;

// 原画の山や城は固定。日差し、星、滝の位置はレイヤー内のドット座標。
export function sceneryOffset(stage: string, theme: SceneryTheme, far: boolean) {
  if (far) {
    if (theme === 'twilightHighland') return { x: stage === 'terraces' ? -130 : -36, y: 58 };
    if (theme === 'skyRuins') return { x: 160, y: 78 };
    if (theme === 'sunsetCanyon') return { x: stage === 'fortress' ? 66 : stage === 'bridge' ? 107 : 175, y: 0 };
  } else {
    if (theme === 'twilightHighland') return { x: stage === 'terraces' ? 104 : -59, y: 0 };
    if (theme === 'sunsetCanyon') return { x: stage === 'bridge' ? 12 : stage === 'fortress' ? 94 : -58, y: 0 };
    if (theme === 'dayMeadow') return { x: stage === 'riverside' ? 87 : stage === 'hills' ? -99 : 0, y: 0 };
  }
  return { x: 0, y: 0 };
}

export function animateScenery(
  g: CanvasRenderingContext2D,
  theme: SceneryTheme,
  far: boolean,
  x: number,
  y: number,
  step: number,
) {
  g.save();
  g.translate(x, y);
  const time = step * 0.1;
  const shine = (u: number, v: number, r: number, color: string, level: number) => {
    g.globalAlpha = level;
    g.fillStyle = color;
    for (let j = 1; j <= 4; j++) {
      const size = Math.round((j * r) / 4);
      g.beginPath();
      g.arc(u, v, size, 0, Math.PI * 2);
      g.fill();
    }
  };
  const fall = (u: number, v: number, w: number, h: number) => {
    for (let i = 0; i < Math.floor(w * 0.65); i++) {
      const p = (i * 19 + step * (2 + (i % 3))) % (h - 4);
      g.fillStyle = i % 3 ? '#f0fcff' : '#62bdff';
      g.globalAlpha = 0.3 + 0.18 * Math.sin(i + time * 3);
      g.fillRect(u + ((i * 7) % w), v + p, 1, 3 + (i % 3));
    }
  };
  if (theme === 'sunsetCanyon' && far) {
    shine(198, 217, 80, '#ffdc65', 0.062 + 0.012 * Math.sin(time));
    fall(462, 254, 14, 38);
    fall(435, 310, 13, 24);
    // 逆光の鳥。影は遠景側だけに描く。
    for (let i = 0; i < 4; i++) {
      const u = 610 - ((step + 28 * i) % 600);
      const v = Math.round(148 + 14 * Math.sin(time * 0.5 + i) + 5 * i);
      const dy = Math.round(2 * Math.sin(time * 4 + i));
      g.globalAlpha = 0.65;
      g.fillStyle = '#7e3544';
      for (let j = -3; j <= 3; j++) g.fillRect(u + j, v + Math.round((Math.abs(j) * dy) / 3), 1, 1);
    }
  } else if (theme === 'twilightHighland') {
    if (far) {
      shine(541, 87, 77, '#ced8ff', 0.046);
      for (let i = 0; i < 30; i++) {
        const u = (i * 163 + 45) % 620,
          v = (i * 53 + 19) % 199;
        const a = Math.sin(i * 9 + time * 1.8);
        g.globalAlpha = 0.45 + 0.4 * a;
        g.fillStyle = '#e1faff';
        g.fillRect(u, v, 1, 1);
        if (a > 0.9) {
          g.fillRect(u - 1, v, 3, 1);
          g.fillRect(u, v - 1, 1, 3);
        }
      }
    } else {
      for (const [u, v] of [
        [62, 32],
        [431, 12],
        [443, 69],
        [54, 137],
        [432, 131],
        [325, 132],
      ]) {
        shine(u, v, 14, '#49ecff', 0.092 + 0.066 * Math.cos(time * 2 + u));
        g.globalAlpha = 0.48;
        g.fillStyle = '#ddffff';
        g.fillRect(u - 1, v - Math.round(4 * Math.sin(time * 2 + u)), 2, 2);
      }
    }
  } else if (theme === 'skyRuins') {
    if (far) {
      shine(40, 31, 85, '#fff7c5', 0.065);
      fall(175, 197, 7, 38);
      fall(91, 196, 10, 39);
      const a = time * 0.32;
      shine(Math.round(450 + 45 * Math.cos(a)), Math.round(140 + 45 * Math.sin(a)), 6, '#fffaca', 0.17);
    } else {
      fall(257, 80, 22, 55);
      fall(737, 100, 23, 46);
      for (const [u, v] of [
        [257, 80],
        [738, 99],
      ]) {
        for (let j = 0; j < 9; j++) {
          g.globalAlpha = 0.55;
          g.fillStyle = '#ffffff';
          g.fillRect(u + ((j * 13) % 23), v + Math.round(Math.sin(time * 4 + j) * 2), 2, 1);
        }
      }
    }
  }
  g.restore();
}
