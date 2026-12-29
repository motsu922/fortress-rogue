import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import { destinations, visit } from './adventure';

test.use({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
type App=typeof window & { __game:Phaser.Game };
async function press(page:Page,key:string,name:string) {
  const xy=await page.waitForFunction(({key,name})=>{
    const g=(window as App).__game, sc=g.scene.getScene(key), o=sc.children.getByName(name) as Phaser.GameObjects.Container;
    if(!o || !sc.sys.isActive()) return;
    const r=g.canvas.getBoundingClientRect(), view=sc.cameras.main.worldView;
    return [r.left+(o.x-view.x)*r.width/view.width, r.top+(o.y-view.y)*r.height/view.height];
  },{key,name});
  const [x,y]=(await xy.jsonValue())!;
  await page.touchscreen.tap(x,y);
}

test('横向き起動・名前・物語・冒険の解放条件・小画面',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?nameSetup');
  await page.locator('#nickname').fill('ミント');
  await page.locator('#player-name button[type=submit]').tap();
  const world=page.locator('#world.journey');
  await expect(world).toHaveAttribute('data-stage','1-1');
  await expect(page.locator('#bench')).toBeHidden();
  await expect(page.locator('#go')).toBeVisible();
  const go=await page.locator('#go').boundingBox();
  expect(Math.abs(go!.x+go!.width/2-422)).toBeLessThan(1);
  await page.screenshot({path:'e2e/screenshots/adventure-landscape.png'});
  await page.getByText('物語を読む',{exact:true}).tap();
  await page.waitForFunction(()=>(window as App).__game.scene.isActive('Story'));
  await page.waitForTimeout(500);
  await page.touchscreen.tap(230,165);
  await page.touchscreen.tap(230,165);
  await page.touchscreen.tap(230,165);
  await page.evaluate(()=>{
    const sc=(window as App).__game.scene.getScene('Story');
    if(sc.sys.isActive()) (sc.children.getByName('dialogue') as Phaser.GameObjects.Container)?.getByName('dialogue-skip')?.emit('pointerdown');
  });
  const panel=await destinations(page);
  await expect(panel.locator('[data-tab]')).toHaveCount(6);
  await expect(panel.locator('[data-tab=life]')).toHaveCount(0);
  await expect(panel.locator('[data-scene]')).toHaveCount(12);
  await page.waitForTimeout(600);
  await expect(panel).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(panel.locator('#bench')).toHaveCSS('opacity','1');
  await expect(panel.locator('#bench')).toHaveCSS('background-image',/rgba\(.*0\.\d+\)/);
  await page.screenshot({path:'e2e/screenshots/adventure-drawer.png'});
  await page.touchscreen.tap(201,171);
  await expect(panel).toBeHidden();
  await expect(page.locator('#go')).toBeVisible();
  await destinations(page);
  await panel.locator('[data-scene=Gacha]').tap();
  await expect(panel.locator('.journey-note')).toContainText('1-5');
  await panel.locator('[data-tab=arena]').tap();
  await expect(panel.locator('.arena-lock')).toContainText('闘技場');
  for(const [width,height] of [[667,375],[568,320],[932,430]]){
    await page.setViewportSize({width,height});
    await expect(panel.locator('.fold')).toBeInViewport({ratio:1});
    await expect(panel.locator('[data-tab=gear]')).toBeInViewport({ratio:1});
    await expect.poll(()=>panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  await panel.locator('.fold').tap();
  await expect(page.locator('#go')).toBeVisible();
  expect(errors).toEqual([]);
});

test('出撃後に交代・育成・装備・闘技場とメールを開き、戦闘を再開できる',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const units=['storm','guardian','medic','shino','glen','setsuna'].map((tank,i)=>({tank,uid:'u'+i,stars:3,xp:0,skills:{}}));
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({version:1,units,team:units.slice(0,3).map(u=>({unit:u.uid,tank:u.tank,pilot:null})),
      story:{stars:{'5-6':1}},xpRule:2,gearRule:2,gear:[{id:'w_sword',uid:'g1',lv:1,q:1,opts:[]}],materials:{book_l:2}}));
  });
  await page.goto('/?pvp=memory');
  await page.locator('#go').tap();
  const menu=page.getByRole('button',{name:'冒険メニューを開く'});
  await expect(menu).toBeVisible();
  await expect(menu.locator('svg')).toBeVisible();
  await expect(menu.locator('span')).toBeHidden();
  await expect(page.locator('#read-story')).toBeHidden();
  await expect(page.locator('#place')).toHaveCSS('font-size','26px');
  expect(await page.locator('#stage').evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
  await expect(page.locator('#command .order')).toHaveCount(6);
  await page.waitForTimeout(650);
  await page.screenshot({path:'e2e/screenshots/adventure-battle.png'});
  await page.locator('#command .all').tap();
  await expect(page.locator('#picker')).toBeVisible();
  await menu.tap();
  const drawer=page.locator('#adventure-drawer');
  await expect(drawer).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden();
  const timer=page.locator('#meter span');
  const before=await timer.textContent();
  await expect.poll(()=>timer.textContent()).not.toBe(before);
  await expect(drawer).toBeVisible();
  await page.screenshot({path:'e2e/screenshots/adventure-live.png'});
  await drawer.locator('.fold').tap();
  await expect(page.locator('#picker')).toBeHidden();
  await expect(page.locator('#command')).toBeVisible();
  await page.locator('#pause').tap();
  await expect(page.getByRole('button',{name:'冒険を開く'})).toBeInViewport({ratio:1});
  await page.screenshot({path:'e2e/screenshots/adventure-pause.png'});
  await page.locator('.pause-help summary').tap();
  for(const [width,height] of [[568,320],[932,430],[844,390]]){
    await page.setViewportSize({width,height});
    await expect.poll(()=>page.locator('#panel footer').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return Math.min(r.top,r.left,innerHeight-r.bottom,innerWidth-r.right);
    })).toBeGreaterThan(1);
  }
  await page.getByRole('button',{name:'冒険を開く'}).tap();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#adventure-drawer')).toBeVisible();
  await page.locator('.return-field').tap();
  await expect(page.locator('#command')).toBeVisible();
  const panel=await destinations(page);
  await panel.locator('[data-tab=party]').tap();
  await panel.locator('.lineup button').first().tap();
  await panel.locator('[data-unit=shino]').tap();
  await expect(panel.locator('.lineup b').first()).toContainText('シノ');
  await page.screenshot({path:'e2e/screenshots/adventure-party.png'});
  await panel.locator('[data-unit=glen]').dragTo(panel.locator('.lineup button').nth(1));
  await expect(panel.locator('.lineup b').nth(1)).toContainText('グレン');
  await panel.locator('[data-tab=upgrade]').tap();
  await panel.locator('.growth-train').tap();
  await panel.locator('[data-book=book_l]').tap();
  await expect(panel.locator('.lineup b').first()).not.toHaveText('シノ Lv.1');
  await panel.locator('.growth-back').tap();
  await expect(panel.locator('.growth-level')).toContainText('シノ');
  await page.screenshot({path:'e2e/screenshots/adventure-growth.png'});
  await panel.locator('[data-info=iai]').tap();
  await expect(panel.locator('.growth-next')).toContainText('次 Lv2');
  await panel.locator('.growth-back').tap();
  await panel.locator('.lineup button').nth(1).tap();
  await expect(panel.locator('.growth-level')).toContainText('グレン');
  await panel.locator('.lineup button').first().tap();
  await panel.locator('[data-tab=gear]').tap();
  await panel.locator('[data-gear=g1]').tap();
  await expect(panel.locator('[data-gear=g1]')).toHaveAttribute('aria-pressed','true');
  await panel.locator('[data-tab=arena]').tap();
  await expect(panel.locator('[data-challenge]')).toHaveCount(3);
  await expect.poll(()=>panel.locator('.arena-faces img').evaluateAll(images=>
    images.filter(img=>(img as HTMLImageElement).naturalWidth>0).length)).toBe(9);
  await page.screenshot({path:'e2e/screenshots/adventure-arena.png'});
  await visit(page,'Mail');
  await press(page,'Mail','inbox-back');
  await expect(page.locator('#world.journey.started')).toBeVisible();
  await expect(page.locator('.member b').first()).toHaveText('シノ');
  await expect(page.locator('#adventure-drawer')).toBeHidden();
  await expect(page.locator('#field')).toHaveCSS('width','844px');
  await page.screenshot({path:'e2e/screenshots/adventure-resumed.png'});
  expect(errors).toEqual([]);
});

