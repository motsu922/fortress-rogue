import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import type { BattleScene } from '../src/ui/BattleScene';
import type { TerrainPainter } from '../src/rendering/terrainRenderer';

type GameWindow = typeof window & { __game: Phaser.Game; __battleScene: BattleScene };

for (const maximum of [false, true]) {
  test('昼の草原での地形破壊と3D背景の解放・省電力' + (maximum ? '強' : '標準'), async ({ page }) => {
    await page.addInitScript((powerSaveMax) => {
      localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({
        quality: 'high', powerSave: true, powerSaveMax, bgm: false, sfx: false, shake: false,
      }));
      localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
        version: 1, starRule: 2, units: [{ uid: 'u0', tank: 'storm', stars: 3, xp: 0, skills: {} }],
        team: [{ unit: 'u0', tank: 'storm' }], tutorial: { battle: true }, story: { stars: { '1-1': 1 } },
      }));
    }, maximum);
    await page.goto('/');
    await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Title'));
    await page.evaluate(() => {
      const g = (window as GameWindow).__game;
      g.scene.stop('Title');
      g.scene.start('Battle', { config: {
        mode: 'vsAi', story: { stageId: '1-1' }, team: [{ tankId: 'storm', pilotId: null }],
        enemies: [{ tankId: 'goblin_archer' }, { tankId: 'goblin_archer' }], allyControl: 'all',
        difficulty: 'easy', formation: '1', enemyCount: 2, stageId: 'meadow', seed: 42,
      } });
    });
    await page.waitForFunction(() => (window as GameWindow).__battleScene?.isPlayerTurn);
    const backdrop = page.locator('#meadow3d');
    if (!maximum) await expect(backdrop).toBeVisible();
    const solid = await page.evaluate(() => {
      const s = (window as GameWindow).__battleScene;
      const n = s.battle.terrain.countSolid();
      s.beginHeldAim();
      s.aimSet(18);
      s.battle.apply({ type: 'power', power: 40 });
      s.fireAimed();
      return n;
    });
    await page.waitForFunction((n) => {
      const t = (window as GameWindow).__battleScene.battle.terrain;
      return !t.dirty && t.countSolid() < n;
    }, solid);
    if (maximum) await expect(backdrop).toHaveCount(0);
    else {
      const matches = await page.evaluate(() => {
        const s = (window as GameWindow).__battleScene;
        const painter = (s as unknown as { painter: TerrainPainter }).painter;
        const { width: w, height: h } = painter.canvas;
        const read = () => painter.canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
        const before = read();
        painter.paint({ x: 0, y: 0, w, h });
        const after = read();
        return before.every((v, i) => v === after[i]);
      });
      expect(matches).toBe(true);
    }
    await page.evaluate(() => { (window as GameWindow).__game.scene.stop('Battle'); });
    await expect(backdrop).toHaveCount(0);
  });
}
