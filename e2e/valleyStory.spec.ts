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

test('ストーリーの会話→編成→途中離脱→見下ろしで勝利→次も見下ろしだけ', async ({page}) => {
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
  await expect(page.locator('#place')).toHaveText(/^残り \d+\/\d+体$/);
  await expect(page.locator('.member b')).toHaveText(['ミント','アルト','ノエル']);
  await expect(page.locator('.member small')).toHaveText(['Lv.1','Lv.1','Lv.1']);
  const initial = await read(page);
  await page.locator('#go').tap();
  await expect(page.locator('.command .order small')).toHaveText(['跳ね矢','拡散矢','突き飛ばし','誓いの盾','癒しの光','聖光']);
  await page.locator('#pause').tap();
  await expect(page.getByText('パッシブ【かばう】Lv1')).toBeVisible();
  await page.getByRole('button',{ name:'編成に戻る' }).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  expect(await read(page)).toEqual(initial);
  await tap(page,'Select','sortie');
  await page.locator('#go').tap();
  // 中ボスが出るので（DECISIONS 730）、技もおまかせで使って★3を取る。
  await page.locator('#mode').tap();
  await page.waitForFunction(()=> (window as GameWindow).__game.scene.isActive('Result'));
  expect(await page.evaluate(()=>(window as GameWindow).__result?.story.stars)).toBe(3);
  const after = await read(page);
  expect(after?.story?.stars['1-1']).toBe(3);
  expect(after?.units.every(u=>u.xp>0)).toBe(true);
  expect(after?.battlesWon).toBe(1);
  await go('Result');
  await tap(page,'Select','sortie');
  await expect(page.locator('#valley-trial')).toHaveCount(1);
  expect(await page.evaluate(()=>!!(window as GameWindow).__game.scene.getScene('Battle'))).toBe(false);
  expect((await read(page))?.gems).toBe(after?.gems);
  expect(errors).toEqual([]);
});

async function startWithReserves(page:Page) {
  await page.addInitScript(()=>{
    const ids=['storm','guardian','medic','shino','vulcan','glen','setsuna','firework_maker','phantom','dragonblood','olga','marionetta','star_princess'];
    const units=ids.map((tank,i)=>({tank,uid:'u'+(i+1),xp:0,stars:3,skills:{}}));
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({version:1,units,team:units.slice(0,3).map(u=>({unit:u.uid,tank:u.tank,pilot:null})),xpRule:2,
      gearRule:2,gear:[{id:'w_sword',uid:'g1',lv:1,q:1,opts:[]}],materials:{book_l:2}}));
  });
  await page.goto('/');
  await page.waitForFunction(()=>(window as GameWindow).__game?.scene.isActive('Title'));
  await page.evaluate(()=>(window as GameWindow).__game.scene.getScene('Title').scene.start('Story',{chapter:1}) && true);
  await tap(page,'Story','stage-1-1');
  await tap(page,'Story','story-go');
  await tap(page,'Story','dialogue-skip');
  await tap(page,'Select','sortie');
  await expect(page.locator('#go')).toBeVisible();
  await expect(page.locator('#bench')).toBeHidden();
}
test('縦持ちの出撃ボタンは小さい端末でも戦場の中央に収まる',async({page})=>{
  await startWithReserves(page);
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('#world.vertical')).toBeVisible();
    const go=await page.locator('#go').boundingBox();
    const field=await page.locator('#field').boundingBox();
    expect(Math.abs(go!.x+go!.width/2-width/2)).toBeLessThan(2);
    expect(go!.y).toBeGreaterThanOrEqual(field!.y);
    expect(go!.y+go!.height).toBeLessThanOrEqual(field!.y+field!.height);
    if(width===390) await page.screenshot({path:'e2e/screenshots/portrait-ready.png'});
  }
});

test('縦持ちの小画面で交代しても編成に戻れば保存されない', async ({page})=>{
  await startWithReserves(page);
  const original=await read(page);
  await page.setViewportSize({width:375,height:667});
  await expect(page.locator('#world.vertical')).toBeVisible();
  await page.locator('#go').tap();
  await page.locator('.relay').nth(1).tap();
  await page.locator('#bench [data-unit=glen]').tap();
  await expect(page.locator('.command .member b').nth(1)).toHaveText('グレン');
  await page.locator('.command .member').first().tap();
  await expect(page.locator('#picker')).toBeVisible();
  await page.locator('#picker .choice').first().tap();
  await page.screenshot({path:'e2e/screenshots/portrait-compact.png'});
  const field=await page.locator('#field').boundingBox();
  const command=await page.locator('#command').boundingBox();
  const reserve=await page.locator('#bench [data-unit=guardian]').boundingBox();
  expect(field!.y+field!.height).toBeLessThanOrEqual(command!.y+1);
  expect(reserve!.y+reserve!.height).toBeLessThanOrEqual(667);
  await page.locator('#pause').tap();
  await page.screenshot({path:'e2e/screenshots/portrait-pause.png'});
  await page.getByRole('button',{ name:'編成に戻る' }).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  expect((await read(page))?.team).toEqual(original?.team);
});

