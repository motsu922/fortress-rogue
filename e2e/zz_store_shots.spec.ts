import { test } from '@playwright/test';
import type { Page } from '@playwright/test';

// App Store 用の画像を撮るだけ（使い捨て。本番のテストではない）
const SAVE = {
  version: 1, coins: 48200, gems: 2350, starRule: 2, gearRule: 2, nextUid: 20, nextGearUid: 20,
  units: [
    { uid: 'u1', tank: 'seraph_knight', xp: 26000, stars: 7, skills: { normal: 4 } },
    { uid: 'u2', tank: 'star_princess', xp: 22000, stars: 6, skills: { normal: 3 } },
    { uid: 'u3', tank: 'storm_dragoon', xp: 22000, stars: 6, skills: { normal: 3 } },
    { uid: 'u4', tank: 'guardian', xp: 9000, stars: 4, skills: {} },
    { uid: 'u5', tank: 'storm', xp: 9000, stars: 4, skills: {} },
    { uid: 'u6', tank: 'vulcan', xp: 12000, stars: 4, skills: {} },
    { uid: 'u7', tank: 'medic', xp: 8000, stars: 3, skills: {} },
    { uid: 'u8', tank: 'frost_witch', xp: 9000, stars: 5, skills: {} },
    { uid: 'u9', tank: 'shadow_hunter', xp: 7000, stars: 4, skills: {} },
    { uid: 'u10', tank: 'cat_blades', xp: 5000, stars: 4, skills: {} },
    { uid: 'u11', tank: 'anemone', xp: 6000, stars: 4, skills: {} },
    { uid: 'u12', tank: 'phantom', xp: 3000, stars: 3, skills: {} },
  ],
  tanks: { seraph_knight: 1, star_princess: 1, storm_dragoon: 1, guardian: 1, storm: 1, vulcan: 1, medic: 1, frost_witch: 1, shadow_hunter: 1, cat_blades: 1, anemone: 1, phantom: 1 },
  team: [
    { tank: 'seraph_knight', unit: 'u1', gear: 'g1', weapon: 'g2', armor: 'g3', pilot: 'hal' },
    { tank: 'star_princess', unit: 'u2', gear: 'g4' },
    { tank: 'storm_dragoon', unit: 'u3', gear: 'g7' },
  ],
  gear: [
    { uid: 'g1', id: 'hal', lv: 4, q: 0.7, plus: 5, opts: [{ k: 'atk', q: 0.6 }, { k: 'spd', q: 0.4 }, { k: 'boss', q: 0.8 }] },
    { uid: 'g2', id: 'w_sword', lv: 3, q: 0.6, plus: 4, opts: [{ k: 'hp', q: 0.6 }, { k: 'def', q: 0.4 }] },
    { uid: 'g3', id: 'a_leather', lv: 3, q: 0.7, plus: 3, opts: [{ k: 'def', q: 0.6 }, { k: 'hp', q: 0.5 }] },
    { uid: 'g4', id: 'mina', lv: 4, q: 0.9, plus: 7, opts: [{ k: 'hp', q: 0.5 }, { k: 'c_guard', q: 0.6 }, { k: 'near', q: 0.2 }] },
    { uid: 'g5', id: 'gou', lv: 1, q: 0.2, opts: [] },
    { uid: 'g6', id: 'kaze', lv: 2, q: 0.5, plus: 1, opts: [{ k: 'move', q: 0.5 }] },
    { uid: 'g7', id: 'l_monocle', lv: 5, q: 0.5, plus: 3, opts: [{ k: 'weak', q: 0.5 }, { k: 'far', q: 0.5 }] },
    { uid: 'g8', id: 'sora', lv: 3, q: 0.5, opts: [{ k: 'dot', q: 0.5 }, { k: 'blast', q: 0.5 }] },
  ],
  pilots: { hal: 1 },
  materials: { book_s: 18, book_m: 7, book_l: 3, stone: 60, gem: 4 },
  tutorial: { battle: 2, levelup: 2, team: 2, equip: 2, enhance: 2, gacha: 2 },
  story: { stars: Object.fromEntries(['1-1','1-2','1-3','1-4','1-5','1-6','2-1','2-2','2-3','2-4','2-5','2-6','3-1','3-2','3-3','3-4','3-5'].map((k) => [k, 3])) },
  totalPulls: 40, battlesWon: 25,
};

