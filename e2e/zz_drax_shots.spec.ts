import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import type { Page } from '@playwright/test';

// 使い捨て：第四部のドラクスが戦闘でどう見えるかを撮る（本番のテストではない）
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

test('drax in battle', async ({ page }) => {
  test.setTimeout(400_000);
  await page.addInitScript((s) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'high', bgm: false, sfx: false, powerMode: 'charge', powerSave: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(s));
  }, SAVE);
  await page.goto('/?auto=1');
  await page.waitForFunction(() => (window as any).__game?.scene.isActive('Title'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  const sid = '11-5';
  await page.evaluate(async (id) => { const { save } = await import('/src/meta/store.ts'); save.story = save.story ?? { stars: {} }; save.story.stars[id] = 1; }, sid);
  await go(page, 'Story', { chapter: 11 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/drax-00-map.png' });
  await page.evaluate(async (id) => { const { STORY_STAGES } = await import('/src/data/story.ts'); (window as any).__game.scene.getScene('Story').go(STORY_STAGES.find((s: any) => s.id === id)); }, sid);
  await page.waitForFunction(() => (window as any).__game.scene.isActive('Select'));
  await page.waitForTimeout(800);
  await page.evaluate(() => (window as any).__game.scene.getScene('Select').start());
  await page.waitForFunction(() => (window as any).__battleScene?.battle && (window as any).__battleScene.sys.isActive(), null, { timeout: 60_000 });
  // ドラクスの手番が始まったら少し待って止める
  await page.evaluate(() => {
    const w = window as any; w.__frozen = false; w.__freeze = false; w.__draxTurns = 0;
    const hook = () => {
      const b = w.__battleScene?.battle; if (!b || b.__hooked) return; b.__hooked = true;
      const orig = b.emit.bind(b);
      b.emit = (e: any) => {
        if (!w.__freeze && e.type === 'turnStart') {
          const t = b.tanks.find((x: any) => x.id === e.unitId);
          if (t && t.defId === 'drax') { w.__freeze = true; w.__draxTurns++; setTimeout(() => { w.__game.loop.sleep(); w.__frozen = true; }, w.__draxTurns === 1 ? 1400 : 2600); }
        }
        return orig(e);
      };
    };
    setInterval(hook, 200); hook();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'e2e/screenshots/drax-01-start.png' });
  for (let k = 0; k < 3; k++) {
    try { await page.waitForFunction(() => (window as any).__frozen, null, { timeout: 120_000 }); } catch { break; }
    await page.screenshot({ path: `e2e/screenshots/drax-1${k}-turn.png` });
    const pos = await page.evaluate(() => {
      const s = (window as any).__battleScene; const t = s.battle.tanks.find((x: any) => x.defId === 'drax');
      const cam = s.cameras.main; return { x: t.x, y: t.y, alive: t.alive, sx: (t.x - cam.worldView.x) * cam.zoom, sy: (t.y - cam.worldView.y) * cam.zoom, zoom: cam.zoom };
    });
    writeFileSync(`e2e/screenshots/drax-1${k}-pos.json`, JSON.stringify(pos));
    await page.evaluate(() => { const w = window as any; w.__frozen = false; w.__game.loop.wake(); setTimeout(() => (w.__freeze = false), 4000); });
  }
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'e2e/screenshots/drax-20-later.png' });
});