test('ストーリー縦持ちで戦闘を続けながら控えと即時交代できる', async ({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page);
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('#world.vertical')).toBeVisible();
  await page.locator('#go').tap();
  await page.waitForTimeout(650);
  await page.screenshot({path:'e2e/screenshots/portrait-story.png'});
  await page.locator('#bench button[data-unit=shino]').tap();
  await page.locator('.relay').first().tap();
  await expect(page.locator('.command .member b').first()).toHaveText('シノ');
  await expect(page.locator('.command .order small').nth(1)).toHaveText('煙幕・紅月一閃');
  await expect(page.locator('#bench [data-unit=storm]')).toBeVisible();
  await expect(page.locator('#bench [data-unit=shino]')).toBeHidden();
  const source=page.locator('#bench [data-unit=vulcan]');
  const target=page.locator('.command').nth(1);
  await source.dragTo(target);
  await expect(target.locator('.member b')).toHaveText('ルミナ');
  await page.locator('#mode').tap();
  await page.waitForTimeout(600);
  await page.screenshot({path:'e2e/screenshots/portrait-relay.png'});
  await page.setViewportSize({width:844,height:390});
  await expect(page.locator('#bench')).toBeHidden();
  await expect(page.locator('.command .member b').first()).toHaveText('シノ');
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Result'),undefined,{timeout:150000});
  const after=await read(page);
  expect(after?.team[0].tank).toBe('shino');
  expect(after?.team[1].tank).toBe('vulcan');
  expect(after?.units.find(u=>u.tank==='shino')?.xp).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('縦の連戦で育成と装備をその場で反映し、次の戦場へ自動で進む',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page);
  const first=await read(page);
  await page.setViewportSize({width:390,height:844});
  const el=(s:string)=>page.locator(s);
  await el('#go').tap();
  await el('#mode').tap();
  const chain=el('[data-tab=chain]');
  await chain.tap();
  await expect(chain).toHaveText('連戦 OFF');
  await chain.tap();
  await expect(chain).toHaveText('連戦 ON');
  await el('[data-tab=upgrade]').tap();
  await el('.relay').nth(1).tap();
  await el('[data-book=book_l]').tap();
  await expect(el('.member[data-hero=guardian] small')).not.toHaveText('Lv.1');
  await expect(el('.camp strong')).toContainText('アルト');
  await el('.camp-skills button').first().tap();
  await expect(el('.camp-skills button').first()).toContainText('Lv.2');
  await page.screenshot({path:'e2e/screenshots/portrait-upgrade.png'});
  await el('[data-tab=gear]').tap();
  await el('[data-part=armor]').tap();
  await expect(el('.camp-items')).toContainText('防具');
  await el('[data-part=weapon]').tap();
  await el('[data-gear=g1]').tap();
  await expect(el('[data-gear=g1]')).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:'e2e/screenshots/portrait-gear.png'});
  const upgraded=await read(page);
  expect(upgraded?.team[1].weapon).toBe('g1');
  expect(upgraded?.materials.book_l).toBe(1);
  expect(upgraded?.units.find(u=>u.tank==='guardian')?.xp).toBeGreaterThan(0);
  await expect(el('#world.started[data-stage="1-2"]')).toBeVisible({timeout:155000});
  await expect(el('[data-gear=g1]')).toHaveAttribute('aria-pressed','true');
  await expect(el('#stage-clear')).toContainText('コイン');
  await page.screenshot({path:'e2e/screenshots/portrait-chain.png'});
  await el('#pause').tap();
  await page.getByRole('button',{name:'マップに戻る'}).tap();
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Story'));
  const done=await read(page);
  expect(done?.battlesWon).toBe((first?.battlesWon??0)+1);
  expect(done!.coins).toBeGreaterThan(first!.coins);
  expect(done?.team[1].weapon).toBe('g1');
  expect(errors).toEqual([]);
});