test.use({ viewport: { width: 956, height: 440 }, deviceScaleFactor: 3 });

async function boot(page: Page, query = '') {
  await page.addInitScript((s) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'high', bgm: false, sfx: false, powerMode: 'charge', powerSave: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(s));
  }, SAVE);
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as any).__game?.scene.isActive('Title'), null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
}
const shot = async (page: Page, n: string, wait = 600) => { await page.waitForTimeout(wait); await page.screenshot({ path: `e2e/screenshots/store-${n}.png` }); };
async function go(page: Page, name: string, data: object = {}) {
  await page.evaluate(([n, d]) => { const g = (window as any).__game; const act = g.scene.getScenes(true).filter((s: any) => s.sys.settings.key !== 'Hud')[0]; act.scene.start(n, d); }, [name, data] as const);
  await page.waitForFunction((n) => (window as any).__game.scene.isActive(n), name);
}

test('store: menus', async ({ page }) => {
  test.setTimeout(240_000);
  await boot(page);
  await shot(page, 'title', 800);
  // 課金：本番と同じく「ストアの課金が差し込まれた」状態にする（テスト版の注意書きを出さない）
  await page.evaluate(async () => { const m = await import('/src/platform/monetize.ts'); m.setMonetizeProvider({ name: 'shot', rewardedAd: async () => false, purchase: async () => false }); });
  await go(page, 'Shop', { tab: 'gems' });
  await shot(page, 'shop', 1500);
  await go(page, 'Select', { mode: 'vsAi' });
  await page.waitForTimeout(800);
  await shot(page, 'team');
  await page.evaluate(() => (window as any).__game.scene.getScene('Select').openHero('u1', 'grow'));
  await shot(page, 'upgrade', 900);
  await page.evaluate(() => (window as any).__game.scene.getScene('Select').openHero('u1', 'info'));
  await shot(page, 'hero-info', 900);
  await page.evaluate(() => (window as any).__game.scene.getScene('Select').openEquip('accessory'));
  await shot(page, 'equip', 900);
  // 召喚（結果は決めて渡す。保存データは変えない）
  const R = (id: string, rarity: string, isNew = false) => ({ banner: 'tank', id, rarity, isNew, limitBreak: null, refund: 0, pity: false });
  await go(page, 'Summon', { results: [R('flower_fairy', 'SSR', true), R('frost_witch', 'SR'), R('storm', 'R'), R('guardian', 'R'), R('quick_gunner', 'SR', true), R('medic', 'R'), R('porter', 'R', true), R('vulcan', 'R'), R('gambler', 'R', true), R('marionetta', 'SSR', true)], back: { scene: 'Title' } });
  for (let i = 0; i < 12; i++) await shot(page, `summon-${String(i).padStart(2, '0')}`, 900);
  const box = (await page.locator('#game canvas').boundingBox())!;
  for (let i = 0; i < 14; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45); await shot(page, `summon-tap-${String(i).padStart(2, '0')}`, 1300); }
});

test('store: story', async ({ page }) => {
  test.setTimeout(200_000);
  await boot(page);
  await go(page, 'Story', { chapter: 3 });
  await shot(page, 'story-map', 1500);
  await page.evaluate(async () => { const { STORY_STAGES } = await import('/src/data/story.ts'); (window as any).__game.scene.getScene('Story').go(STORY_STAGES.find((s: any) => s.id === '3-6')); });
  await shot(page, 'story-talk-0', 1800);
  const box = (await page.locator('#game canvas').boundingBox())!;
  for (let i = 1; i <= 5; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.5); await shot(page, `story-talk-${i}`, 1600); }
});

