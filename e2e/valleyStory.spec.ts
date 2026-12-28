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

async function loadReserves(page:Page, working=false, advanced=false, arena:boolean|'gate'=false) {
  await page.addInitScript(({working,advanced,arena})=>{
    const ids=['storm','guardian','medic','shino','vulcan','glen','setsuna','firework_maker','phantom','dragonblood','olga','marionetta','star_princess'];
    const units=ids.map((tank,i)=>({tank,uid:'u'+(i+1),xp:0,stars:3,skills:{}}));
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({version:1,units,team:units.slice(0,3).map(u=>({unit:u.uid,tank:u.tank,pilot:null})),xpRule:2,
      gearRule:2,gear:[{id:'w_sword',uid:'g1',lv:1,q:1,opts:[]}],materials:{book_l:2},
      ...(arena?{story:{stars:{'5-6':1}}}:{}),
      ...(arena==='gate'?{arena:{points:99,gate:1},pvp:{optOut:true}}:{}),
      ...(working?{life:{fishing:{uid:'u4',stamp:Date.now()-65*60_000},mining:{uid:'u5',stamp:Date.now()-32*60_000},workshop:{ore:3}}}:{}),
      ...(advanced?{story:{stars:{'1-6':1}},life:{
        fishing:{uid:'u4',stamp:Date.now()-16*60_000,area:1,power:13,seed:9},
        farming:{uid:'u6',stamp:Date.now()-94*60_000},
      }}:{})}));
  },{working,advanced,arena});
  await page.goto(arena?'/?pvp=memory':'/');
  await page.waitForFunction(()=>(window as GameWindow).__game?.scene.isActive('Title'));
}

async function startWithReserves(page:Page,working=false,arena:boolean|'gate'=false) {
  await loadReserves(page,working,false,arena);
  await page.evaluate(()=>(window as GameWindow).__game.scene.getScene('Title').scene.start('Story',{chapter:1}) && true);
  await tap(page,'Story','stage-1-1');
  await tap(page,'Story','story-go');
  await tap(page,'Story','dialogue-skip');
  await tap(page,'Select','sortie');
  await expect(page.locator('#go')).toBeVisible();
  await expect(page.locator('#bench')).toBeHidden();
}
test('闘技場の解放前は下段に条件を出し、試合も通信も始めない',async({page})=>{
  await startWithReserves(page);
  await page.setViewportSize({width:320,height:568});
  await page.locator('#go').tap();
  await page.locator('[data-tab=arena]').tap();
  await expect(page.locator('.story-arena')).toContainText('5-6 クリアで解放');
  await expect(page.locator('[data-challenge]')).toHaveCount(0);
  await expect(page.locator('[data-tab=chain]')).toBeInViewport({ratio:1});
  await page.locator('[data-tab=party]').tap();
  await expect(page.locator('.story-arena')).toHaveCount(0);
});

