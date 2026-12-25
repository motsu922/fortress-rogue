import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { SaveData } from '../src/meta/collection';

type GameWindow = typeof window & { __game: Phaser.Game; __result?: { story:{stars:number}; result:string } };
test.use({ viewport:{ width:844, height:390 }, isMobile:true, hasTouch:true });

async function tap(page: Page, key: string, name: string) {
  const params = { key, name };
  const p = await page.waitForFunction(({key,name}) => {
    const game = (window as GameWindow).__game;
    if (game.isPaused || !game.scene.isActive(key)) return;
    const scene = game.scene.getScene(key);
    const find = (list: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.GameObject | undefined => {
      for (const obj of list) {
        if (obj.name===name) return obj;
        if ('list' in obj) {
          const child = find((obj as Phaser.GameObjects.Container).list);
          if (child) return child;
        }
      }
    };
    const button = find(scene.children.list) as Phaser.GameObjects.Container | undefined;
    if (!button) return;
    const m = button.getWorldTransformMatrix();
    const b = game.canvas.getBoundingClientRect();
    const view = scene.cameras.main.worldView;
    return [b.left+(m.tx-view.x)*b.width/view.width, b.top+(m.ty-view.y)*b.height/view.height];
  }, params, {timeout:12000});
  const [x,y] = (await p.jsonValue())!;
  await page.waitForTimeout(450);
  await page.touchscreen.tap(x,y);
}

const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1') ?? 'null') as SaveData | null);

test('ストーリーの会話→編成→途中離脱→見下ろしで勝利→同じセーブからターン制', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(()=>(window as GameWindow).__game?.scene.isActive('Title'));
  const go = async (from: string) => {
    await page.evaluate(key=>{
      (window as GameWindow).__game.scene.getScene(key).scene.start('Story',{chapter:1});
    },from);
    await tap(page,'Story','stage-1-1');
    await tap(page,'Story','story-go');
  };
  await go('Title');
  await tap(page,'Story','dialogue-skip');
  await tap(page,'Select','sortie');
  await expect(page.locator('#place')).toContainText('1-1');
  await expect(page.locator('.member b')).toHaveText(['ミント','アルト','ノエル']);
  await expect(page.locator('.member small')).toHaveText(['Lv.1','Lv.1','Lv.1']);
  const initial = await read(page);
  await page.locator('#go').tap();
  await page.getByRole('button',{ name:'アルトを操作' }).tap();
  await expect(page.locator('#attack small')).toHaveText('特攻');
  await expect(page.locator('#skill2 small')).toHaveText('突き飛ばし');
  await expect(page.locator('#skill small')).toHaveText('誓いの盾');
  const meter=(await page.locator('#meter').boundingBox())!;
  expect(meter.x+meter.width).toBeLessThan((await page.locator('#jump').boundingBox())!.x);
  await page.locator('#pause').tap();
  await expect(page.getByText('パッシブ【かばう】Lv1')).toBeVisible();
  await page.getByRole('button',{ name:'編成に戻る' }).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  expect(await read(page)).toEqual(initial);
  await tap(page,'Select','sortie');
  await page.locator('#go').tap();
  await page.waitForFunction(()=> (window as GameWindow).__game.scene.isActive('Result'));
  expect(await page.evaluate(()=>(window as GameWindow).__result?.story.stars)).toBe(3);
  const after = await read(page);
  expect(after?.story?.stars['1-1']).toBe(3);
  expect(after?.units.every(u=>u.xp>0)).toBe(true);
  expect(after?.battlesWon).toBe(1);
  await go('Result');
  await tap(page,'Select','classic-sortie');
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Battle'));
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  expect((await read(page))?.gems).toBe(after?.gems);
  expect(errors).toEqual([]);
});
