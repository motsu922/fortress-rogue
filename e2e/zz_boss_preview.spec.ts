// 使い捨て：章ボスの大技を数コマずつ撮る（claude/boss-shots 用）
import { test } from '@playwright/test';

const LIST: [string, string, string][] = [
  ['2-6', 'hydra', 'venom'], ['3-6', 'dragon', 'amethyst'], ['4-6', 'golem', 'shatter'],
  ['5-6', 'cyclops', 'quake'], ['6-6', 'dragon', 'amethyst'], ['7-6', 'hydra', 'venom'], ['8-6', 'abyss_summoner', 'eclipse'],
  ['9-6', 'abyss_summoner', 'eclipse'], ['10-6', 'dragonblood_giant', 'quake'], ['11-6', 'dragonblood_hydra', 'venom'], ['12-6', 'dragon', 'amethyst'],
];
test.use({ video: { mode: 'on', size: { width: 1280, height: 720 } } });

for (const [stage, tankId] of LIST) test('boss ' + stage, async ({ page }) => {
  type App = { __game: Phaser.Game; __battleScene: import('../src/ui/BattleScene').BattleScene };
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'high', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
      version: 1, starRule: 2, units: [{ uid: 'u0', tank: 'storm', stars: 3, xp: 0, skills: {} }, { uid: 'u1', tank: 'medic', stars: 3, xp: 0, skills: {} }, { uid: 'u2', tank: 'vulcan', stars: 3, xp: 0, skills: {} }],
      team: [{ unit: 'u0', tank: 'storm' }, { unit: 'u1', tank: 'medic' }, { unit: 'u2', tank: 'vulcan' }], tutorial: { battle: true }, story: { stars: { '1-5': 1 } },
    }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as App).__game?.scene.isActive('Title'));
  await page.evaluate(([id, boss]) => {
    const g = (window as unknown as App).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', story: { stageId: id }, team: [{ tankId: 'storm', pilotId: null }, { tankId: 'medic', pilotId: null }, { tankId: 'vulcan', pilotId: null }],
      enemies: [{ tankId: boss }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'lair', seed: 12 } });
  }, [stage, tankId]);
  await page.waitForFunction(() => (window as unknown as App).__battleScene?.isPlayerTurn, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const b = (window as unknown as App).__battleScene.battle;
    // 飛ばした手番の表示（番の札など）が後から出ないよう、大技の直前までの出来事は捨てる
    for (let i = 0; i < 20000 && !b.bossStrike; i++) {
      b.drainEvents();
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    if (!b.bossStrike) throw Error('大技未発動');
  });
  for (let k = 0; k < 4; k++) {
    await page.screenshot({ path: `shots/boss/${stage}_${k + 1}.png` });
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(2500);
  await page.close();
  await page.video()?.saveAs(`shots/boss/${stage}.webm`);
});