test('下段の闘技場で交代後の3人が戦う。タブを離れても進み報酬は一度だけ',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page,false,true);
  await page.setViewportSize({width:390,height:844});
  const arena=page.locator('[data-tab=arena]');
  await page.locator('#go').tap();
  await page.locator('#mode').tap();
  await page.locator('#bench [data-unit=shino]').tap();
  await page.locator('.relay').first().tap();
  await expect(page.locator('.command .member b').first()).toHaveText('シノ');
  await arena.tap();
  await expect(page.locator('.arena-top')).toContainText('オンライン');
  await expect(page.locator('[data-challenge]')).toHaveCount(3);
  await page.locator('.arena-ops button').nth(1).tap();
  await expect(page.locator('.arena-rank').first()).toBeVisible();
  await page.locator('.arena-foot button').tap();
  await page.getByText('入れ替え・無料').tap();
  await expect(page.getByText('入れ替え・広告')).toBeVisible();
  await page.screenshot({path:'e2e/screenshots/portrait-arena.png'});
  const before=await read(page);
  await page.locator('[data-challenge="0"]').tap();
  await expect(page.locator('.story-arena canvas')).toBeVisible();
  await expect(page.locator('.arena-versus b')).not.toHaveText('90秒');
  await page.screenshot({path:'e2e/screenshots/portrait-arena-fight.png'});
  const clock=await page.locator('.arena-versus b').innerText();
  await page.locator('[data-tab=life]').tap();
  await expect(page.locator('.story-arena canvas')).toHaveCount(0);
  await page.waitForTimeout(1400);
  await arena.tap();
  if(await page.locator('.arena-versus b').count()) await expect(page.locator('.arena-versus b')).not.toHaveText(clock);
  await expect(page.locator('.arena-result tbody tr')).toHaveCount(6,{timeout:150000});
  await expect(page.locator('.arena-result table').first()).toContainText('シノ');
  await page.screenshot({path:'e2e/screenshots/portrait-arena-result.png'});
  const after=await read(page);
  expect(after!.arena!.wins+after!.arena!.losses).toBe(1);
  expect(after!.arena!.seed).toBe(before!.arena!.seed+1);
  expect(after!.team[0].tank).toBe(after!.story?.stars['1-1']?'shino':'storm');
  expect(after!.units.find(u=>u.tank==='shino')!.xp).toBeGreaterThan(0);
  await page.locator('[data-tab=party]').tap();
  await arena.tap();
  await page.locator('.arena-next').tap();
  expect((await read(page))!.arena).toEqual(after!.arena);
  await page.locator('[data-challenge="1"]').tap();
  await page.locator('#pause').tap();
  await page.getByRole('button',{name:/編成に戻る|マップに戻る/}).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  const final=await read(page);
  expect(final!.arena!.wins+final!.arena!.losses).toBe(2);
  expect(final!.team[0].tank).toBe(final!.story?.stars['1-1']?'shino':'storm');
  expect(errors).toEqual([]);
});

test('小画面の闘技場で、通信を切ったまま広告の中断・完了と昇格戦を確認する',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page,false,'gate');
  await page.setViewportSize({width:375,height:667});
  await page.locator('#go').tap();
  await page.locator('[data-tab=arena]').tap();
  await expect(page.locator('.arena-top')).toContainText('AI戦');
  await expect(page.locator('[data-challenge=gate]')).toBeInViewport({ratio:1});
  await expect(page.getByText('入れ替え・無料')).toBeInViewport({ratio:1});
  await page.screenshot({path:'e2e/screenshots/portrait-arena-gate.png'});
  await page.getByText('入れ替え・無料').tap();
  await page.getByText('入れ替え・広告').tap();
  await page.getByText('途中で閉じる',{exact:true}).tap();
  expect((await read(page))!.arena!.seed).toBe(1);
  await page.getByText('入れ替え・広告').tap();
  await page.getByText('相手を入れ替える',{exact:true}).tap();
  expect((await read(page))!.arena!.seed).toBe(2);
  await page.locator('[data-challenge=gate]').tap();
  await expect(page.locator('.arena-versus')).toContainText('鉄壁の守り手');
  await expect(page.locator('.story-arena canvas')).toBeInViewport({ratio:1});
  await page.locator('#pause').tap();
  await page.getByRole('button',{name:'編成に戻る'}).tap();
  await expect(page.locator('#valley-trial')).toHaveCount(0);
  const state=(await read(page))!.arena!;
  expect(state.wins+state.losses).toBe(1);
  expect(state.points).toBe(state.wins?100:99);
  expect(state.gate).toBe(state.wins?undefined:1);
  expect(await page.evaluate(()=>{
    const w=window as typeof window & {__result?:{record:{replay:{inputs:{action:{kind:string}}[]}}}};
    return w.__result?.record.replay.inputs.map(i=>i.action.kind);
  })).toEqual(['energy']);
  expect(errors).toEqual([]);
});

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
  await startWithReserves(page,true);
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
  await el('[data-tab=life]').tap();
  await el('[data-collect=fishing]').tap();
  await el('[data-trade=cooking]').tap();
  await el('[data-make=grill]').tap();
  await el('[data-use=grill]').tap();
  await expect(el('.ongoing')).toContainText('残り 3 戦');
  await expect(el('#world.started[data-stage="1-2"]')).toBeVisible({timeout:155000});
  await expect(el('.ongoing')).toContainText('残り 2 戦');
  await expect(el('.member [data-buff=grill]')).toHaveCount(3);
  await el('[data-tab=gear]').tap();
  await expect(el('[data-gear=g1]')).toHaveAttribute('aria-pressed','true');
  await expect(el('#stage-clear')).toContainText('コイン');
  await page.screenshot({path:'e2e/screenshots/portrait-chain.png'});
  await el('#pause').tap();
  await page.getByRole('button',{name:'マップに戻る'}).tap();
  await page.waitForFunction(()=>(window as GameWindow).__game.scene.isActive('Story'));
  const done=await read(page);
  expect(done?.battlesWon).toBe((first?.battlesWon??0)+1);
  expect(done!.coins).toBeGreaterThan(first!.coins);
  expect(done?.life?.workshop.meal?.left).toBe(2);
  expect(done?.team[1].weapon).toBe('g1');
  expect(errors).toEqual([]);
});

