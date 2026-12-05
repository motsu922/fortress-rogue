import { describe, expect, it } from 'vitest';
import { Battle, PERCH } from '../src/core/battle';
import type { UnitSetup } from '../src/core/types';

const units = (): UnitSetup[] => [
  { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
  { tankId: 'guardian', team: 0, controller: 'ai', name: 'B' },
  { tankId: 'medic', team: 0, controller: 'ai', name: 'C' },
  { tankId: 'hydra', team: 1, controller: 'ai', name: 'H' },
  { tankId: 'skeleton_warrior', team: 1, controller: 'ai', name: 'S' },
  { tankId: 'wisp', team: 1, controller: 'ai', name: 'W' },
];

describe('大ボス（DECISIONS 255）', () => {
  it('大ボスを倒すと、ほかの敵が残っていてもその時点で勝ち', () => {
    const b = new Battle({ seed: 5, stageId: 'lair', mode: 'vsAi', units: units(), atb: true });
    const h = b.tanks.find((t) => t.defId === 'hydra')!;
    h.hp = 0;
    h.alive = false;
    (b as unknown as { checkEnd(): boolean }).checkEnd();
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
    expect(b.tanks.filter((t) => t.team === 1 && t.alive).length).toBeGreaterThan(0);
  });

  it('ボスのいない戦いは今までどおり全滅で決着（雑魚が1体でも残れば続く）', () => {
    const list = units().filter((u) => u.tankId !== 'hydra');
    const b = new Battle({ seed: 5, stageId: 'lair', mode: 'vsAi', units: list, atb: true });
    const e = b.tanks.find((t) => t.team === 1)!;
    e.alive = false;
    expect((b as unknown as { checkEnd(): boolean }).checkEnd()).toBe(false);
  });

  it('ヒュドラの頭の上に浮島があり、味方の側に跳んで登れる浮島の階段がある', () => {
    for (const seed of [1, 5, 9, 13]) {
      const b = new Battle({ seed, stageId: 'lair', mode: 'vsAi', units: units(), atb: true });
      const h = b.tanks.find((t) => t.defId === 'hydra')!;
      const hb = b.defOf(h).hitbox;
      const top = Math.round(h.y - hb.h - 28);
      // 頭の上（体には重ならない）
      expect(b.terrain.isSolid(Math.round(h.x), top)).toBe(true);
      expect(b.terrain.isSolid(Math.round(h.x), top - 2)).toBe(false);
      // 階段：味方の側に、上の浮島から下へ一段ずつ（段差は跳べる高さ）
      const side = b.tanks.filter((t) => t.team === 0).reduce((a, t) => a + t.x, 0) / 3 < h.x ? -1 : 1;
      const topW = hb.w + 50;
      let prev = top;
      let n = 0;
      for (let i = 1; i <= 12; i++) {
        const cx = Math.round(h.x + side * (topW / 2 + PERCH.stepW / 2 + 6 + (i - 1) * PERCH.gap));
        let y = -1;
        for (let yy = prev + 6; yy < prev + 40; yy++) if (b.terrain.isSolid(cx, yy)) { y = yy; break; }
        if (y < 0) break;
        expect(y - prev).toBeLessThanOrEqual(PERCH.maxRise + 8);
        prev = y;
        n++;
      }
      expect(n, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      // いちばん下の段から地面までも跳べる高さ
      const last = Math.round(h.x + side * (topW / 2 + PERCH.stepW / 2 + 6 + (n - 1) * PERCH.gap));
      let ground = prev + 9;
      while (!b.terrain.isSolid(last + side * PERCH.gap, ground)) ground++;
      expect(ground - prev).toBeLessThanOrEqual(36);
    }
  });

  it('ヒュドラの上の浮島は弾が通り抜け、爆発でも崩れない（キャラは乗れる）', () => {
    const b = new Battle({ seed: 5, stageId: 'lair', mode: 'vsAi', units: units(), atb: true });
    const h = b.tanks.find((t) => t.defId === 'hydra')!;
    const top = Math.round(h.y - b.defOf(h).hitbox.h - 28);
    const x = Math.round(h.x);
    expect(b.terrain.isSolid(x, top)).toBe(true);
    expect(b.terrain.blocksShot(x, top)).toBe(false);
    b.terrain.carve(x, top + 4, 40);
    expect(b.terrain.isSolid(x, top), 'after carve').toBe(true);
    // ふつうの地面は今までどおり弾が当たる
    const g = b.terrain.firstSolidBelow(x + 150, Math.round(h.y) - 20);
    expect(b.terrain.blocksShot(x + 150, g + 2), 'ground').toBe(true);
  });
});
