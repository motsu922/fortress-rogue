import { expect, test } from '@playwright/test';
import type Phaser from 'phaser';
import type { BattleScene } from '../src/ui/BattleScene';
import type { TerrainPainter } from '../src/rendering/terrainRenderer';

type GameWindow = typeof window & { __game: Phaser.Game; __battleScene: BattleScene };

for (const maximum of [false, true]) {
  test('昼の草原での地形破壊とドット絵の風車・省電力' + (maximum ? '強' : '標準'), async ({ page }) => {
    await page.addInitScript((powerSaveMax) => {
      localStorage.setItem(
        'fortress-rogue.settings.v1',
        JSON.stringify({
          quality: 'high',
          powerSave: true,
          powerSaveMax,
          bgm: false,
          sfx: false,
          shake: true,
        }),
      );
      localStorage.setItem(
        'fortress-rogue.save.v1',
        JSON.stringify({
          version: 1,
          starRule: 2,
          units: [{ uid: 'u0', tank: 'storm', stars: 3, xp: 0, skills: {} }],
          team: [{ unit: 'u0', tank: 'storm' }],
          tutorial: { battle: true },
          story: { stars: { '1-1': 1 } },
        }),
      );
    }, maximum);
    await page.goto('/');
    await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Title'));
    await page.evaluate(() => {
      const g = (window as GameWindow).__game;
      g.scene.stop('Title');
      g.scene.start('Battle', {
        config: {
          mode: 'vsAi',
          story: { stageId: '1-1' },
          team: [{ tankId: 'storm', pilotId: null }],
          enemies: [{ tankId: 'goblin_archer' }, { tankId: 'goblin_archer' }],
          allyControl: 'all',
          difficulty: 'easy',
          formation: '1',
          enemyCount: 2,
          stageId: 'meadow',
          seed: 42,
        },
      });
    });
    await page.waitForFunction(() => (window as GameWindow).__battleScene?.isPlayerTurn);
    const backdrop = page.locator('#bg');
    await expect(backdrop).toBeVisible();
    await expect(page.locator('#meadow3d,#landscape3d')).toHaveCount(0);
    const active = await page.evaluate(() => Boolean((window as GameWindow).__battleScene['stageEffects']));
    expect(active).toBe(!maximum);
    if (!maximum) {
      // カメラを止めたまま背景の羽根が動くことを確認。
      await page.waitForTimeout(2400);
      const crop = () =>
        backdrop.evaluate((el) =>
          (el as HTMLCanvasElement)
            .getContext('2d')!
            .getImageData(410, 55, 96, 96)
            .data.reduce((n, v, i) => n + v * (i % 13), 0),
        );
      const start = await crop();
      await expect.poll(crop).not.toBe(start);
    }
    const solid = await page.evaluate(() => {
      const s = (window as GameWindow).__battleScene;
      const n = s.battle.terrain.countSolid();
      const cam = s.cameras.main;
      cam.shakeEffect.reset();
      s.data.set('shakeStarts', 0);
      cam.on('camerashakestart', () => s.data.set('shakeStarts', s.data.get('shakeStarts') + 1));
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
    // 発射の1回だけ。近距離で反動が残る状態からの弱点命中も検査。
    const impact = await page.evaluate(() => {
      const s = (window as GameWindow).__battleScene;
      const cam = s.cameras.main;
      const starts = s.data.get('shakeStarts');
      const active = cam.shakeEffect.isRunning;
      cam.shake(120, .005);
      const t = s.battle.tanks[1];
      s['handleEvent']({ type: 'damage', sourceId: 0, unitId: t.id, tick: s.battle.tick,
        amount: 30, hpAfter: t.hp - 30, hitType: 'weak', x: t.x, y: t.y });
      return [starts, active, cam.shakeEffect.isRunning, s.data.get('shakeStarts')];
    });
    expect(impact).toEqual([1, false, false, 2]);
    if (!maximum) {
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
    await page.evaluate(() => {
      (window as GameWindow).__game.scene.stop('Battle');
    });
    await page.waitForFunction(() => !(window as GameWindow).__game.scene.isActive('Battle'));
  });
}