test('控えの仕事を編成から任せて、交代・呼び戻しができる',async({page})=>{
  await loadReserves(page);
  await page.evaluate(()=>(window as GameWindow).__game.scene.getScene('Title').scene.start('Select',{edit:true}) && true);
  await tap(page,'Select','party-life');
  await page.locator('[data-assign=fishing]').tap();
  await expect(page.locator('[data-worker=u1]')).toHaveCount(0);
  await page.locator('[data-worker=u4]').tap();
  await page.locator('[data-trade=mining]').tap();
  await page.locator('[data-assign=mining]').tap();
  await expect(page.locator('[data-worker=u4]')).toBeDisabled();
  await page.locator('[data-worker=u5]').tap();
  await page.locator('[data-trade=cooking]').tap();
  await expect(page.locator('[data-make=grill]')).toBeDisabled();
  await expect(page.locator('.maker')).toContainText('ゴンザ');
  await page.screenshot({path:'e2e/screenshots/kitchen-wide.png'});
  await page.locator('[data-trade=fishing]').tap();
  await expect(page.locator('.fishing')).toContainText('シノ');
  await expect(page.locator('[data-collect=fishing]')).toBeDisabled();
  await page.waitForTimeout(400);
  await page.screenshot({path:'e2e/screenshots/life-wide.png'});
  await page.locator('[data-trade=mining]').tap();
  await page.locator('[data-assign=mining]').tap();
  await page.getByRole('button',{name:'呼び戻す'}).tap();
  await page.getByRole('button',{name:'閉じる'}).tap();
  await expect(page.locator('#party-life')).toHaveCount(0);
  expect((await read(page))?.life?.mining.uid).toBeNull();
  await tap(page,'Select','select-training');
  await tap(page,'Training','party-life');
  await expect(page.locator('.fishing')).toContainText('シノ');
});

