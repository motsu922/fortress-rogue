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

test('三角陣をオートのまま引き直せる。中断では消費せず、離したときだけ発射する', async ({ page }) => {
  await home(page);
  await launch(page);
  await page.locator('#go').tap();
  const bow = page.locator('#formation');
  await expect(bow).toContainText('引いて撃つ');
  const pull = async () => {
    await page.mouse.move(635, 225);
    await page.mouse.down();
    await page.mouse.move(555, 235, { steps: 3 });
    await expect(bow).toContainText('強さ');
    await expect(page.locator('#message')).toContainText('範囲内');
  };
  await pull();
  await page.mouse.move(633, 225);
  await page.mouse.up();
  await expect(bow).toContainText('引いて撃つ');
  await pull();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await page.getByRole('button', { name: '続ける' }).tap();
  await expect(bow).toContainText('引いて撃つ');
  await pull();
  await page.mouse.up();
  await expect(bow).toContainText('あと');
  await expect(page.locator('#mode')).toHaveText('AUTO');
  await page.locator('#pause').tap();
  await page.getByRole('button', { name: 'ホームへ' }).tap();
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
