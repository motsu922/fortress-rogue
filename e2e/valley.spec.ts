import { destinations, visit } from './adventure';
import { test, expect, type Page } from '@playwright/test';
import type Phaser from 'phaser';

type GameWindow = typeof window & { __game?: Phaser.Game };
test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });

async function home(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Title'));
  await expect(page.locator('#journey-toggle')).toBeVisible();
}

const launch = async (page: Page) => {
  const panel=await destinations(page);
  await panel.getByText('風車の丘',{exact:true}).tap();
  await expect(page.locator('#trial-back')).toBeVisible();
};
const save = (page: Page) => page.evaluate(() => localStorage.getItem('fortress-rogue.save.v1'));

test('戦いはオート。作戦と技を札で指示でき、一時停止・次の戦闘でも作戦を覚えている', async ({ page }) => {
  await home(page);
  await launch(page);
  await expect(page.locator('#command')).toBeHidden();
  await page.locator('#go').tap();
  await expect(page.locator('.command')).toHaveCount(3);
  await expect(page.locator('#mode')).toHaveText('技 指示');
  // 作戦：1人だけ変える → 全員を変える
  await page.getByRole('button',{ name:'ミントの作戦　バランス' }).tap();
  await expect(page.locator('.choice')).toHaveCount(4);
  await page.getByRole('button',{ name:'作戦　守る', exact:true }).tap();
  await expect(page.locator('#picker')).toBeHidden();
  await expect(page.locator('.command .member em')).toHaveText(['バランス','守る','バランス']);
  await page.getByRole('button',{ name:'全員の作戦を選ぶ' }).tap();
  await page.getByRole('button',{ name:'作戦　遠くから', exact:true }).tap();
  await expect(page.locator('.command .member em')).toHaveText(['遠くから','遠くから','遠くから']);
  // 技：押すと指示（撃てるまで予約の印）、もう一度で取消。すぐ撃てたときは印が消えるので押し直す。長押しは説明だけ
  await expect(page.locator('.command .order.cool')).toHaveCount(0);
  const handle = (await page.locator('.command .order').last().elementHandle())!;
  const queued = () => handle.evaluate(e => e.classList.contains('queued'));
  // 反映は次の描画。待つ間に同じ技を押し直すとプレイヤーの予約を取り消してしまう。
  // エネルギーが足りてすぐ撃てたときは印が付かないので、使った後にもう一度押す。
  await expect(async () => {
    await handle.tap();
    await expect.poll(queued, { timeout: 2_500 }).toBe(true);
  }).toPass({ timeout: 40_000 });
  await handle.tap();
  await expect.poll(() => handle.evaluate(e => e.classList.contains('queued'))).toBe(false);
  const b = (await handle.boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await page.mouse.down();
  await expect(page.locator('#detail')).toBeVisible();
  await page.mouse.up();
  await expect(page.locator('#detail')).toBeHidden();
  expect(await handle.evaluate(e => e.classList.contains('queued'))).toBe(false);
  await page.locator('#mode').tap();
  await expect(page.locator('#mode')).toHaveText('技 おまかせ');
  await page.locator('#pause').tap();
  await page.getByRole('button',{ name:'冒険へ' }).tap();
  await launch(page);
  await page.locator('#go').tap();
  await expect(page.locator('.command .member em')).toHaveText(['遠くから','遠くから','遠くから']);
  await expect(page.locator('#mode')).toHaveText('技 おまかせ');
});

test('ホームから見下ろし版を試遊し、作戦の一覧・再開・終了後に本編を操作できる', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await home(page);
  const before = await save(page);
  await launch(page);
  await expect(page.locator('#world.valley #go')).toBeVisible();
  expect(await page.evaluate(() => (window as GameWindow).__game?.isPaused)).toBe(true);
  await page.locator('#trial-back').tap();
  await expect(page.locator('#journey-toggle')).toBeVisible();
  await launch(page);
  await page.locator('#go').tap();
  await page.locator('.member').first().tap();
  await expect(page.locator('#picker')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#picker')).toBeHidden();
  await page.getByRole('button', { name: '続ける' }).tap();
  await page.locator('#pause').tap();
  await page.getByRole('button', { name: '冒険へ' }).tap();
  await expect(page.locator('#journey-toggle')).toBeVisible();
  expect(await save(page)).toEqual(before);
  await visit(page,'Story');
  await page.waitForFunction(() => (window as GameWindow).__game?.scene.isActive('Story'));
  expect(errors).toEqual([]);
});

test('試遊の素材が読めなくてもホームに戻り、再挑戦できる', async ({ page }) => {
  await home(page);
  await page.route('**/sprites/manifest.json', route => route.abort(), { times: 1 });
  await launch(page);
  await expect(page.locator('#valley-trial #loading')).toContainText('読み込めませんでした');
  await page.locator('#trial-back').tap();
  await expect(page.locator('#journey-toggle')).toBeVisible();
  await launch(page);
  await expect(page.locator('#go')).toBeVisible();
  await page.locator('#trial-back').tap();
});

test('仲間をスワイプすると緊急回避し、続けては出せない。軽く押せば作戦が開く', async ({ page }) => {
  await home(page);
  await launch(page);
  await page.locator('#go').tap();
  const swipe = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx, y + dy); await page.mouse.up();
  };
  // 顔をはじく：作戦の一覧は開かず、2回目は待ち時間を知らせる
  // 開戦直後は札の初回描画を待ってから顔の座標を取る。
  const member = page.locator('.command .member').nth(1);
  await expect(member).toBeVisible();
  const box = (await member.boundingBox())!;
  const x = box.x + 30, y = box.y + 25;
  await swipe(x, y, -45, 0);
  await expect(page.locator('#picker')).toBeHidden();
  await swipe(x, y, 45, 0);
  await expect(page.locator('#message')).toContainText('回避は、あと');
  // 戦場の仲間をはじく。最後尾の仲間は、左のエネルギーの柱のすぐ右に立つ
  await expect(async () => {
    await swipe(125, 205, 40, -10);
    await swipe(125, 205, 40, -10);
    await expect(page.locator('#message')).toContainText('回避は、あと', { timeout: 300 });
  }).toPass({ timeout: 15_000 });
  await member.tap();
  await expect(page.locator('#picker')).toBeVisible();
});
