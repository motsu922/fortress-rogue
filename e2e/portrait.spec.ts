import { expect, test, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import { visit } from './adventure';

test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
type App=typeof window & {__game: Phaser.Game};

// 段のカメラでワールド座標を画面に変換してタップ。イベントの直接発火は使わない。
async function locate(page:Page,key:string,name:string) {
  await page.waitForFunction(key=>(window as App).__game.scene.isActive(key),key,{timeout:15000});
  const findPoint=()=>page.evaluate(({key,name})=>{
    const game=(window as App).__game, scene=game.scene.getScene(key);
    if(!scene.sys.isActive()) return;
    const find=(list:Phaser.GameObjects.GameObject[]):Phaser.GameObjects.Container|undefined=>{
      for(const item of list){
        const object=item as Phaser.GameObjects.Container;
        if(!object.visible || !object.active) continue;
        if(object.name===name) return object;
        const child=object.list && find(object.list);
        if(child) return child;
      }
    };
    const pos=find(scene.children.list)?.getWorldTransformMatrix();
    if(!pos) return;
    const camera=scene.cameras.cameras.find(c=>c.visible && c.worldView.contains(pos.tx,pos.ty));
    if(!camera) return;
    const rect=game.canvas.getBoundingClientRect();
    return [rect.left+(camera.x+(pos.tx-camera.worldView.x)*camera.zoom)*rect.width/game.scale.width,
      rect.top+(camera.y+(pos.ty-camera.worldView.y)*camera.zoom)*rect.height/game.scale.height];
  },{key,name});
  const {width,height}=page.viewportSize()!;
  let point=await findPoint();
  // 一覧は実際にスクロールして目的の行を探す。
  for(let i=0;!point && i<18;i++) {
    if(await page.locator('.portrait-track').isVisible()) {
      await page.mouse.move(width*.45,height*.5);
      await page.mouse.wheel(0,i===0?-5000:Math.floor(height*.45));
    }
    await page.waitForTimeout(180);
    point=await findPoint();
  }
  if(!point) throw Error(key+' に操作対象が見つかりません '+name);
  const [x,y]=point;
  expect(x).toBeGreaterThan(0);
  expect(x).toBeLessThan(width);
  expect(y).toBeGreaterThan(height>700?47:0);
  expect(y).toBeLessThan(height-(height>700?34:0));
  return {x,y};
}

async function swipe(page:Page,x:number,y:number,dy:number,hold=false) {
  const touch=await page.context().newCDPSession(page);
  try {
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    if(hold) await page.waitForTimeout(350);
    for(let i=1;i<=6;i++){
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/6}]});
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(110);
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } finally {await touch.detach();}
}

async function tap(page:Page,key:string,name:string) {
  const {x,y}=await locate(page,key,name);
  await page.touchscreen.tap(x,y);
  await page.waitForTimeout(400);
}

test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    const units=['storm','guardian','medic','shino','glen','setsuna'].map((tank,i)=>({tank,uid:'u'+i,stars:3,xp:0,skills:{}}));
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({version:1,units,team:units.slice(0,3).map(u=>({unit:u.uid,tank:u.tank,pilot:null})),
      story:{stars:{'5-6':1}},xpRule:2,gearRule:2,gear:[{id:'w_sword',uid:'g1',lv:1,q:1,opts:[]}],materials:{book_l:2}}));
  });
  await page.goto('/?pvp=memory');
  await expect(page.locator('#world.vertical.journey #go')).toBeVisible({timeout:25000});
  await expect(page.locator('#rotate,#turn')).toHaveCount(0);
});