test('控えの仕事は縦の戦闘で収穫でき、戦列へ加わると自動で止まる',async({page})=>{
  await startWithReserves(page,true);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#go').tap();
  await page.locator('[data-tab=life]').tap();
  await expect(page.locator('.fishing')).toContainText('魚 2/12');
  await expect(page.locator('[data-trade=mining]')).toHaveAccessibleName('採掘 未受取1');
  await page.waitForTimeout(400);
  await page.screenshot({path:'e2e/screenshots/portrait-life.png'});
  await page.locator('[data-collect=fishing]').tap();
  await expect(page.locator('[data-collect=fishing]')).toBeDisabled();
  expect((await read(page))?.life?.workshop.fish).toBe(2);
  await page.locator('[data-trade=cooking]').tap();
  await page.locator('[data-exchange=cooking]').tap();
  await page.locator('[data-exchange=cooking]').tap();
  expect((await read(page))?.materials.book_s).toBe(2);
  await page.locator('.relay').first().tap();
  await page.locator('#bench [data-unit=vulcan]').tap();
  await expect(page.locator('#bench header')).toContainText('仕事から帰還');
  await page.locator('[data-tab=life]').tap();
  await page.locator('[data-trade=mining]').tap();
  await page.locator('[data-assign=mining]').tap();
  await expect(page.locator('[data-worker=u5]')).toHaveCount(0);
  await page.locator('[data-worker=u6]').tap();
  await page.locator('[data-collect=mining]').tap();
  await page.locator('[data-trade=cutting]').tap();
  await page.locator('[data-exchange=cutting]').tap();
  const s=await read(page);
  expect(s?.materials.stone).toBe(1);
  expect(s?.life?.mining.uid).toBe('u6');
  expect(s?.life?.mining.progress).toBeGreaterThan(0);
  await page.locator('[data-tab=upgrade]').tap();
  await expect(page.locator('.camp')).toContainText('見習いの書 ×2');
});

test('生活の料理・宝石を戦場を止めずに作って使い、効果と対象をその場で確認できる',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page,true);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#go').tap();
  await page.locator('[data-tab=life]').tap();
  await page.locator('[data-collect=fishing]').tap();
  await page.locator('[data-trade=cooking]').tap();
  await expect(page.locator('[data-use=grill]')).toBeDisabled();
  await page.locator('[data-make=grill]').tap();
  await page.locator('[data-use=grill]').tap();
  await expect(page.locator('.member [data-buff=grill]')).toHaveCount(3);
  await expect(page.locator('.ongoing')).toContainText('残り 3 戦');
  await page.screenshot({path:'e2e/screenshots/kitchen-battle.png'});
  await page.locator('[data-trade=cutting]').tap();
  await expect(page.locator('.maker')).toContainText('テオ');
  await page.locator('[data-make=ruby]').tap();
  await page.locator('[data-pick-jewel]').tap();
  await page.locator('[data-wearer=guardian]').tap();
  await page.locator('[data-use=ruby]').tap();
  await expect(page.locator('[data-hero=guardian] [data-buff=ruby]')).toHaveCount(1);
  await expect(page.locator('.member [data-buff=ruby]')).toHaveCount(1);
  await page.screenshot({path:'e2e/screenshots/jewels-battle.png'});
  const saved=(await read(page))?.life?.workshop;
  expect(saved?.sockets).toEqual([{uid:'u2',jewel:'ruby'}]);
  expect(saved?.meal).toEqual({dish:'grill',left:3});
  await page.locator('[data-use=ruby]').tap();
  await expect(page.locator('.member [data-buff=ruby]')).toHaveCount(0);
  await expect(page.locator('.member [data-buff=grill]')).toHaveCount(3);
  await page.locator('#pause').tap();
  await expect(page.getByText('全員　川魚の塩焼き　与ダメージ+8%')).toBeVisible();
  await page.getByRole('button',{name:'編成に戻る'}).tap();
  expect((await read(page))?.life?.workshop.meal?.left).toBe(3);
  expect(errors).toEqual([]);
});

