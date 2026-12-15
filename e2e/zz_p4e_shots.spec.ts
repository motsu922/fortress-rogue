import { test } from '@playwright/test';
import type { Page } from '@playwright/test';

// 使い捨て：第四部の新しい敵が戦闘でどう見えるかを撮る（本番のテストではない）
const SAVE = {
  version: 1, coins: 1000, gems: 100, starRule: 2, gearRule: 2, nextUid: 10, nextGearUid: 1,
  units: [
    { uid: 'u1', tank: 'crimson_sword', xp: 26000, stars: 6, skills: {} },
    { uid: 'u2', tank: 'elf_archer', xp: 26000, stars: 6, skills: {} },
    { uid: 'u3', tank: 'dragonblood', xp: 26000, stars: 6, skills: {} },
  ],
  tanks: { crimson_sword: 1, elf_archer: 1, dragonblood: 1 },
  team: [{ tank: 'crimson_sword', unit: 'u1' }, { tank: 'elf_archer', unit: 'u2' }, { tank: 'dragonblood', unit: 'u3' }],
  gear: [], pilots: {}, materials: {},
  tutorial: { battle: 2, levelup: 2, team: 2, equip: 2, enhance: 2, gacha: 2 },
  story: { stars: {} },
};
test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });

async function go(page: Page, name: string, data: object = {}) {
  await page.evaluate(([n, d]) => { const g = (window as any).__game; const act = g.scene.getScenes(true).filter((s: any) => s.sys.settings.key !== 'Hud')[0]; act.scene.start(n, d); }, [name, data] as const);
  await page.waitForFunction((n) => (window as any).__game.scene.isActive(n), name);
}

for (const sid of ['10-1', '10-6', '11-1', '11-4', '12-1']) {
  test(`p4 enemies ${sid}`, async ({ page }) => {
    test.setTimeout(200_000);
    await page.addInitScript((s) => {
      localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'high', bgm: false, sfx: false, powerMode: 'charge', powerSave: false }));
      localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(s));
    }, SAVE);
    await page.goto('/?auto=1');
    await page.waitForFunction(() => (window as any).__game?.scene.isActive('Title'), null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.evaluate(async (id) => { const { save } = await import('/src/meta/store.ts'); save.story = save.story ?? { stars: {} }; save.story.stars[id] = 1; }, sid);
    await go(page, 'Story', { chapter: Number(sid.split('-')[0]) });
    await page.waitForTimeout(800);
    await page.evaluate(async (id) => { const { STORY_STAGES } = await import('/src/data/story.ts'); (window as any).__game.scene.getScene('Story').go(STORY_STAGES.find((s: any) => s.id === id)); }, sid);
    await page.waitForFunction(() => (window as any).__game.scene.isActive('Select'));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `e2e/screenshots/p4e-${sid}-0select.png` });
    await page.evaluate(() => (window as any).__game.scene.getScene('Select').start());
    await page.waitForFunction(() => (window as any).__battleScene?.battle && (window as any).__battleScene.sys.isActive(), null, { timeout: 60_000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `e2e/screenshots/p4e-${sid}-1start.png` });
    // 敵の陣地を写す：カメラを敵の真ん中へ寄せて止める
    await page.evaluate(() => {
      const s = (window as any).__battleScene; const foes = s.battle.tanks.filter((t: any) => t.team === 1 && t.alive);
      const xs = foes.map((t: any) => t.x); const ys = foes.map((t: any) => t.y);
      const cam = s.cameras.main; cam.stopFollow?.(); cam.setZoom(Math.max(cam.zoom, 2.2));
      cam.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 - 20);
      (window as any).__game.loop.sleep();
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => { const w = window as any; w.__game.loop.wake(); const s = w.__battleScene; const cam = s.cameras.main; const foes = s.battle.tanks.filter((t: any) => t.team === 1 && t.alive); const xs = foes.map((t: any) => t.x); const ys = foes.map((t: any) => t.y); cam.stopFollow?.(); cam.setZoom(Math.max(cam.zoom, 2.2)); cam.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2 - 20); });
    await page.waitForTimeout(120);
    await page.screenshot({ path: `e2e/screenshots/p4e-${sid}-2foes.png` });
  });
}
