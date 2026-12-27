import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { SaveData } from '../src/meta/collection';

type GameWindow = typeof window & { __game: Phaser.Game; __result?: { result:string; arena:{ delta:number } } };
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


test('対戦：編成→VS→見下ろしのおまかせ対戦。あきらめると負け、最後まで戦うと結果どおりに増減', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror',e=>errors.push(e.message));
  // 対戦は5-6のクリアで開く
  await page.addInitScript(()=>{
    const key = 'fortress-rogue.save.v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({ version:1,story:{ stars:{ '1-1':3,'5-6':1 } } }));
  });
  await page.goto('/');
  await page.waitForFunction(()=>(window as GameWindow).__game?.scene.isActive('Title'));
  await page.evaluate(()=>{ (window as GameWindow).__game.scene.getScene('Title').scene.start('Arena'); });
  const fight = async () => {
    await tap(page,'Arena','arena-go-0');
    await tap(page,'Select','sortie');
    await expect(page.locator('#rivals .member')).toHaveCount(3);
    await expect(page.locator('#place')).toContainText(/残り \d+秒/);
  };
  await fight();
  // 指示の札も、おまかせの切り替えも出さない
  await expect(page.locator('.command')).toHaveCount(0);
  await expect(page.locator('#mode')).toBeHidden();
  if (process.env.SHOTS) for (let i=0;i<6;i++) { await page.waitForTimeout(2500); await page.screenshot({ path:process.env.SHOTS+'/duel-'+i+'.png' }); }
  await page.locator('#pause').tap();
  await page.getByRole('button',{ name:'あきらめる' }).tap();
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Result'));
  const lost = await read(page);
  expect(lost?.arena).toMatchObject({ points:0,wins:0,losses:1 });
  await page.evaluate(()=>{ (window as GameWindow).__game.scene.getScene('Result').scene.start('Arena'); });
  await fight();
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Result'),null,{ timeout:200_000 });
  if (process.env.SHOTS) { await page.waitForTimeout(2500); await page.screenshot({ path:process.env.SHOTS+'/duel-result.png' }); }
  const won = await page.evaluate(()=>(window as GameWindow).__result?.result==='victory');
  const after = await read(page);
  expect(after?.arena).toMatchObject(won ? { points:12,wins:1,losses:1 } : { points:0,wins:0,losses:2 });
  expect(errors).toEqual([]);
});