async function startStoryBattle(page: Page, id: string) {
  await page.evaluate(async (sid) => {
    const { save } = await import('/src/meta/store.ts');
    save.story = save.story ?? { stars: {} }; save.story.stars[sid] = 1;
  }, id);
  await go(page, 'Story', { chapter: Number(id[0]) });
  await page.waitForTimeout(800);
  await page.evaluate(async (sid) => { const { STORY_STAGES } = await import('/src/data/story.ts'); (window as any).__game.scene.getScene('Story').go(STORY_STAGES.find((s: any) => s.id === sid)); }, id);
  await page.waitForFunction(() => (window as any).__game.scene.isActive('Select'));
  await page.waitForTimeout(800);
  await page.evaluate(() => (window as any).__game.scene.getScene('Select').start());
  await page.waitForFunction(() => (window as any).__battleScene?.battle && (window as any).__battleScene.sys.isActive(), null, { timeout: 60_000 });
}

async function freezeOn(page: Page, kind: 'boss' | 'link') {
  await page.evaluate((k) => {
    const w = window as any; w.__frozen = false; w.__freeze = false;
    const hook = () => {
      const b = w.__battleScene?.battle; if (!b || b.__hooked) return; b.__hooked = true;
      const orig = b.emit.bind(b);
      b.emit = (e: any) => {
        if (!w.__freeze) {
          let hit = false, delay = 260;
          if (k === 'link' && e.type === 'link') hit = true;
          if (k === 'boss' && e.type === 'turnStart') {
            const t = b.tanks.find((x: any) => x.id === e.unitId);
            const big = Math.max(...b.tanks.filter((x: any) => x.team === 1).map((x: any) => x.maxHp));
            if (t && t.team === 1 && t.maxHp >= big) { hit = true; delay = 1600; }
          }
          if (hit) { w.__freeze = true; setTimeout(() => { w.__game.loop.sleep(); w.__frozen = true; }, delay); }
        }
        return orig(e);
      };
    };
    setInterval(hook, 200); hook();
  }, kind);
}
async function grabFrozen(page: Page, name: string, n: number, gap = 3000) {
  for (let k = 0; k < n; k++) {
    try { await page.waitForFunction(() => (window as any).__frozen, null, { timeout: 80_000 }); } catch { break; }
    await page.screenshot({ path: `e2e/screenshots/store-${name}-${k}.png` });
    await page.evaluate((g) => { const w = window as any; w.__frozen = false; w.__game.loop.wake(); setTimeout(() => (w.__freeze = false), g); }, gap);
  }
}

test('store: boss', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page, '?auto=1');
  await startStoryBattle(page, '3-6');
  await freezeOn(page, 'boss');
  await grabFrozen(page, 'boss', 4, 500);
});

test('store: aim', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page);
  await startStoryBattle(page, '2-3');
  await page.waitForFunction(() => (window as any).__battleScene.isPlayerTurn, null, { timeout: 120_000 });
  await shot(page, 'aim-turn', 800);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const cx = box.x + box.width * 0.5, cy = box.y + box.height * 0.45;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - box.width * 0.08, cy + box.height * 0.14, { steps: 12 });
  await shot(page, 'aim-a', 600);
  await page.mouse.move(cx - box.width * 0.12, cy + box.height * 0.10, { steps: 6 });
  await shot(page, 'aim-b', 600);
  await page.mouse.up();
  for (let i = 0; i < 6; i++) await shot(page, `fire-${i}`, 400);
});

test('store: chain', async ({ page }) => {
  test.setTimeout(300_000);
  await boot(page, '?auto=1');
  await startStoryBattle(page, '2-3');
  for (let i = 0; i < 10; i++) await shot(page, `auto-${String(i).padStart(2, '0')}`, 3500);
  await freezeOn(page, 'link');
  await grabFrozen(page, 'chain', 5);
});
