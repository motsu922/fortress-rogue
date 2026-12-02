/**
 * ステージの配置を戦闘ごとに少し変える（毎回同じにならないように）。
 * 戦闘の種から決まるので、同じ戦闘（同じ種）なら同じ配置になる（決定論的・リプレイ可）。
 *
 * 変えるもの：地表の起伏（はじめ向けは小さく）・浮島の位置と数・えぐれの位置・岩柱の高さ・出撃位置・左右反転。
 * 変えないもの：谷（奈落）と、その近くの地面（橋が埋まったり浮いたりしないように）・岩の屋根とそれを支える岩柱の位置。
 */
import { Rng } from '../core/rng';
import type { StageDef } from '../data/stages';

/** 折れ線の地表の高さ（x での y） */
function profileY(profile: [number, number][], x: number): number {
  if (x <= profile[0][0]) return profile[0][1];
  for (let i = 1; i < profile.length; i++) {
    const [x1, y1] = profile[i];
    if (x <= x1) {
      const [x0, y0] = profile[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / Math.max(1, x1 - x0);
    }
  }
  return profile[profile.length - 1][1];
}

/** 左右反転 */
export function mirrorStage(st: StageDef): StageDef {
  const W = st.width;
  return {
    ...st,
    profile: st.profile?.map(([x, y]) => [W - x, y] as [number, number]).reverse(),
    gaps: st.gaps.map((g) => ({ x: W - g.x - g.w, w: g.w })),
    islands: st.islands.map((i) => ({ ...i, x: W - i.x - i.w })),
    slabs: st.slabs?.map((s) => ({ ...s, x: W - s.x - s.w })),
    pillars: st.pillars?.map((p) => ({ ...p, x: W - p.x - p.w })),
    caves: st.caves?.map((c) => ({ ...c, x: W - c.x })),
    // 出撃位置も反転（プレイヤーは反対側の端から。どちらの陣地も一度は味わえる）
    spawns: st.spawns.map((x) => W - x),
  };
}

export function varyStage(st: StageDef, seed: number): StageDef {
  if (st.fixedLayout) return st;
  const rng = new Rng((Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(st.terrainSeed, 0x85ebca6b) ^ 0x5eed) >>> 0);
  const easy = st.tier === 'easy';
  const W = st.width;
  // 谷・木の橋の近く（地面の高さを変えない所）
  const keep = (x: number) =>
    st.gaps.some((g) => g.w < W * 0.1 + 40 && g.x > 40 && g.x + g.w < W - 40 && x > g.x - 60 && x < g.x + g.w + 60) ||
    (st.slabs ?? []).some((s) => s.material === 'wood' && x > s.x - 50 && x < s.x + s.w + 50);

  // 地表の起伏：端以外の点を上下に（はじめ向けは小さく）、少し横にも
  const amp = easy ? 4 : 18;
  const profile = st.profile?.map(([x, y], i, arr): [number, number] => {
    if (i === 0 || i === arr.length - 1 || keep(x)) return [x, y];
    const nx = x + rng.int(-14, 14);
    return [Math.max(arr[i - 1][0] + 4, Math.min(arr[i + 1][0] - 4, nx)), y + rng.int(-amp, amp)];
  });
  const ground = (x: number) => (profile ? profileY(profile, x) : st.surfaceBase);

  // 浮島：位置を揺らし、谷の中（落ちた時の足場）以外はときどき消す。通常のステージはたまに1つ増える
  const inGap = (x: number, w = 0) => st.gaps.some((g) => x + w > g.x && x < g.x + g.w);
  const islands: StageDef['islands'] = [];
  for (const isl of st.islands) {
    if (!inGap(isl.x, isl.w) && rng.next() < 0.2) continue;
    const dx = inGap(isl.x, isl.w) ? rng.int(-8, 8) : rng.int(-50, 50);
    const x = Math.max(20, Math.min(W - 20 - isl.w, isl.x + dx));
    let y = isl.y + rng.int(-28, 28);
    // 地面に埋まらないように（下に40以上の隙間）
    if (!inGap(x, isl.w)) y = Math.min(y, Math.min(ground(x), ground(x + isl.w)) - 40 - isl.h);
    islands.push({ ...isl, x, y: Math.max(60, y) });
  }
  if (!easy && rng.next() < 0.5) {
    const w = rng.int(40, 56);
    const x = rng.int(220, W - 220 - w);
    if (!inGap(x, w)) islands.push({ x, y: Math.max(80, Math.min(ground(x), ground(x + w)) - rng.int(90, 160)), w, h: rng.int(10, 12) });
  }

  // 岩柱：屋根を支えていない柱は高さを少し変える
  const pillars = st.pillars?.map((p) => {
    const roof = (st.slabs ?? []).some((s) => s.material === 'rock' && Math.abs(s.y - p.top) < 4 && p.x + p.w > s.x && p.x < s.x + s.w);
    return roof ? p : { ...p, top: p.top + rng.int(-14, 10) };
  });
  // えぐれ：少し動かす
  const caves = st.caves?.map((c) => ({ ...c, x: c.x + rng.int(-16, 16), y: c.y + rng.int(-6, 6) }));
  // 出撃位置：前後に（谷には置かない）
  const spawns = st.spawns.map((x) => {
    const nx = Math.max(60, Math.min(W - 60, x + rng.int(-40, 40)));
    return inGap(nx - 10, 20) ? x : nx;
  });

  const varied: StageDef = { ...st, profile, islands, pillars, caves, spawns };
  // 左右反転（向きが決まっているステージ以外）
  return !st.fixedSide && rng.next() < 0.5 ? mirrorStage(varied) : varied;
}