test('縦のキャラ強化でも名前は説明、＋は強化。書・振り直し・覚醒の消費を分ける',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const units=['storm','guardian','medic'].map((tank,i)=>({tank,uid:'u'+i,stars:3,xp:0,skills:{}}));
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({version:1,units,team:units.map(u=>({unit:u.uid,tank:u.tank,pilot:null})),
      xpRule:2,starRule:2,souls:{storm:10},materials:{book_l:6,book_s:2,book_m:1}}));
  });
  await page.goto('/');
  await expect(page.locator('#go')).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('#world.vertical')).toBeVisible();
  await page.locator('[data-tab=upgrade]').tap();
  const grow=page.locator('.growth');
  const back=()=>grow.locator('.growth-back').tap();
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fortress-rogue.save.v1')!));
  await grow.locator('.growth-train').tap();
  await expect(grow.locator('.growth-book img')).toHaveCount(3);
  await grow.locator('.growth-book img').evaluateAll(icons=>Promise.all(icons.map(img=>(img as HTMLImageElement).decode())));
  await page.screenshot({path:'e2e/screenshots/portrait-books.png'});
  await grow.locator('.growth-book').last().getByText('6冊使う').tap();
  await expect.poll(async()=>Number((await save()).materials.book_l??0)).toBe(0);
  await expect(grow.locator('.growth-stats')).toContainText('スキルポイント +5');
  await page.screenshot({path:'e2e/screenshots/portrait-book-result.png'});
  await back();
  const info=grow.locator('[data-info=normal]');
  await expect(info).toContainText('Lv5で解放');
  await info.tap();
  await expect(grow).toContainText('次 Lv2');
  await page.screenshot({path:'e2e/screenshots/portrait-skill.png'});
  await back();
  await expect(info.locator('.growth-pips')).toHaveText('Lv1');
  for(let i=0;i<4;i++) await grow.locator('[data-skill=normal]').tap();
  await expect(info).toContainText('発動中');
  await expect(grow.locator('[data-skill=normal]')).toBeDisabled();
  await grow.locator('[data-info=passive]').tap();
  await expect(grow).toContainText('Lv2');
  await back();
  await grow.locator('[data-skill=passive]').tap();
  await expect(grow.locator('.passive .growth-pips')).toHaveText('Lv2');
  await expect(grow.locator('[data-skill=passive]')).toBeDisabled();
  await page.locator('#go').tap();
  await page.screenshot({path:'e2e/screenshots/portrait-growth.png'});
  await grow.locator('.growth-reset').tap();
  await grow.locator('.growth-confirm').tap();
  await expect(grow.locator('.passive .growth-pips')).toHaveText('Lv1');
  await grow.locator('.growth-fuse').tap();
  const souls=(await save()).souls.storm;
  await grow.locator('.growth-confirm').tap();
  await expect.poll(async()=>(await save()).souls.storm).toBeLessThan(souls);
  for(const [width,height] of [[320,568],[430,932]]) {
    await page.setViewportSize({width,height});
    await expect.poll(()=>grow.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});
