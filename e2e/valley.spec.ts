import { test, expect, type Page } from '@playwright/test';
import type Phaser from 'phaser';

type GameWindow = typeof window & { __game?: Phaser.Game };
test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

async function home(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Title'));
  await expect(page.locator('#valley-trial')).toHaveCount(0);
}

const launch = (page: Page) => page.touchscreen.tap(266, 255);
const save = (page: Page) => page.evaluate(() => localStorage.getItem('fortress-rogue.save.v1'));

test('オート中も手動中も通常攻撃を引いて調整でき、指戻し・中断で照準を解除する', async ({ page }) => {
  await home(page);
  await launch(page);
  await page.locator('#go').tap();
  const gauge = page.locator('#message.drawing');
  await page.mouse.move(617,202);
  await page.mouse.down();
  await page.mouse.move(529,202,{ steps:3 });
  await expect(gauge).toContainText('シノ');
  await page.mouse.up();
  await expect(gauge).toHaveCount(0);
  await expect(page.locator('#mode')).toHaveText('AUTO');
  for (const name of ['シノ','ミント','ルミナ']) {
    await page.getByRole('button',{ name:name+'を操作' }).tap();
    await expect(page.locator('#attack')).toBeVisible();
    await expect(page.locator('.member.selected')).toHaveAccessibleName(name+'を操作');
    const b = (await page.locator('#attack').boundingBox())!;
    const x = b.x+b.width/2, y = b.y+b.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x-44,y,{ steps:3 });
    await expect(gauge).toContainText(name);
    await expect(gauge).toContainText('強さ 34%');
    await page.mouse.move(x-142,y);
    await expect(gauge).toContainText('強さ 100%');
    if (name==='シノ') {
      await page.mouse.move(x-2,y);
      await expect(gauge).toHaveCount(0);
    }
    if (name==='ミント') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.mouse.up();
    if (name==='ミント') await page.getByRole('button',{ name:'続ける' }).tap();
    await expect(gauge).toHaveCount(0);
  }
  await page.locator('#pause').tap();
  await page.getByRole('button',{ name:'ホームへ' }).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
});

test('ホームから見下ろし版を試遊し、手動操作・再開・終了後に本編を操作できる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await home(page);
  const before = await save(page);
  await launch(page);
  await expect(page.locator('#world.valley #go')).toBeVisible();
  expect(await page.evaluate(() => (window as GameWindow).__game?.isPaused)).toBe(true);
  await page.locator('#trial-back').tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  await launch(page);
  await page.locator('#go').tap();
  await page.getByRole('button', { name: 'シノを操作' }).tap();
  await expect(page.locator('#stick')).toBeVisible();
  await expect(page.locator('#left')).toBeHidden();
  await page.locator('#attack').tap();
  await page.locator('#mode').tap();
  await expect(page.locator('#stick')).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.getByRole('button', { name: '続ける' }).tap();
  await page.locator('#pause').tap();
  await page.getByRole('button', { name: 'ホームへ' }).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  expect(await save(page)).toEqual(before);
  await page.touchscreen.tap(585, 87);
  await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Story'));
  expect(errors).toEqual([]);
});

test('試遊の素材が読めなくてもホームに戻り、再挑戦できる', async ({ page }) => {
  await home(page);
  await page.route('**/sprites/manifest.json', route => route.abort(), { times: 1 });
  await launch(page);
  await expect(page.locator('#valley-trial #loading')).toContainText('読み込めませんでした');
  await page.locator('#trial-back').tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  await launch(page);
  await expect(page.locator('#go')).toBeVisible();
  await page.locator('#trial-back').tap();
});
