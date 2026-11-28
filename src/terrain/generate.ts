import { Rng } from '../core/rng';
import type { StageDef } from '../data/stages';
import { ValueNoise1D, ValueNoise2D } from './noise';
import { Material, Terrain } from './terrain';

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** ステージ定義とシードから決定論的に地形を生成する */
export function generateTerrain(stage: StageDef, seed = stage.terrainSeed): Terrain {
  const rng = new Rng(seed);
  const W = stage.width;
  const H = stage.height;
  const t = new Terrain(W, H);
  const surf = new ValueNoise1D(rng);
  const under = new ValueNoise1D(rng);
  const grassN = new ValueNoise1D(rng);
  const rock = new ValueNoise2D(rng);
  const inGap = (x: number) => stage.gaps.some((g) => x >= g.x && x < g.x + g.w);
  // 各列から最も近い陸地端までの距離
  const edgeDist = new Float32Array(W);
  let last = -1e9;
  for (let x = 0; x < W; x++) {
    if (inGap(x)) last = x;
    edgeDist[x] = x - last;
  }
  last = 1e9;
  for (let x = W - 1; x >= 0; x--) {
    if (inGap(x)) last = x;
    edgeDist[x] = Math.min(edgeDist[x], last - x);
  }
  const profileAt = (x: number): number => {
    const p = stage.profile;
    if (!p || p.length === 0) return stage.surfaceBase;
    if (x <= p[0][0]) return p[0][1];
    for (let i = 1; i < p.length; i++) {
      if (x <= p[i][0]) {
        const [x0, y0] = p[i - 1];
        const [x1, y1] = p[i];
        const t = (x - x0) / Math.max(1, x1 - x0);
        const k = t * t * (3 - 2 * t); // 折れ点をなめらかに
        return y0 + (y1 - y0) * k;
      }
    }
    return p[p.length - 1][1];
  };
  for (let x = 0; x < W; x++) {
    if (inGap(x)) continue;
    const top = Math.round(profileAt(x) + surf.fbm(x / stage.surfaceScale, 3) * stage.surfaceAmp);
    const taper = Math.sqrt(smoothstep(0, stage.edgeTaper, edgeDist[x]));
    const thick =
      (stage.thicknessMin + (stage.thicknessMax - stage.thicknessMin) * (0.5 + 0.5 * under.fbm(x / 60, 3))) * taper;
    const bottom = Math.min(H - 1, Math.round(top + Math.max(6, thick)));
    const grassDepth = 3 + Math.round((grassN.sample(x / 9) + 1) * 1.2);
    for (let y = Math.max(0, top); y <= bottom; y++) {
      const depth = y - top;
      let m: number = Material.Dirt;
      if (depth < grassDepth) m = Material.Grass;
      else {
        const r = rock.sample(x / 22, y / 14);
        const deepBias = smoothstep(10, 70, depth) * 0.25;
        if (r + deepBias > 1 - stage.rockDensity * 0.9) m = Material.Rock;
        else if (bottom - y < 4) m = Material.Rock;
      }
      t.set(x, y, m);
    }
  }
  for (const is of stage.islands) {
    const cx = is.x + is.w / 2;
    for (let x = is.x; x < is.x + is.w; x++) {
      const nx = (x - cx) / (is.w / 2);
      const depth = Math.round(is.h * Math.sqrt(Math.max(0, 1 - nx * nx)) * (0.8 + 0.2 * (under.sample(x / 7) + 1)));
      const top = Math.round(is.y + Math.abs(nx) * 3 + surf.sample(x / 11) * 1.5);
      for (let y = top; y <= top + Math.max(2, depth); y++) {
        const d = y - top;
        t.set(x, y, d < 3 ? Material.Grass : d > depth - 3 ? Material.Rock : Material.Dirt);
      }
    }
  }
  // 岩柱：上端から地面まで
  for (const pl of stage.pillars ?? []) {
    for (let x = pl.x; x < pl.x + pl.w; x++) {
      const g = t.firstSolidBelow(x, pl.top + 1);
      const end = g < 0 ? Math.min(H - 1, pl.top + 60) : g;
      for (let y = pl.top; y < end; y++) t.set(x, y, Material.Rock);
    }
  }
  // 板状構造物（橋・屋根）
  for (const sl of stage.slabs ?? []) {
    for (let x = sl.x; x < sl.x + sl.w; x++) {
      for (let y = sl.y; y < sl.y + sl.h; y++) {
        let m: number = sl.material === 'wood' ? Material.Wood : sl.material === 'rock' ? Material.Rock : Material.Dirt;
        if (sl.material === 'dirt' && y - sl.y < 2) m = Material.Grass;
        t.set(x, y, m);
      }
    }
  }
  // 洞窟・えぐれ（板・柱は残す）
  for (const c of stage.caves ?? []) {
    for (let y = Math.floor(c.y - c.ry); y <= Math.ceil(c.y + c.ry); y++)
      for (let x = Math.floor(c.x - c.rx); x <= Math.ceil(c.x + c.rx); x++) {
        const dx = (x + 0.5 - c.x) / c.rx;
        const dy = (y + 0.5 - c.y) / c.ry;
        if (dx * dx + dy * dy > 1) continue;
        const m = t.get(x, y);
        if (m === Material.Wood) continue;
        t.set(x, y, Material.Empty);
      }
  }
  t.dirty = null;
  return t;
}