test('生活フィールドの仲間から直接交代・製作し、小さい縦画面でも戦場と操作を保つ',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await startWithReserves(page,true);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#go').tap();
  const top=await page.locator('#field').boundingBox();
  await page.locator('[data-tab=life]').tap();
  expect(await page.locator('#field').boundingBox()).toEqual(top);
  const field=page.locator('.life-field canvas');
  const station=(key:string)=>page.locator('[data-station='+key+']');
  const switchTo=async (key:string)=>{
    await page.locator('[data-trade='+key+']').tap();
    await expect(field).toHaveAttribute('data-site',key);
  };
  await expect(field).toHaveAttribute('data-renderer','three');
  await expect(page.locator('.station[data-loaded=true]')).toHaveCount(1);
  await expect(station('fishing')).toHaveAccessibleName('釣り・シノ');
  const frame=()=>field.evaluate(c=>(c as HTMLCanvasElement).toDataURL());
  const first=await frame();
  await expect.poll(async()=>first!==await frame()).toBe(true);
  await page.screenshot({path:'e2e/screenshots/life-field.png'});
  await switchTo('mining');
  await expect(station('mining')).toHaveAccessibleName('採掘・ルミナ');
  await station('mining').tap();
  await page.getByRole('button',{name:'呼び戻す'}).tap();
  await expect(station('mining')).toHaveAttribute('data-state','empty');
  await expect(page.locator('.station[data-loaded=true]')).toHaveCount(0);
  await station('mining').tap();
  await page.locator('[data-worker=u6]').tap();
  await expect(station('mining')).toHaveAccessibleName('採掘・グレン');
  await expect(station('mining')).toHaveAttribute('data-loaded','true');
  await switchTo('fishing');
  await page.locator('[data-collect=fishing]').tap();
  await switchTo('cooking');
  await page.locator('[data-make=grill]').tap();
  await expect(station('cooking').locator('.result')).toHaveText('川魚の塩焼き ＋1');
  await switchTo('cutting');
  await page.locator('[data-make=ruby]').tap();
  await expect(station('cutting').locator('.result')).toHaveText('ルビー ＋1');
  await page.screenshot({path:'e2e/screenshots/life-work.png'});
  await switchTo('fishing');
  await page.setViewportSize({width:375,height:667});
  await expect(field).toBeInViewport({ratio:.98});
  await station('fishing').tap();
  await page.locator('[data-worker=u7]').tap();
  await expect(station('fishing')).toHaveAccessibleName('釣り・セツナ');
  await expect(station('fishing')).toHaveAttribute('data-loaded','true');
  await page.screenshot({path:'e2e/screenshots/life-small.png'});
  await switchTo('cutting');
  await page.locator('[data-use=ruby]').tap();
  await expect(page.locator('.member [data-buff=ruby]')).toHaveCount(1);
  await page.locator('[data-tab=party]').tap();
  await expect(field).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('生活の上位で襲撃を受けて退避し、章解放と農園の収穫・料理を確かめる',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await loadReserves(page,false,true);
  await page.evaluate(()=>(window as GameWindow).__game.scene.getScene('Title').scene.start('Select',{edit:true}) && true);
  await tap(page,'Select','party-life');
  const field=page.locator('.life-field canvas');
  await expect(page.locator('.raid-report')).toContainText('初級に退避');
  await expect(field).toHaveAttribute('data-renderer','three');
  await expect(page.locator('.life-field .raid')).toBeVisible();
  await page.screenshot({path:'e2e/screenshots/life-raid.png'});
  await page.locator('[data-destinations=fishing]').tap();
  await expect(page.locator('[data-area="1"]')).toBeEnabled();
  await expect(page.locator('[data-area="2"]')).toBeDisabled();
  await expect(page.locator('[data-area="2"]')).toContainText('3-6 クリア');
  await page.screenshot({path:'e2e/screenshots/life-areas.png'});
  await page.locator('[data-area="1"]').tap();
  await expect(field).toHaveAttribute('data-area','1');
  await expect(page.locator('.destination')).toContainText('夕日の渓流');
  await page.waitForTimeout(550);
  await page.screenshot({path:'e2e/screenshots/life-river.png'});
  await page.locator('[data-trade=farming]').tap();
  await expect(page.locator('.farming')).toContainText('野菜 3/12');
  await page.locator('[data-collect=farming]').tap();
  await page.locator('[data-trade=cooking]').tap();
  await page.locator('[data-vegetables=soup]').tap();
  await page.locator('[data-use=soup]').tap();
  const life=(await read(page))?.life;
  expect(life?.fishing.area).toBe(1);
  expect(life?.workshop.vegetables).toBe(0);
  expect(life?.workshop.meal?.dish).toBe('soup');
  expect(errors).toEqual([]);
});