test('縦持ちで安全域を避けて仲間・装備・マップ・規約を開いて戻れる',async({page})=>{
  await page.addStyleTag({content:'html{--top:47px!important;--bottom:34px!important}'});
  await visit(page,'Select');
  await tap(page,'Select','grow-selected');
  await swipe(page,182,578,-264);
  await tap(page,'Select','skill-0');
  const currentSkill=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fortress-rogue.save.v1')!).units[0].skills.normal);
  await expect.poll(currentSkill).toBe(2);
  const offset=async()=>Number(await page.locator('.portrait-track').getAttribute('data-offset'));
  const position=await offset();
  expect(position).toBeGreaterThan(0);
  await tap(page,'Select','skill-0');
  await expect.poll(currentSkill).toBe(3);
  expect(await offset()).toBe(position);
  await tap(page,'Select','hero-tab-gear');
  await page.screenshot({path:'e2e/screenshots/portrait-equipment.png'});
  await tap(page,'Select','modal-close');
  await tap(page,'Select','edit-done');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
  await visit(page,'Settings');
  await tap(page,'Settings','settings-legal-terms');
  const article=page.locator('.reading-panel article');
  await expect(article).toBeVisible();
  expect(await article.evaluate(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight>el.clientHeight)).toBe(true);
  await page.locator('.reading-panel button').tap();
  await tap(page,'Settings','settings-back');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
  await visit(page,'Story');
  await page.screenshot({path:'e2e/screenshots/portrait-map.png'});
  await tap(page,'Story','stage-1-1');
  await tap(page,'Story','modal-close');
  await tap(page,'Story','stage-1-1');
  await tap(page,'Story','story-go');
  await tap(page,'Story','dialogue-skip');
  await locate(page,'Select','sortie');
});

test('縦持ちの小型画面でショップ・召喚・イベント出撃から作戦と一時停止まで使える',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  const actions=page.locator('#command .order, #tools button:visible, .relay, #bench nav button:visible');
  await expect.poll(()=>actions.evaluateAll(all=>Math.min(...all.map(el=>{
    const r=el.getBoundingClientRect();
    return Math.min(r.width,r.height);
  })))).toBeGreaterThanOrEqual(44);
  expect(await page.locator('#command .order small, #command .member em').evaluateAll(labels=>
    labels.filter(el=>el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1).map(el=>el.textContent)
  )).toEqual([]);
  await page.setViewportSize({width:375,height:667});
  await visit(page,'Shop');
  await page.screenshot({path:'e2e/screenshots/portrait-store.png'});
  await expect(page.locator('.portrait-track')).toBeVisible();
  const coins=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fortress-rogue.save.v1')!).coins);
  const before=await coins();
  const first=await locate(page,'Shop','shop-daily-0');
  await swipe(page,first.x,first.y,-180);
  await expect.poll(()=>page.locator('.portrait-track').getAttribute('data-offset').then(Number)).toBeGreaterThan(80);
  expect(await coins()).toBe(before);
  await tap(page,'Shop','shop-tab-gems');
  await tap(page,'Shop','shop-back');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
  await visit(page,'Gacha');
  await tap(page,'Gacha','gacha-rates');
  await page.locator('.reading-panel button').tap();
  await tap(page,'Gacha','gacha-back');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
  await visit(page,'EventHub');
  await tap(page,'EventHub','hub-weekly');
  await tap(page,'Event','event-go-0');
  await tap(page,'Select','sortie');
  await page.locator('#world.vertical.standalone #go').tap();
  await expect(page.locator('#command .order')).toHaveCount(6);
  const buttons=await page.locator('#command .order, #tools button:visible').evaluateAll(all=>all.map(el=>{
    const box=el.getBoundingClientRect();
    return Math.min(box.width,box.height);
  }));
  expect(Math.min(...buttons)).toBeGreaterThanOrEqual(44);
  await expect(page.locator('#battle-totals')).toBeInViewport({ratio:1});
  await page.screenshot({path:'e2e/screenshots/portrait-event-battle.png'});
  await page.locator('#pause').tap();
  await page.getByRole('button',{name:'続ける',exact:true}).tap();
  await expect(page.locator('#overlay')).toBeHidden();
});

test('縦持ちで編成の上下にドラッグし、遠征のマスの説明を開いて地図に戻れる',async({page})=>{
  await page.addStyleTag({content:'html{--top:47px!important;--bottom:34px!important}'});
  await visit(page,'Select');
  const a=await locate(page,'Select','slot-0');
  const b=await locate(page,'Select','slot-1');
  expect(b.y).toBeGreaterThan(a.y);
  await swipe(page,a.x,a.y,b.y-a.y,true);
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fortress-rogue.save.v1')!).team[0].tank)).toBe('guardian');
  await tap(page,'Select','edit-done');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
  await visit(page,'Expedition');
  await tap(page,'Expedition','exp-depart');
  await tap(page,'Expedition','node-0');
  await locate(page,'Expedition','node-go');
  await page.screenshot({path:'e2e/screenshots/portrait-expedition.png'});
  await tap(page,'Expedition','modal-close');
  await tap(page,'Expedition','exp-title');
  await expect(page.locator('#world.vertical #go')).toBeVisible();
});
