import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { HERO_TYPES, heroTypeOf } from '../src/data/heroTypes';
import { AD_GEMS } from '../src/data/shop';
import { GACHA } from '../src/data/gacha';
import { xpForLevel } from '../src/meta/progression';
import { mainValue } from '../src/meta/gear';

/** ゲーム内の論理座標(1280x720)を画面座標に変換してクリック */
async function tapLogical(page: Page, x: number, y: number) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  // Phaser.Scale.EXPAND では左右の余白が増える。中央の操作盤は縦横同じ倍率。
  const scale = Math.min(box.width / 1280, box.height / 720);
  await page.mouse.click(box.x + box.width / 2 + (x - 640) * scale, box.y + box.height / 2 + (y - 360) * scale);
}

async function dragLogical(page: Page, x: number, y: number, dx: number, dy: number) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.mouse.move(box.x + x * box.width / 1280, box.y + y * box.height / 720);
  await page.mouse.down();
  await page.mouse.move(box.x + (x + dx) * box.width / 1280, box.y + (y + dy) * box.height / 720, { steps: 6 });
  await page.mouse.up();
}

type Snap = { phase: string; isPlayerTurn: boolean; angle: number; power: number; solid: number; turn: number; tick: number; result: string | null; weapon: string };

async function snap(page: Page): Promise<Snap | null> {
  return page.evaluate(() => {
    const s = (window as unknown as { __battleScene?: any }).__battleScene;
    if (!s?.battle || !s.sys.isActive()) return null;
    const b = s.battle;
    // チーム戦では行動中の自軍機（なければ1台目）を見る
    const me = b.active && b.active.team === 0 ? b.active : b.tanks[0];
    return { phase: b.phase, isPlayerTurn: s.isPlayerTurn, angle: me.angle, power: me.power, solid: b.terrain.countSolid(), turn: b.turn, tick: b.tick, result: b.result, weapon: me.weaponId };
  });
}

async function lowQuality(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, powerMode: 'numeric' }));
    // ゲームはセミリアルタイムだけ。手番の流れを決まった形で確かめるため、テストだけターン制の進み方にする（DECISIONS 402）
    (window as unknown as { __E2E_TURN_MODE?: boolean }).__E2E_TURN_MODE = true;
  });
}

// 既存の編成・戦闘・召喚の検査は、解放済みの進行データから始める。
async function progressTo(page: Page, stage: string) {
  if ((await saveData(page))?.story?.stars?.[stage]) return;
  // 現在のページを閉じる時にも保存が走るため、新しいページの起動直前に進行を足す。
  await page.addInitScript(id => {
    const key = 'fortress-rogue.save.v1';
    const s = JSON.parse(localStorage.getItem(key) ?? '{}');
    s.version = 1;
    s.story ??= { stars: {} };
    s.story.stars[id] = 1;
    localStorage.setItem(key, JSON.stringify(s));
  }, stage);
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
}

/** ホームから外した自由戦闘・練習場を、戦闘単体の検査でのみ直接起動。 */
async function toSelect(page: Page, mode: 'vsAi' | 'practice' = 'vsAi') {
  await page.evaluate(m => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    game.scene.stop('Title');
    game.scene.start('Select', { mode: m });
  }, mode);
  await page.waitForFunction(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    return game.scene.isActive('Select') && !!game.scene.getScene('Select').children.getByName('grow-selected');
  });
}

async function startBattle(page: Page, mode: 'vsAi' | 'practice', query = '', stageId?: string) {
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page, mode);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  if (stageId) await page.evaluate(id => {
    const game = (window as unknown as { __game: import('phaser').Game }).__game;
    (game.scene.getScene('Select') as unknown as { stageId: string }).stageId = id;
  }, stageId);
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
}

test('タイトル→機体選択→戦闘画面が表示され、3D背景と戦闘キャンバスが共存する', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/screenshots/title.png' });
  await toSelect(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/select.png' });
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(2500);
  await expect(page.locator('#bg')).toBeVisible();
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/battle.png' });
});

/** 今の英雄の手番が戻って全技が使えるまで、実際の待機コマンドを送る。 */
async function waitForOwnSkills(page: Page) {
  type Win = { __battleScene: import('../src/ui/BattleScene').BattleScene };
  const myId = await page.evaluate(() => (window as unknown as Win).__battleScene.battle.activeId);
  await page.waitForFunction(unit => {
    const s = (window as unknown as Win).__battleScene;
    if (!s.isPlayerTurn) return false;
    const b = s.battle, a = b.active!;
    if (a.id === unit && b.defOf(a).weapons.every(id => b.turnCdLeft(a, id) === 0)) return true;
    s.cmdEndTurn();
    return false;
  }, myId, { timeout: 45000, polling: 100 });
}

test('プレイヤー操作：角度・強さ・わざを変えて放つと地形が壊れターンが進む', async ({ page }) => {
  await lowQuality(page);
  // 敵は地上の魔物だけにする。空を飛ぶ敵（ハーピー）に空中で当たると地面が削れず、地形の確かめができないため
  await startBattle(page, 'vsAi', '?speed=3&enemies=orc_warrior,orc_warrior,orc_warrior');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 90_000 }).toBe(true);
  // 手番の英雄が決まってから測る（決まる前は1人目の英雄を見てしまい、角度が合わない）
  await expect.poll(() => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.active?.team === 0), { timeout: 30_000 }).toBe(true);
  await waitForOwnSkills(page);
  const before = (await snap(page))!;
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('KeyE'); // 強さ＋
  const adjusted = (await snap(page))!;
  // 手番の始めは狙いが相手の方へ少し動くことがあるので、上がったことだけを確かめる
  expect(adjusted.angle).toBeGreaterThan(before.angle);
  expect(adjusted.power).toBeGreaterThan(before.power);
  // わざを替える（替えると、そのわざに合った角度へ向き直ることがあるので、角度はわざを替える前に確かめる）
  await tapLogical(page, 1196, 623); // 3番目のわざ（弓使いは爆裂矢）
  expect((await snap(page))!.weapon).not.toBe(before.weapon);
  // 弱い力にして自分の近くの地面を撃つ（遠くの敵に直撃すると、爆発が地面に届かず地形が削れないことがあるため）。
  // 味方の体は自分の弾を通す（連鎖）ので、近くの味方には当たらない
  for (let i = 0; i < 35; i++) await page.keyboard.press('KeyQ');
  expect((await snap(page))!.power).toBeLessThan(adjusted.power);
  const logStart = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.eventLog.length);
  await page.keyboard.press('Space'); // 放つ（PC は Space。「放つ」ボタンは無い）
  await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/battle-shot.png' });
  // スタミナ制（DECISIONS 407）：撃ったあともスタミナが残っていれば同じ手番に戻る。待機で手番を終える
  await expect
    .poll(async () => {
      const s = (await snap(page))!;
      if (s.turn > before.turn) return true;
      if (s.phase === 'aiming') await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cmdEndTurn());
      return false;
    }, { timeout: 60_000 })
    .toBe(true);
  // 自分の一撃で地形が削れた（敵のトロールが岩壁を建てることがあるので、地形の総量ではなく爆発の記録で確かめる）
  const removed = await page.evaluate((from) =>
    (window as unknown as { __battleScene: any }).__battleScene.battle.eventLog
      .slice(from)
      .filter((e: any) => e.type === 'explosion')
      .slice(0, 1)
      .reduce((n: number, e: any) => n + [...(e.removedByMaterial as number[])].reduce((a, b) => a + b, 0), 0),
    logStart,
  );
  expect(removed).toBeGreaterThan(0);
});

test('練習モード：予測弾道を切り替えられ、標的は反撃しない', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/practice.png' });
  const show = () => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.showPrediction);
  expect(await show()).toBe(true);
  await tapLogical(page, 790, 32);
  expect(await show()).toBe(false);
  await page.keyboard.press('Enter'); // ターン終了 → 標的のターン → 再びプレイヤー
  await expect.poll(async () => (await snap(page))!.turn, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
  const hp = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks[0].hp);
  expect(hp).toBe(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks[0].maxHp));
});

test('AI同士の自動対戦（?auto=1）で勝敗が決まりリザルト画面が出る', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'vsAi', '?auto=1&speed=6');
  await page.waitForFunction(() => !!(window as unknown as { __result?: unknown }).__result, null, { timeout: 220_000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => (window as unknown as { __result: { result: string } }).__result.result);
  // 自動観戦モードは報酬対象外
  expect(await page.evaluate(() => (window as unknown as { __result: { reward: number } }).__result.reward)).toBe(0);
  expect(['victory', 'defeat']).toContain(r);
  await page.screenshot({ path: 'e2e/screenshots/result.png' });
});

test.describe('スマートフォン横画面', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('タッチ操作で戦闘を進められる', async ({ page }) => {
    await lowQuality(page);
    await startBattle(page, 'practice', '?speed=3');
    await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
    const box = (await page.locator('#game canvas').boundingBox())!;
    expect(box.width).toBeGreaterThan(680); // 横画面にフィット
    const before = (await snap(page))!;
    // 2番目のわざ（左端の列。横長の画面では列が画面の左端へ寄るので、ボタンの実際の位置を測る）
    const wp = await page.evaluate(() => {
      const g = (window as unknown as { __game: any }).__game;
      const h = g.scene.getScene('Hud');
      const o = h.children.getByName('weapon-1');
      const cam = h.cameras.main;
      return { x: ((o.x - cam.worldView.x) * cam.zoom + cam.x) / g.scale.width, y: ((o.y - cam.worldView.y) * cam.zoom + cam.y) / g.scale.height };
    });
    await waitForOwnSkills(page);
    await page.touchscreen.tap(box.x + wp.x * box.width, box.y + wp.y * box.height);
    expect((await snap(page))!.weapon).not.toBe(before.weapon);
    await page.evaluate(() => (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.firePress());
    await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'e2e/screenshots/mobile.png' });
  });

  test('発射ボタンを押すと左右の余白からも引ける', async ({ page, context }) => {
    await startBattle(page, 'practice', '', 'meadow');
    await page.waitForFunction(() => {
      const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return s.fortressAim && s.aimable && s.battle.active?.grounded && s.scene.isActive('Hud');
    });
    const box = (await page.locator('#game canvas').boundingBox())!;
    const fire = await page.evaluate(() => {
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      const h = g.scene.getScene('Hud'), cam = h.cameras.main;
      const o = h.children.getByName('fire-btn') as Phaser.GameObjects.Zone;
      return { x: ((o.x - cam.worldView.x) * cam.zoom + cam.x) / g.scale.width, y: ((o.y - cam.worldView.y) * cam.zoom + cam.y) / g.scale.height };
    });
    const cdp = await context.newCDPSession(page);
    const hold = { x: box.x + fire.x * box.width, y: box.y + fire.y * box.height, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hold] });
    await page.waitForFunction(() => (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.aiming);
    const panelsVisible = () => page.evaluate(() => {
      const hud = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Hud');
      return ['battle-log', 'auto-0'].map(name => (hud.children.getByName(name) as Phaser.GameObjects.Zone | null)?.visible);
    });
    await expect.poll(panelsVisible).toEqual([false, false]);
    // 1280×720の枠の外からでも引ける。
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [hold, { x: 35, y: 162, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [hold, { x: 119, y: 204, id: 2 }] });
    await expect.poll(async () => (await snap(page))?.angle).toBe(26.5);
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'e2e/screenshots/mobile-hold.png' });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => page.evaluate(() =>
      (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.lastAim.size)).toBe(1);
    await expect.poll(panelsVisible).toEqual([true, true]);
  });
});

/** 所持データを事前に用意する（全機体・全パイロット所持） */
async function ownEverything(page: Page, coins = 1500) {
  await page.addInitScript((coins) => {
    const tanks = Object.fromEntries(['guardian', 'storm', 'vulcan', 'vulcan_titan', 'phantom_mirage', 'phantom', 'medic', 'commander'].map((k) => [k, 1]));
    const pilots = Object.fromEntries(['hal', 'mina', 'gou', 'sora', 'rei', 'kagura', 'jin', 'artemis', 'crow', 'elena'].map((k) => [k, 1]));
    // 装備は新しい形（DECISIONS 308。gearRule 2 が無いとリセットされる）
    const gear = Object.keys(pilots).map((id, i) => ({ uid: `g${i + 1}`, id, lv: 1, q: 0.5, opts: [] }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, coins, tanks, pilots, gear, gearRule: 2, team: [{ tank: 'storm', pilot: 'hal', gear: 'g1' }], pity: { pilot: 0, tank: 0 }, selectedTank: 'storm', selectedPilot: 'hal', totalPulls: 0, battlesWon: 0 }));
  }, coins);
}

const saveData = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1') ?? 'null'));

test('ガチャ：英雄召喚の10連で初回の仲間と重複の魂が保存される', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '1-5');
  await tapNamedIn(page, 'Title', 'menu-summon');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Gacha'));
  await page.screenshot({ path: 'e2e/screenshots/gacha.png' });
  await dragLogical(page, 810, 652, 0, -130);
  expect((await saveData(page))?.totalPulls ?? 0).toBe(0);
  await tapNamedIn(page, 'Gacha', 'pull-10');
  if (!GACHA.freePulls) {
    await tapNamedIn(page, 'Gacha', 'gem-cancel');
    expect((await saveData(page))?.totalPulls ?? 0).toBe(0);
    await tapNamedIn(page, 'Gacha', 'pull-10');
    await tapNamedIn(page, 'Gacha', 'gem-accept');
  }
  // 抽選済みの10枚を、演出をスキップした後の一覧と照合する
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Summon'));
  await page.waitForFunction(() => !!(window as unknown as { __summon?: Phaser.Scene }).__summon?.children.getByName('summon-altar'));
  const ids = await page.evaluate(() => (window as unknown as { __summon: { results: { id: string }[] } }).__summon.results.map(r => r.id));
  expect(ids).toHaveLength(10);
  await tapNamedIn(page, 'Summon', 'summon-skip');
  await page.waitForFunction(() => (window as unknown as { __gacha?: any }).__gacha?.overlay?.getByName('gacha-ok'), null, { timeout: 120_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/gacha-result.png' });
  const s = await saveData(page);
  expect(await page.locator('#summon-movie').count()).toBe(0);
  const shown = await page.evaluate(() => {
    const overlay = (window as unknown as { __gacha: { overlay: import('phaser').GameObjects.Container } }).__gacha.overlay;
    return overlay.list.filter(o => o.name.startsWith('summary-')).map(o => o.getData('resultId'));
  });
  expect(shown).toEqual(ids);
  expect(s.gems).toBe(GACHA.startGems - (GACHA.freePulls ? 0 : GACHA.costTen)); // テスト用の無料召喚ならダイヤは減らない（DECISIONS 304）
  expect(s.totalPulls).toBe(10);
  const initial = GACHA.unlockAllHeroes ? HERO_LIST.map(h => h.id) : ['storm', 'guardian', 'medic'];
  const unique = new Set<string>(initial);
  const souls: Record<string, number> = {};
  for (const id of ids) {
    if (unique.has(id)) souls[id] = (souls[id] ?? 0) + 1;
    unique.add(id);
  }
  expect(s.units).toHaveLength(unique.size);
  expect(s.souls ?? {}).toEqual(souls);
  const rewards = await page.evaluate(() => {
    const overlay = (window as unknown as { __gacha: { overlay: import('phaser').GameObjects.Container } }).__gacha.overlay;
    return overlay.list.filter(o => o.name.startsWith('summary-')).map(o =>
      ((o as Phaser.GameObjects.Container).getByName('pull-reward') as Phaser.GameObjects.Text).text);
  });
  expect(rewards.filter(t => t.includes('魂 +1'))).toHaveLength(10 - (unique.size - initial.length));
  await tapNamedIn(page, 'Gacha', 'pick-result-9');
  const selected = await page.evaluate(() => {
    const overlay = (window as unknown as { __gacha: { overlay: Phaser.GameObjects.Container } }).__gacha.overlay;
    const actions = overlay.list.find(o => 'getByName' in o && (o as Phaser.GameObjects.Container).getByName('chosen-hero')) as Phaser.GameObjects.Container;
    return (actions.getByName('chosen-hero') as Phaser.GameObjects.Text).text;
  });
  expect(selected).toBe(TANKS[ids[9] as keyof typeof TANKS].name);
  // OK（表示直後のフレームでは反応しないことがあるため、閉じるまで再タップ）
  await expect
    .poll(async () => {
      await tapNamedIn(page, 'Gacha', 'gacha-ok');
      await page.waitForTimeout(300);
      return page.evaluate(() => !!(window as unknown as { __gacha: any }).__gacha.overlay);
    }, { timeout: 20_000 })
    .toBe(false);
});

test('編成：入手済みの職業と装備で出陣でき、補正が戦闘に反映される', async ({ page }) => {
  await lowQuality(page);
  await ownEverything(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  // 2枠目を選び、盗賊＋影渡りの外套を割り当てる
  await tapLogical(page, 640, 98); // 2枠目
  // 盗賊のカード（所持キャラの一覧から名前で位置を調べる）→ 詳細が開く
  // 全キャラ解放（DECISIONS 406）で一覧が複数ページになるので、盗賊のあるページまでめくる
  const card = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    for (let i = 0; i < sc.pages.length; i++) {
      if (sc.pages[sc.page].some((u: any) => u.tank === 'phantom')) break;
      sc.page = (sc.page + 1) % sc.pages.length;
      sc.drawGrid();
    }
    const z = sc.grid.list.find((o: any) => o.name === 'tank-phantom');
    return { x: z.x, y: z.y };
  });
  await tapLogical(page, card.x, card.y);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/hero-modal.png' });
  await tapNamedIn(page, 'Select', 'hero-pick'); // 仲間1に編成
  await tapNamedIn(page, 'Select', 'equip-1'); // 2枠目の装飾品ボタン → 装備の画面
  await page.waitForTimeout(300);
  // 影渡りの外套のカード（並びは等級順なので名前で探す）→ 右の詳細で「装備」
  await tapNamedIn(page, 'Select', 'pilot-crow');
  await tapNamedIn(page, 'Select', 'gear-equip');
  await page.screenshot({ path: 'e2e/screenshots/gear.png' });
  await tapLogical(page, 1160, 70); // 閉じる
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/hangar.png' });
  const s = await saveData(page);
  expect(s.team[1]).toMatchObject({ tank: 'phantom', pilot: 'crow' });
  expect(s.gear.find((g: any) => g.uid === s.team[1].gear).id).toBe('crow');
  expect(s.team[0].tank).toBe('storm');
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const info = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    const mine = b.tanks.filter((t: any) => t.team === 0);
    return { count: mine.length, enemies: b.tanks.length - mine.length, tank: mine[1].defId, pilot: mine[1].pilotId, delayMult: b.defOf(mine[1]).delayMult, width: b.terrain.width };
  });
  expect(info.count).toBe(3);
  expect(info.enemies).toBe(3);
  expect(info.tank).toBe('phantom');
  expect(info.pilot).toBe('crow');
  // 装備の基礎ステータス（素早さ）がつけば待ち時間が短くなる。遅くはならない（DECISIONS 258）。
  // 基準は盗賊のデータの値（バランス調整で変わるので、数字を書き写さない）
  expect(info.delayMult).toBeLessThanOrEqual(TANKS.phantom.delayMult + 1e-9);
  // 影渡りの外套の主効果（フックの距離）がそのまま乗る。数値は装備の表から計算する（DECISIONS 312）
  const crowGear = s.gear.find((g: any) => g.uid === s.team[1].gear);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.defOf((window as unknown as { __battleScene: any }).__battleScene.battle.tanks.filter((t: any) => t.team === 0)[1]).hookRangeMult)).toBeCloseTo(1 + mainValue(crowGear));
  expect(info.width).toBe(1200); // チーム戦は標準の幅（3体以下はさらに狭い。DECISIONS 240）
});

test('戦場の引き：戦場のどこでも引くと向き・角度・強さが決まり、離すと放つ。取り消しボタンは出さない（DECISIONS 647）', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const scene = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __battleScene: any }).__battleScene;
      const t = s.battle.tanks[0];
      return { facing: t.facing, angle: t.angle, power: t.power, phase: s.battle.phase, drawing: !!s.draw, lastShot: t.lastShot };
    });
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  // 中心近くで離す → 放たない
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(810, 396), { steps: 3 });
  await page.mouse.up();
  expect((await scene()).phase).toBe('aiming');
  // 戦場の真ん中からでも引ける（右のパッドは無い）。触れた所の近くへ戻して離すと放たない
  await page.mouse.move(...at(640, 300));
  await page.mouse.down();
  await page.mouse.move(...at(720, 360), { steps: 6 });
  expect((await scene()).drawing).toBe(true);
  await page.mouse.move(...at(644, 302), { steps: 6 });
  await page.mouse.up();
  expect((await scene()).phase).toBe('aiming');
  // 触れただけ（動かさない）では狙わない
  await page.mouse.move(...at(640, 300));
  await page.mouse.down();
  expect((await scene()).drawing).toBe(false);
  await page.mouse.up();
  expect((await scene()).phase).toBe('aiming');
  // 「取り消し」ボタンは無い。引いたまま引き始めた所へ戻して離すと、放たず狙いは元に戻る（DECISIONS 647）
  expect(await page.evaluate(() => !!(window as unknown as { __game: any }).__game.scene.getScene('Hud').children.getByName('aim-cancel'))).toBe(false);
  const before = await scene();
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(880, 450), { steps: 6 });
  expect((await scene()).drawing).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/aim-cancel.png' });
  await page.mouse.move(...at(802, 392), { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const cancelled = await scene();
  expect(cancelled.phase).toBe('aiming');
  expect(cancelled.drawing).toBe(false);
  expect(cancelled.angle).toBe(before.angle);
  expect(cancelled.power).toBe(before.power);
  // パッドを右下へ 80×60 引く → 左上へ放つ：角度≒36.9°、強さ≒100/1.95
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(880, 450), { steps: 10 });
  const aimed = await scene();
  expect(aimed.drawing).toBe(true);
  expect(aimed.facing).toBe(-1);
  expect(Math.abs(aimed.angle - 37)).toBeLessThanOrEqual(1);
  expect(Math.abs(aimed.power - 51)).toBeLessThanOrEqual(2);
  await page.screenshot({ path: 'e2e/screenshots/draw-aim.png' });
  // 離すと放つ
  await page.mouse.up();
  await expect.poll(async () => (await scene()).phase).not.toBe('aiming');
  const shot = (await scene()).lastShot;
  expect(Math.abs(shot.angle - aimed.angle)).toBeLessThan(0.01);
  // 狙いはコマンドとして記録されている（リプレイ可能）
  const logged = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.commandLog.filter((c: any) => c.cmd.type === 'aim').length);
  expect(logged).toBeGreaterThan(0);
});

test('ジャンプ：跳ぶ狙い待ちで戦場を引いて向きと強さを決めて跳び、移動力を消費して着地する', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  // 地形を固定（平坦な高台の上）して開始
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'storm', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const state = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __battleScene: any }).__battleScene;
      const t = s.battle.tanks[0];
      return { y: t.y, x: t.x, grounded: t.grounded, moveUsed: t.moveUsed, jumps: s.battle.eventLog.filter((e: any) => e.type === 'jump').length };
    });
  const before = await state();
  // 跳ぶ狙い待ち（「跳ぶ」ボタンは無くなったので直接）→ 戦場を左下へ引く → 右上へ跳ぶ
  await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cmdJumpMode());
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.jumpMode)).toBe(true);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(680, 450), { steps: 6 });
  await page.screenshot({ path: 'e2e/screenshots/jump-aim.png' });
  await page.mouse.up();
  await expect.poll(async () => (await state()).grounded).toBe(false);
  await page.screenshot({ path: 'e2e/screenshots/jump.png' });
  await expect.poll(async () => (await state()).grounded, { timeout: 10_000 }).toBe(true);
  const cmd = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.commandLog.find((c: any) => c.cmd.type === 'jump').cmd);
  expect(cmd.dir).toBe(1);
  expect(cmd.power).toBeGreaterThan(50);
  const after = await state();
  expect(after.jumps).toBe(1);
  expect(after.moveUsed).toBeGreaterThanOrEqual(before.moveUsed + 30);
  expect(after.x).toBeGreaterThan(before.x + 20); // 前方へ跳んだ
});

test('取り消しとパッド：引きを中心へ戻して離すと放たず狙いが戻る／左下のパッドで歩き、上へはじくと跳ぶ／自分の番の1本指のスワイプは狙い', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    // 要塞は出撃位置の上に浮島があり、右へ歩くと自動でフックを撃って乗る（DECISIONS 224）。歩いて跳ぶのを確かめるので平らな草原で
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'storm', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'meadow', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const state = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __battleScene: any }).__battleScene;
      const t = s.battle.tanks[0];
      return { x: t.x, grounded: t.grounded, angle: t.angle, power: t.power, facing: t.facing, phase: s.battle.phase, drawing: !!s.draw, jumps: s.battle.eventLog.filter((e: any) => e.type === 'jump').length };
    });
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  const before = await state();
  // 戦場を引いて狙いを変え、中心へ戻して離す → 放たない・狙いが元に戻る
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(870, 472), { steps: 8 });
  expect((await state()).angle).not.toBe(before.angle);
  await page.mouse.move(...at(802, 392), { steps: 8 });
  await page.screenshot({ path: 'e2e/screenshots/aim-cancel.png' });
  await page.mouse.up();
  const canceled = await state();
  expect(canceled.phase).toBe('aiming');
  expect(canceled.drawing).toBe(false);
  expect(canceled.angle).toBe(before.angle);
  expect(canceled.power).toBe(before.power);
  expect(canceled.facing).toBe(before.facing);
  // Esc でも取り消せる
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(870, 452), { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await state()).phase).toBe('aiming');
  expect((await state()).angle).toBe(before.angle);
  // パッド：触れた所から右へ倒すと歩く
  await page.mouse.move(...at(170, 460));
  await page.mouse.down();
  await page.mouse.move(...at(230, 460), { steps: 4 });
  // 歩ける距離を使い切る前に（スクリーンショットは跳んだ後で撮る）
  await expect.poll(async () => (await state()).x, { intervals: [50] }).toBeGreaterThan(before.x + 3);
  // そのまま上へはじくと跳ぶ
  await page.mouse.move(...at(190, 380), { steps: 3 });
  await expect.poll(async () => (await state()).jumps).toBe(1);
  await page.screenshot({ path: 'e2e/screenshots/pad.png' });
  await page.mouse.up();
  await expect.poll(async () => (await state()).grounded, { timeout: 10_000 }).toBe(true);
  const stopped = (await state()).x;
  await page.waitForTimeout(300);
  expect(Math.abs((await state()).x - stopped)).toBeLessThan(0.5); // 離すと止まる
  // 自分の番の1本指のスワイプは、どこでも狙いになる（視点は2本指。スマートフォンのテストで確かめる）。Esc で取り消し
  await page.mouse.move(...at(800, 250));
  await page.mouse.down();
  await page.mouse.move(...at(560, 250), { steps: 6 });
  expect(await page.evaluate(() => !!(window as unknown as { __battleScene: any }).__battleScene.draw)).toBe(true);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await state()).phase).toBe('aiming');
});

test('騎士：2番目のわざは突き飛ばし、引っぱって離すと特攻で敵に体当たりする（スタミナが続く限り何度でも）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'guardian', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const state = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __battleScene: any }).__battleScene;
      const me = s.battle.tanks[0];
      const foe = s.battle.tanks[1];
      return { x: me.x, grounded: me.grounded, stamina: s.battle.staminaLeft(me), guarding: me.guarding, weapon: me.weaponId, foeHp: foe.hp, phase: s.battle.phase, active: s.battle.activeId };
    });
  // 2番目のわざ＝突き飛ばし（盾を構えるは廃止。DECISIONS 378）。選ぶだけでは振らない
  await tapLogical(page, 1196, 623);
  expect((await state()).weapon).toBe('knock_strike');
  expect((await state()).phase).toBe('aiming');
  // 平らな足場の上で、敵を少し先に置いて特攻
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    const me = b.tanks[0];
    const foe = b.tanks[1];
    for (let x = Math.floor(me.x) - 60; x < me.x + 200; x++) {
      for (let y = Math.floor(me.y); y < me.y + 30; y++) b.terrain.set(x, y, 2);
      for (let y = Math.floor(me.y) - 200; y < me.y; y++) b.terrain.set(x, y, 0);
    }
    (window as unknown as { __battleScene: any }).__battleScene.terrainVersion++;
    me.facing = 1;
    foe.x = me.x + 70;
    foe.y = me.y;
  });
  const before = await state();
  await tapLogical(page, 1196, 445); // 1番目のわざ＝特攻（DECISIONS 245）
  expect((await state()).weapon).toBe('leap');
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(708, 413), { steps: 8 });
  await page.screenshot({ path: 'e2e/screenshots/sword-leap-aim.png' });
  await page.mouse.up();
  // 離すと狙いが決まるだけ。戦場をタップで特攻
  await page.mouse.click(...at(800, 390));

  await expect.poll(async () => (await state()).foeHp, { timeout: 10_000 }).toBeLessThan(before.foeHp);
  await expect.poll(async () => (await state()).grounded, { timeout: 10_000 }).toBe(true);
  const after = await state();
  expect(after.stamina).toBe(70); // 特攻でスタミナ 30 を使う（DECISIONS 407・414）
  expect(after.phase).toBe('aiming'); // 特攻しても手番は続く
  expect(after.active).toBe(0);
});


test('ボス戦：編成で「ボス」を選ぶと魔物の巣で大型ボス（4体のどれか）と手下2体が現れる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapNamedIn(page, 'Select', 'battle-settings'); // 戦闘の設定
  await tapNamedIn(page, 'Select', 'enemy-boss'); // 敵：ボス
  await tapNamedIn(page, 'Select', 'settings-ok'); // 決定
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const info = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene?: any }).__battleScene.battle;
    return { stage: b.stage.id, enemies: b.tanks.filter((t: any) => t.team !== 0).map((t: any) => t.defId) };
  });
  expect(info.stage).toBe('lair');
  expect(info.enemies).toHaveLength(3);
  expect(['dragon', 'cyclops', 'golem', 'hydra']).toContain(info.enemies[0]);
});

test('画像素材：manifest にスプライトシートを書くと、その絵で表示され動作ごとにコマが切り替わる', async ({ page }) => {
  await lowQuality(page);
  // テスト用のシートをブラウザ内で作る（8列×6行、1コマ48px。行ごとに色と姿勢を変える）
  await page.goto('about:blank');
  const dataUrl = await page.evaluate(() => {
    const F = 48;
    const cv = document.createElement('canvas');
    cv.width = F * 8;
    cv.height = F * 6;
    const c = cv.getContext('2d')!;
    const colors = ['#4a8a4a', '#3a7ad0', '#d0a030', '#e04040', '#ffffff', '#606060'];
    for (let r = 0; r < 6; r++)
      for (let f = 0; f < 8; f++) {
        const x = f * F;
        const y = r * F;
        c.fillStyle = colors[r];
        c.fillRect(x + 18, y + 14 + (f % 2), 12, 26); // 胴
        c.fillRect(x + 19, y + 4, 10, 10); // 頭
        c.fillStyle = '#000';
        c.fillText(String(f), x + 2, y + 10);
      }
    return cv.toDataURL('image/png');
  });
  const png = Buffer.from(dataUrl.split(',')[1], 'base64');
  await page.route('**/sprites/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ units: { storm: { file: 'test_archer.png', frameWidth: 48, frameHeight: 48 } } }) }));
  await page.route('**/sprites/test_archer.png', (r) => r.fulfill({ contentType: 'image/png', body: png }));
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const view = () =>
    page.evaluate(() => {
      const v = (window as unknown as { __battleScene: any }).__battleScene.views[0];
      return { sheet: v.usesSheet, anim: v.animation, key: v.body.texture.key, frame: Number(v.body.frame.name) };
    });
  const idle = await view();
  expect(idle.sheet).toBe(true);
  expect(idle.key).toBe('sheet_storm');
  expect(idle.anim).toBe('idle');
  expect(idle.frame).toBeLessThan(8);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(695, 465), { steps: 8 });
  await expect.poll(async () => (await view()).anim).toBe('aim');
  expect((await view()).frame).toBeGreaterThanOrEqual(16);
  await page.screenshot({ path: 'e2e/screenshots/sprite-sheet.png' });
  await page.mouse.up(); // 離すと放つ
  await expect.poll(async () => (await view()).anim, { timeout: 5_000 }).toBe('attack');
});

/** TouchEvent の changedTouches を使って、片方だけを離す順序まで再現する。 */
function fireTouches(page: Page) {
  const points = new Map<number, { identifier: number; clientX: number; clientY: number }>();
  return async (type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel' | 'endBoth', identifier: number, x = 1192, y = 630) => {
    const pos = { identifier, clientX: x, clientY: y, pageX: x, pageY: y };
    const up = type === 'touchend' || type === 'touchcancel';
    const changed = type === 'endBoth'
      ? [points.get(identifier)!, ...[...points.values()].filter(p => p.identifier !== identifier)]
      : [up ? points.get(identifier)! : pos];
    if (type === 'endBoth') points.clear();
    else if (up) points.delete(identifier);
    else points.set(identifier, pos);
    await page.evaluate(({ type, changed, active }) => {
      const target = document.querySelector('#game canvas')!;
      const touches = active.map(p => new Touch({ target, ...p }));
      target.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches,
        targetTouches: touches, changedTouches: changed.map(p => new Touch({ target, ...p })) }));
    }, { type: type === 'endBoth' ? 'touchend' : type, changed, active: [...points.values()] });
  };
}

async function holdFire(page: Page) {
  await page.mouse.move(1192, 630);
  await page.mouse.down();
  await page.waitForFunction(() => (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.aiming, null, { timeout: 3000 });
}

test.describe('タッチでの射撃', () => {
  test.use({ hasTouch: true });
  test('発射ボタンを押している指では弦を引かない。1本指だけでは撃たない（DECISIONS 657）', async ({ page, context }) => {
    await startBattle(page, 'practice', '', 'meadow');
    await page.waitForFunction(() => {
      const b = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return b.aimable && b.battle.active?.grounded && b.scene.isActive('Hud');
    });
    const cdp = await context.newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 1192, y = 630) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const read = () => page.evaluate(() => {
      const b = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return { aim: b.aiming, fine: b.aimFine !== null, angle: b.battle.active?.angle, power: b.shownPower, shot: b.lastAim.get(b.battle.tanks[0].id)?.power, shots: b.lastAim.size };
    });
    await touch('touchStart');
    await expect.poll(read).toMatchObject({ aim: true, fine: false, shots: 0 });
    const before = await read();
    await touch('touchMove', 1132, 690);
    await touch('touchMove', 1132, 710);
    await page.waitForTimeout(600);
    expect(await read()).toMatchObject({ aim: true, fine: false, power: 0, angle: before.angle, shots: 0 });
    await touch('touchEnd');
    await expect.poll(read).toMatchObject({ aim: false, fine: false, shots: 0 });
  });

  test('精密狙い：右指で照準に滑らせ、右を離すと取り消し、左を離すと発射（DECISIONS 604）', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ fineHold: 'off' })));
    // 障害物のすぐ手前では着弾までしか表示できない。距離の倍率は射線の開けた草原で測る。
    await startBattle(page, 'practice', '', 'meadow');
    await page.waitForFunction(() => {
      const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return s.aimable && s.battle.active?.grounded && s.scene.isActive('Hud');
    });
    // 練習場の全軌道を切り、通常戦闘と同じ条件で指を動かさずに精密へ切り替える。
    await page.evaluate(() => {
      (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.showPrediction = false;
    });
    const hud = () => page.evaluate(() => {
      const h = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Hud');
      const zone = h.children.getByName('aim-pull');
      const b = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      const { preview } = b as unknown as { preview: { paths: { x: number; y: number }[][] } | null };
      const distance = preview?.paths[0].reduce((sum, p, i, path) =>
        i === 0 ? sum : sum + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y), 0) ?? 0;
      return { arrow: !!b.children.getByName('aim-arrow'), distance,
        // 角度・力の札は DECISIONS 647 でやめた。同じ値を戦闘から読む
        visible: b.focusing, text: (b.battle.active?.angle ?? 0).toFixed(1) + '°\n力 ' + b.shownPower,
        readout: !!h.children.getByName('aim-readout'), ready: zone?.input?.enabled, zoom: b.zoomLevel,
        fine: b.aimFine !== null, angle: b.battle.active?.angle, shots: b.lastAim.size };
    });
    const airAlpha = () => page.evaluate(() => {
      const b = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return (b.children.getByName('stage-air') as import('phaser').GameObjects.Graphics).alpha;
    });
    expect(await airAlpha()).toBe(1);
    const touch = fireTouches(page);
    const initial = await hud();
    for (const cancel of [true, false]) {
      await touch('touchstart', 1);
      await expect.poll(hud).toMatchObject({ ready: true, visible: true, fine: false, readout: false });
      await touch('touchstart', 2, 760, 320);
      await touch('touchmove', 2, 630, 450);
      await expect.poll(hud).toMatchObject({ angle: 45, visible: true, arrow: false, shots: 0, text: '45.0°\n力 94.5' });
      await expect.poll(airAlpha).toBeCloseTo(0.28);
      await expect.poll(async () => (await hud()).distance).toBeGreaterThan(0);
      const { zoom, distance } = await hud();
      await page.screenshot({ path: 'e2e/screenshots/bow-scope.png' });
      await touch('touchmove', 1, 1060, 562);
      await expect.poll(hud).toMatchObject({ fine: true, distance: expect.closeTo(distance * 1.5, 5), text: '45.0°\n力 94.5' });
      await touch('touchmove', 2, 630, 470);
      await expect.poll(hud).toMatchObject({ fine: true, angle: 46.4, zoom, arrow: false, text: '46.4°\n力 100' });
      await page.screenshot({ path: 'e2e/screenshots/arch532-precision.png' });
      await touch('touchend', cancel ? 1 : 2);
      await expect.poll(hud).toMatchObject({ ready: false, fine: false, visible: false, shots: cancel ? 0 : 1 });
      await touch('touchend', cancel ? 2 : 1);
      expect((await hud()).shots).toBe(cancel ? 0 : 1);
      if (cancel) expect((await hud()).angle).toBe(initial.angle);
    }
  });
});

test('セミリアルタイム：ゲージが満ちたキャラから動き、動いている間はゲージが止まる。戦場をなぞって視点移動、長押しして引いて放つ', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false })));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.atb)).toBe(true);
  // 狙いの要るわざを持つ味方の番まで進める（狙わないわざのキャラは待機）
  for (let i = 0; i < 12; i++) {
    await page.waitForFunction(() => (window as unknown as { __battleScene: any }).__battleScene.isPlayerTurn, null, { timeout: 60_000 });
    if (await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.aimable)) break;
    await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cmdEndTurn());
  }
  // 自分の番の間は時計が止まる（ほかのゲージは溜まらない。DECISIONS 243）
  const c0 = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.clock);
  await page.evaluate((c) => ((window as unknown as { __c0: number }).__c0 = c), c0);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.clock)).toBe(c0);
  // 戦場のドラッグは視点の移動だけ（狙いは発射ボタンだけ）：角度は変わらず、視点が動く
  const box = (await page.locator('#game canvas').boundingBox())!;
  const sx = box.width / 1280;
  // 番の始めにカメラが手番のキャラへ寄る間（focus）は、なぞっても視点が動かないので、それが終わるのを待つ
  await page.waitForFunction(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; return !s.focus || s.time.now >= s.focus.until; });
  await page.waitForTimeout(400); // カメラが寄り切るまで
  const before = await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; const a = s.battle.active; return { angle: a.angle, facing: a.facing, sx: s.cameras.main.scrollX }; });
  // 視点が端に当たっていると片方へは動かないので、左へなぞって動かなければ右へもなぞる
  for (const [x0, x1] of [[700, 450], [450, 950]]) {
    await page.mouse.move(box.x + x0 * sx, box.y + 300 * sx);
    await page.mouse.down();
    await page.mouse.move(box.x + x1 * sx, box.y + 300 * sx, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    if ((await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cameras.main.scrollX)) !== before.sx) break;
  }
  const after = await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; const a = s.battle.active; return { angle: a.angle, facing: a.facing, sx: s.cameras.main.scrollX }; });
  expect(after.angle).toBe(before.angle);
  expect(after.facing).toBe(before.facing);
  expect(after.sx).not.toBe(before.sx);
  await holdFire(page);
  await page.mouse.move(1132, 690, { steps: 4 });
  const aim2 = await page.evaluate(() => {
    const a = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene.battle.active!;
    return { angle: a.angle, facing: a.facing, power: a.power };
  });
  expect(aim2).toEqual({ facing: 1, angle: 45, power: 43.5 });
  await page.screenshot({ path: 'e2e/screenshots/atb.png' });
  await page.mouse.up();
  // 前回の角度・強さが残る（次の番で印が出る）
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.lastAim.size)).toBe(1);
  // 撃った後はゲージが溜まる間に時計が進む。ゲージが同時に満ちていた味方の番がすぐ来たら（時計は止まったまま）、その番は待機して先へ
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const s = (window as unknown as { __battleScene: any }).__battleScene;
          if (s.isPlayerTurn && s.battle.clock <= (window as unknown as { __c0: number }).__c0) s.cmdEndTurn();
          return s.battle.clock;
        }),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(c0);
});

test('遠征：地図のマスを選ぶと戦闘、勝つとHPを持ったまま地図へ戻り、祝福を選べる。続きは保存される', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=3');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '3-6');
  await tapLogical(page, 940, 264); // 遠征（メニュー2段目）
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Expedition'));
  // 出発前の画面（目玉の伝説の装備・宝箱の確率。DECISIONS 473）→ 出発する
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/expedition-departure.png' });
  await tapLogical(page, 640, 630);
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1') ?? '{}').run?.briefed)).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/expedition-map.png' });
  await tapNamedIn(page, 'Expedition', 'exp-featured');
  await tapNamedIn(page, 'Expedition', 'modal-close');
  await tapNamedIn(page, 'Expedition', 'exp-retreat');
  await tapNamedIn(page, 'Expedition', 'retreat-cancel');
  expect((await saveData(page)).run?.briefed).toBe(true);
  // 最初に行けるマス（1階の上のマス）
  const pos = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Expedition');
    const z = sc.children.list.find((o: any) => typeof o.name === 'string' && o.name.startsWith('node-'));
    return { x: z.x, y: z.y };
  });
  await tapLogical(page, pos.x, pos.y); // マスの説明が開く
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/expedition-node.png' });
  await tapNamedIn(page, 'Expedition', 'node-go'); // 進む（絵の有無で位置が違う）
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle?.setup?.units);
  // 敵を全員倒したことにして勝つ（味方は少し傷を負う）
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    b.tanks[0].hp = Math.round(b.tanks[0].maxHp * 0.5);
    // 念のため、全員が倒れるまで繰り返す（起き上がる敵は DECISIONS 670 でいなくなった）
    for (let k = 0; k < 3 && b.tanks.some((t: any) => t.team !== 0 && t.alive); k++) for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  await revealRewards(page);
  await tapNamedIn(page, 'Result', 'to-expedition');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Expedition'));
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1') ?? '{}').run);
  const r1 = await saved();
  expect(r1.visited).toHaveLength(1);
  expect(r1.party[0].hp).toBeCloseTo(0.5, 1);
  expect(r1.gold).toBeGreaterThan(0);
  expect(r1.pending.choices).toHaveLength(3);
  await page.screenshot({ path: 'e2e/screenshots/expedition-blessing.png' });
  await tapLogical(page, 340, 360); // 1つ目の祝福
  await expect.poll(async () => (await saved()).blessings.length).toBe(1);
  expect((await saved()).pending).toBeNull();
});

/** 敵と味方の実際のスプライトが、武器も含めて幕より手前に残る。 */
async function expectSpecialBehindUnits(page: Page, effects: string[], wide = false) {
  const actors = await page.evaluate(names => {
    type BattleView = {
      children: Phaser.GameObjects.DisplayList;
      cameras: Phaser.Cameras.Scene2D.CameraManager;
      views: { body: Phaser.GameObjects.Image; barrel: Phaser.GameObjects.Image }[];
    };
    const b = (window as unknown as { __battleScene: BattleView }).__battleScene;
    const layers = names.map(name => (b.children.getByName(name) as Phaser.GameObjects.Container | null)?.depth ?? Infinity);
    return b.views.map(({ body, barrel }) => ({
      above: layers.every(z => z < body.depth && z < barrel.depth),
      visible: body.visible && body.alpha === 1,
      inFrame: b.cameras.main.worldView.contains(body.x, body.y - body.displayHeight / 2),
    }));
  }, effects);
  expect(actors.length).toBeGreaterThanOrEqual(2);
  for (const actor of actors) {
    expect(actor.above).toBe(true);
    if (wide) expect(actor).toMatchObject({ visible: true, inFrame: true });
  }
}

test('開幕のクールタイム：フローラは開花だけ使え、全技準備中なら待機で順に解禁される', async ({ page }) => {
  type Win = { __battleScene: import('../src/ui/BattleScene').BattleScene };
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'flower_fairy', pilotId: null }], allyControl: 'all',
      difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  const state = () => page.evaluate(() => {
    const s = (window as unknown as Win).__battleScene;
    if (!s?.isPlayerTurn) return null;
    const hud = s.scene.get('Hud');
    const waits = [0, 1, 2].map(i => {
      const t = hud.children.getByName('skill-wait-' + i) as Phaser.GameObjects.Text;
      return t?.visible ? t.text : '';
    });
    return { waits, waiting: s.waitingForSkills, weapon: s.battle.active!.weaponId, shots: s.battle.active!.stats.shots };
  });
  await expect.poll(state).toEqual({ waits: ['あと1ターン', 'あと1ターン', ''], waiting: false, weapon: 'bloom', shots: 0 });
  // 全員に初手を用意したので、全技が使用直後の場合も別に作って待機操作を確認する。
  await page.evaluate(() => {
    const t = (window as unknown as Win).__battleScene.battle.active!;
    t.turnCd = { sleep_pollen: 2, repair: 1, bloom: 2 };
    t.weaponId = 'sleep_pollen';
  });
  const first = { waits: ['あと2ターン', 'あと1ターン', 'あと2ターン'], waiting: true, weapon: 'sleep_pollen', shots: 0 };
  await expect.poll(state).toEqual(first);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => {
    const s = (window as unknown as Win).__battleScene;
    const icon = s.children.getByName('type-special') as Phaser.GameObjects.Image;
    const me = s.battle.active!;
    return icon.visible && icon.x < me.x && icon.y < me.y - s.battle.defOf(me).hitbox.h;
  })).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/skill-wait.png' });
  await tapNamedIn(page, 'Hud', 'weapon-2');
  await tapLogical(page, 1192, 630);
  expect(await state()).toEqual(first);
  await tapNamedIn(page, 'Hud', 'end-turn');
  await expect.poll(state).toEqual({ waits: ['あと1ターン', '', 'あと1ターン'], waiting: false, weapon: 'repair', shots: 0 });
  await tapNamedIn(page, 'Hud', 'end-turn');
  await expect.poll(async () => (await state())?.waits).toEqual(['', '', '']);
  await tapNamedIn(page, 'Hud', 'weapon-2');
  expect((await state())?.weapon).toBe('bloom');
});

test('フローラの開花：種と効果、回復量を選んだわざに合わせて切り替える', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, tutorial: { battle: 2 } }));
  });
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'flower_fairy', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await waitForOwnSkills(page);
  type WindowBattle = { __battleScene: import('../src/ui/BattleScene').BattleScene };
  const hints = () => page.evaluate(() => (window as unknown as WindowBattle).__battleScene.children.list
    .filter((o): o is Phaser.GameObjects.Text => o.name === 'flower-hint' && (o as Phaser.GameObjects.Text).visible).map(o => o.text));
  const select = (i: number) => page.evaluate(index => (window as unknown as WindowBattle).__battleScene.cmdWeapon(index), i);
  await page.evaluate(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    const foe = s.battle.tanks[1];
    foe.flowerSeeds = { 0: 2, 2: 1 };
    foe.asleep = true;
    foe.poison = { damage: 40, turns: 2, sourceId: 0 };
  });
  await select(0);
  await expect.poll(hints).toEqual(['種×2']);
  await select(2);
  await expect.poll(hints).toEqual(['弱体×2']);
  await page.waitForTimeout(650);
  await page.screenshot({ path: 'e2e/screenshots/flower-bloom.png' });
  await select(1);
  await expect.poll(hints).toEqual(['回復＋24%']);
  await page.screenshot({ path: 'e2e/screenshots/flower-heal.png' });
  await page.evaluate(() => { (window as unknown as WindowBattle).__battleScene.battle.tanks[1].flowerSeeds = {}; });
  await expect.poll(hints).toEqual([]);
  await tapNamedIn(page, 'Hud', 'weapon-2');
  await expect.poll(hints).toEqual(['弱体×2']);
  const hp = await page.evaluate(() => (window as unknown as WindowBattle).__battleScene.battle.tanks[1].hp);
  await tapNamedIn(page, 'Hud', 'weapon-2');
  await page.waitForFunction(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    return (s.battle.bloomProgress ?? 0) > 0.58 && !!(s.children.getByName('hero-special') as Phaser.GameObjects.Container)?.getByName('skill-film-flower');
  });
  expect(await page.evaluate(() => (window as unknown as WindowBattle).__battleScene.battle.tanks[1].hp)).toBe(hp);
  await expectSpecialBehindUnits(page, ['hero-special'], true);
  await page.screenshot({ path: 'e2e/screenshots/flower-open.png' });
  await page.waitForFunction(() => !(window as unknown as WindowBattle).__battleScene.children.getByName('hero-special'));
  expect(await page.evaluate(() => (window as unknown as WindowBattle).__battleScene.battle.tanks[1].hp)).toBeLessThan(hp);
});

for (const [id, form, motif] of [['glen', 'glen_drake', 'drake'], ['setsuna', 'setsuna_wolf', 'wolf']] as const) {
  test('場で変身して大技を放つ ' + id, async ({ page }) => {
    type Win = { __battleScene: import('../src/ui/BattleScene').BattleScene };
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && r.url().includes('/sprites/')) errors.push(r.url()); });
    await lowQuality(page);
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    await page.evaluate(tankId => {
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      g.scene.stop('Title');
      g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId, pilotId: null }], allyControl: 'all',
        difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
    }, id);
    const ownsTurn = () => page.waitForFunction(() => (window as unknown as Win).__battleScene?.isPlayerTurn);
    const texture = () => page.evaluate(() =>
      (window as unknown as { __battleScene: { views: { body: Phaser.GameObjects.Image }[] } }).__battleScene.views[0].body.texture.key);
    await ownsTurn();
    await waitForOwnSkills(page);
    await page.waitForTimeout(650);
    expect(await texture()).toBe('sheet_' + id);
    await tapNamedIn(page, 'Hud', 'weapon-2');
    expect(await page.evaluate(() => {
      const b = (window as unknown as Win).__battleScene.battle, a = b.active!;
      return a.weaponId === b.defOf(a).weapons[2];
    })).toBe(false);
    await page.evaluate(() => {
      const s = (window as unknown as Win).__battleScene;
      s.setZoom(2, true);
      s.cmdWeapon(1);
      s.cmdFire();
    });
    await expect.poll(texture, { timeout: 3500 }).toBe('sheet_form:' + form);
    await page.waitForTimeout(320);
    await page.screenshot({ path: 'e2e/screenshots/form-' + id + '.png' });
    await page.waitForFunction(() => {
      const s = (window as unknown as Win).__battleScene;
      return !s.battle.projectiles.length && s.isPlayerTurn;
    }, null, { timeout: 18000 });
    await page.evaluate(() => {
      const s = (window as unknown as Win).__battleScene, t = s.battle.active!;
      if (!s.battle.canAfford(t, s.battle.defOf(t).weapons[2])) s.cmdEndTurn();
    });
    await ownsTurn();
    expect(await texture()).toBe('sheet_form:' + form);
    await page.evaluate(hero => {
      const s = (window as unknown as Win).__battleScene;
      const [me, foe] = s.battle.tanks;
      if (hero === 'glen') {
        // 右上の足場。扇の途中で命中する距離に置く。
        foe.x = me.x + 340;
        foe.y = s.battle.terrain.firstSolidBelow(foe.x, 0);
      } else {
        foe.x = me.x + 120;
        foe.y = s.battle.terrain.firstSolidBelow(foe.x, me.y - 70);
      }
    }, id);
    // 次の手番で操作ボタンの作り直しが済んでから、大技を選ぶ。
    await page.waitForFunction(() => {
      const s = (window as unknown as Win).__battleScene;
      const button = s.scene.get('Hud').children.getByName('weapon-2') as Phaser.GameObjects.Container | null;
      return button && button.alpha > .3;
    }, null, { timeout: 5000 });
    await tapNamedIn(page, 'Hud', 'weapon-2');
    await page.evaluate(hero => {
      const s = (window as unknown as Win).__battleScene;
      if (hero === 'glen') {
        s.aiming = true;
        s.aimSet(29);
        s.cmdSetPower(100);
      }
    }, id);
    await page.waitForTimeout(1350);
    await page.screenshot({ path: 'e2e/screenshots/' + motif + '-guide.png' });
    const before = await page.evaluate(() => (window as unknown as Win).__battleScene.battle.tanks[1].hp);
    if (id === 'setsuna') {
      await tapNamedIn(page, 'Hud', 'weapon-2');
    } else {
      await page.evaluate(() => (window as unknown as Win).__battleScene.cmdFire());
      const angle = await page.waitForFunction(() => {
        const s = (window as unknown as Win).__battleScene;
        const fx = s.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
        const film = fx?.getByName('skill-film-drake') as Phaser.GameObjects.Image | null;
        return film && Number(film.frame.name) >= 2 && film.rotation;
      });
      expect(await angle.jsonValue()).toBeCloseTo(-29 * Math.PI / 180);
      expect(await page.evaluate(() => (window as unknown as Win).__battleScene.battle.tanks[1].hp)).toBe(before);
    }
    await page.waitForFunction(key => {
      const s = (window as unknown as Win).__battleScene;
      const fx = s.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
      const movie = fx?.getByName('skill-film-' + key) as Phaser.GameObjects.Image | null;
      return !!movie && Number(movie.frame.name) >= 10;
    }, motif, { timeout: 5000 });
    expect(await page.evaluate(([key, shape]) => {
      const s = (window as unknown as Win).__battleScene;
      const fx = s.children.getByName('hero-special') as Phaser.GameObjects.Container;
      return !!fx.getByName('signature-' + key) || s.textures.exists('sheet_form:' + shape + '_roar');
    }, [motif, form])).toBe(false);
    await page.waitForTimeout(215);
    await expectSpecialBehindUnits(page, ['hero-special']);
    await page.screenshot({ path: 'e2e/screenshots/roar-' + id + '.png' });
    await page.waitForFunction(() => {
      const s = (window as unknown as Win).__battleScene;
      return !s.children.getByName('hero-special') && !s.cinematic && s.specialHudAlpha === 1;
    });
    expect(await page.evaluate(() => (window as unknown as Win).__battleScene.battle.tanks[1].hp)).toBeLessThan(before);
    await page.evaluate(() => { (window as unknown as Win).__battleScene.battle.zones.length = 0; });
    await expect.poll(texture).toBe('sheet_' + id);
    expect(errors).toEqual([]);
  });
}

// 全10人を同じ地形で実際に発動し、代表技と絵の取り違えや演出の残りを検知する。
for (const [hero, weapon, motif] of [
  ['abyss_knight', 'abyss_call', 'abyss'],
  ['marionetta', 'grand_finale', 'curtain'],
  ['harmonia', 'encore', 'lyre'],
  ['flag_captain', 'banner_call', 'banner'],
  ['storm_dragoon', 'thunder_spear', 'spear'],
  ['zakar', 'meteor', 'skull'],
  ['life_mage', 'life_flame', 'phoenix'],
  ['star_princess', 'star_gate', 'stars'],
  ['olga', 'rally', 'tome'],
  ['seraph_knight', 'sanctuary', 'wings'],
] as const) {
  test('SSR専用演出 ' + hero + ' の ' + weapon, async ({ page }) => {
    type WindowBattle = { __battleScene: import('../src/ui/BattleScene').BattleScene };
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await lowQuality(page);
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    await page.evaluate(id => {
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      g.scene.stop('Title');
      const team = [id, ...(id === 'harmonia' || id === 'flag_captain' ? ['storm'] : [])].map(tankId => ({ tankId, pilotId: null }));
      g.scene.start('Battle', { config: { mode: team.length > 1 ? 'vsAi' : 'practice', team, allyControl: 'all',
        difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
    }, hero);
    await page.waitForFunction(id => {
      const s = (window as unknown as WindowBattle).__battleScene;
      if (!s?.isPlayerTurn) return false;
      if (s.battle.active?.defId === id) return true;
      s.cmdEndTurn(); // 味方が先に動く場合は待機して発動者の番まで進める。
      return false;
    }, hero, { timeout: 25000 });
    await page.waitForTimeout(700);
    // 着弾（無ければ放つ瞬間）にドットの炸裂が一度出る。短い炸裂もあるので発動前から毎コマ見張る。
    await page.evaluate(key => {
      const w = window as unknown as WindowBattle & { __burstSeen?: boolean };
      w.__burstSeen = false;
      const until = performance.now() + 15000;
      const tick = () => {
        const root = w.__battleScene.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
        if ((root?.getByName(key) as Phaser.GameObjects.Sprite | null)?.visible) w.__burstSeen = true;
        else if (performance.now() < until) requestAnimationFrame(tick);
      };
      tick();
    }, 'skill-px-' + motif + '-burst');
    const info = await page.evaluate(id => {
      const s = (window as unknown as WindowBattle).__battleScene;
      const b = s.battle, a = b.active!;
      a.turnCd = {}; // 専用演出の検証用。発動者・位置と合わせて技の準備も固定する。
      const ally = b.tanks.find(t => t.team === a.team && t !== a);
      if (ally) {
        ally.lastActSeq = 1;
        ally.x = a.x + 50;
        ally.y = a.y;
      }
      s.setZoom(1.5, true);
      if (id === 'thunder_spear' || id === 'banner_call') {
        for (let i = 0; i < 3 && s.atbSpeed !== 3; i++) s.cycleAtbSpeed();
      }
      const index = b.defOf(a).weapons.indexOf(id);
      if (index >= 0) {
        s.cmdWeapon(index);
        s.cmdFire();
      }
      return { hero: a.defId, index };
    }, weapon);
    expect(info.hero).toBe(hero);
    expect(info.index).toBeGreaterThanOrEqual(0);
    // 溜めの魔法陣（足元）→ 映像 → 着弾のドット炸裂。どれも同じ演出の箱の中。
    await page.waitForFunction(([key, caster]) => {
      const root = (window as unknown as WindowBattle).__battleScene.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
      const sigil = root?.getByName(key) as Phaser.GameObjects.Sprite | null;
      const band = (window as unknown as WindowBattle).__battleScene.children.getByName('ssr-portrait-strike') as Phaser.GameObjects.Container | null;
      const face = band?.getByName('strike-face') as Phaser.GameObjects.Image | null;
      return !!sigil?.visible && sigil.alpha > .3 && face?.texture.key === 'portrait_' + caster;
    }, ['skill-px-' + motif + '-sigil', hero], { timeout: 4000 });
    await page.waitForFunction(key => {
      const s = (window as unknown as WindowBattle).__battleScene;
      const root = s.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
      const movie = root?.getByName(key) as Phaser.GameObjects.Image | null;
      return movie && movie.texture.key === key && movie.alpha > .8 && Number(movie.frame.name) >= 10;
    }, 'skill-film-' + motif, { timeout: 4000 });
    await expectSpecialBehindUnits(page, ['hero-special']);
    const covered = () => page.evaluate(() => {
      const scene = (window as unknown as WindowBattle).__battleScene;
      return scene.scene.get('Hud').children.getByName('special-cover')?.input?.enabled;
    });
    expect(await covered()).toBe(true);
    await page.screenshot({ path: 'e2e/screenshots/ssr-' + motif + '.png' });
    await page.waitForFunction(key => {
      const root = (window as unknown as WindowBattle).__battleScene.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
      const burst = root?.getByName(key) as Phaser.GameObjects.Sprite | null;
      if (!burst?.visible || Number(burst.frame.name) < 3) return !root;
      (window as unknown as { __game: Phaser.Game }).__game.loop.sleep(); // 炸裂の途中で止めて撮る
      return true;
    }, 'skill-px-' + motif + '-burst', { timeout: 4000, polling: 'raf' });
    await page.screenshot({ path: 'e2e/screenshots/ssr-' + motif + '-px.png' });
    await page.evaluate(() => (window as unknown as { __game: Phaser.Game }).__game.loop.wake());
    await page.waitForFunction(() => {
      const s = (window as unknown as WindowBattle).__battleScene;
      return !s.children.getByName('hero-special') && !s.cinematic && s.specialHudAlpha === 1;
    }, null, { timeout: 6000 });
    await expect.poll(covered).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { __burstSeen?: boolean }).__burstSeen)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('SSRの大技：セラフィナは聖域を張ると白く光り、開始前の倍率に戻る', async ({ page }) => {
  type WindowBattle = { __battleScene: import('../src/ui/BattleScene').BattleScene };
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'seraph_knight', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await waitForOwnSkills(page);
  await page.waitForTimeout(850);
  await page.evaluate(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    s.setZoom(1.5, true);
    s.cmdWeapon(2);
    s.cmdFire();
  });
  await page.waitForFunction(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    return s.children.getByName('hero-special') && s.cameras.main.zoom > 1.6;
  }, null, { timeout: 6000 });
  await expectSpecialBehindUnits(page, ['hero-special']);
  await page.screenshot({ path: 'e2e/screenshots/seraph-special.png' });
  await page.waitForFunction(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    return !s.children.getByName('hero-special') && !s.cinematic && Math.abs(s.cameras.main.zoom - 1.5) < 0.02;
  }, null, { timeout: 6000 });
});

test('ヒバナの夜空の千輪：3つ目のわざで花火が開き、演出とカメラが元に戻る', async ({ page }) => {
  type WindowBattle = { __battleScene: import('../src/ui/BattleScene').BattleScene };
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'firework_maker', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await waitForOwnSkills(page);
  await page.waitForTimeout(850);
  await tapNamedIn(page, 'Hud', 'weapon-2');
  await expect.poll(async () => (await snap(page))?.weapon).toBe('night_fireworks');
  expect(await page.evaluate(() => (window as unknown as WindowBattle).__battleScene.textures.exists('icon_night_fireworks'))).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/hibana-skills.png' });
  await page.evaluate(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    s.setZoom(2, true);
    s.battle.apply({ type: 'aim', angle: 45 });
    s.battle.apply({ type: 'power', power: 60 });
    s.cmdFire();
  });
  await page.waitForFunction(() => !!(window as unknown as WindowBattle).__battleScene.children.getByName('hero-special'), null, { timeout: 12000 });
  await page.waitForFunction(() => {
    const root = (window as unknown as WindowBattle).__battleScene.children.getByName('hero-special') as Phaser.GameObjects.Container;
    const night = root?.getByName('skill-film-night') as Phaser.GameObjects.Image;
    return night && Number(night.frame.name) >= 13;
  });
  await expectSpecialBehindUnits(page, ['hero-special'], true);
  await page.screenshot({ path: 'e2e/screenshots/hibana-night.png' });
  await page.waitForFunction(() => {
    const s = (window as unknown as WindowBattle).__battleScene;
    return !s.children.getByName('hero-special') && !s.cinematic && Math.abs(s.cameras.main.zoom - s.userZoom) < 0.02;
  }, null, { timeout: 10000 });
});

test('ターゲット：狙う時に自分と敵が見える視野へ（指定しなければいちばん近い敵、タップで指定した敵を優先）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'storm', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(1500);
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height] as const;
  // ターゲット無し：狙うと、いちばん近い敵と自分が見える視野へ（ターゲットは指定されないまま）
  const inView = () => page.evaluate(() => {
    const s = (window as unknown as { __battleScene: any }).__battleScene;
    const v = s.cameras.main.worldView;
    const inV = (t: any) => t.x >= v.x && t.x <= v.right && t.y >= v.y && t.y <= v.bottom;
    return inV(s.battle.tanks[0]) && inV(s.battle.tanks[1]);
  });
  await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; s.setZoom(2, true); s.lookAt(s.battle.tanks[0].x - 300, s.battle.tanks[0].y); });
  await page.waitForTimeout(600);
  expect(await inView()).toBe(false);
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(870, 450), { steps: 6 });
  await page.waitForTimeout(900);
  expect(await inView()).toBe(true);
  // 敵は画面の右端より内側に映る（引きは2体が入る最低限。引きの輪は半透明なので、その下でもよい）
  const foeSx = await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; const c = s.cameras.main; return (s.battle.tanks[1].x - c.worldView.x) * c.zoom; });
  expect(foeSx).toBeLessThanOrEqual(1250);
  expect(foeSx).toBeGreaterThanOrEqual(30);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.targetId)).toBeNull();
  await page.mouse.move(...at(801, 391), { steps: 4 });
  await page.mouse.up();
  // 敵が画面に入るように引いてからタップ（スクロールしてもカメラが追うので位置は直前に計算）
  await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; const f = s.battle.tanks[1]; s.setZoom(1, true); s.lookAt(f.x, f.y - 20); });
  await page.waitForTimeout(800);
  const foe = await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; const f = s.battle.tanks[1]; const c = s.cameras.main; return { x: (f.x - c.worldView.x) * c.zoom, y: (f.y - 12 - c.worldView.y) * c.zoom }; });
  await tapLogical(page, foe.x, foe.y);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.targetId)).toBe(1);
  // 狙うと、自分と敵の両方が見える視野へ
  await page.mouse.move(...at(800, 390));
  await page.mouse.down();
  await page.mouse.move(...at(870, 450), { steps: 6 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'e2e/screenshots/target.png' });
  const both = await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: any }).__battleScene;
    const v = s.cameras.main.worldView;
    const inV = (t: any) => t.x >= v.x && t.x <= v.right && t.y >= v.y && t.y <= v.bottom;
    return inV(s.battle.tanks[0]) && inV(s.battle.tanks[1]);
  });
  expect(both).toBe(true);
  await page.mouse.move(...at(801, 391), { steps: 4 });
  await page.mouse.up();
});


async function startNinjaPractice(page: Page, id: 'shino' | 'phantom' | 'cat_blades' | 'setsuna' | 'glen') {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false })));
  await page.goto('/?trial=' + id);
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(tankId => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId, pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'meadow', seed: 11 } });
  }, id);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: import('../src/ui/BattleScene').BattleScene }).__battleScene?.battle);
  type Scene = import('../src/ui/BattleScene').BattleScene;
  const state = () => page.evaluate(() => {
    const s = (window as unknown as { __battleScene: Scene }).__battleScene;
    const t = s.battle.tanks[0];
    const hud = s.scene.get('Hud');
    return { ready: s.isPlayerTurn && !s.battle.actionUsed(t) && t.grounded, id: t.defId, weapon: t.weaponId, shots: t.stats.shots,
      damage: t.stats.damageDealt, charge: !!s.powerCharge, power: t.power, x: t.x, fine: s.aimFine !== null,
      leaps: s.battle.eventLog.filter(e => e.type === 'leap' && e.unitId === t.id).length,
      // 取り消しボタンは DECISIONS 647 でやめた（常に無い）
      cancel: !!hud.children.getByName('aim-cancel'), aiming: s.aiming };
  });
  await expect.poll(async () => (await state()).ready).toBe(true);
  await page.waitForTimeout(900);
  return state;
}

test.describe('忍者の誤発防止', () => {
  test.use({ hasTouch: true });
  for (const id of ['shino', 'phantom', 'cat_blades'] as const) {
    test(id + ' は短いタップで発動せず、押して構えて引いた指を離すと発動（DECISIONS 671）', async ({ page }) => {
      const state = await startNinjaPractice(page, id);
      const { power, x } = await state();
      await tapNamedIn(page, 'Hud', 'fire-btn');
      await tapNamedIn(page, 'Hud', 'fire-btn');
      expect(await state()).toMatchObject({ aiming: false, shots: 0, charge: false, power, x });
      const touch = fireTouches(page);
      await touch('touchstart', 1);
      await expect.poll(state).toMatchObject({ aiming: true, cancel: false });
      await touch('touchstart', 2, 710, 390);
      await touch('touchmove', 2, 580, 460);
      await expect.poll(state).toMatchObject({ fine: true });
      await touch('touchmove', 2, 580, 490);
      const cat = id === 'cat_blades';
      expect(await state()).toMatchObject({ shots: 0, leaps: 0, aiming: true, power: cat ? 84 : power, x });
      await touch('touchend', 2);
      await expect.poll(state).toMatchObject({ aiming: false, shots: cat ? 0 : 1, charge: false, leaps: cat ? 1 : 0 });
      await touch('touchend', 1);
      await expect.poll(state).toMatchObject({ shots: cat ? 0 : 1, charge: false, leaps: cat ? 1 : 0 });
    });
  }
});

test('シノは紅月一閃Lv5だけで開幕から大技を選べる', async ({ page }) => {
  await page.addInitScript(xp => localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
    version:1, starRule:2, gearRule:2, units:[{uid:'u1',tank:'shino',xp,stars:5,skills:{smoke_flash:5}}],
    team:[{tank:'shino',unit:'u1'}], tutorial:{battle:2},
  })), xpForLevel(25));
  const state = await startNinjaPractice(page, 'shino');
  await tapNamedIn(page,'Hud','weapon-1');
  expect((await state()).weapon).toBe('iai');
  await tapNamedIn(page,'Hud','weapon-2');
  await expect.poll(state).toMatchObject({weapon:'smoke_flash', shots:0, ready:true});
});

test.describe('シノの実戦', () => {
test.use({ hasTouch: true });
test('シノ：構え直し・取り消し・離して発動、煙幕・紅月一閃の単体攻撃と暗転', async ({ page }) => {
  type Scene = import('../src/ui/BattleScene').BattleScene;
  const state = await startNinjaPractice(page, 'shino');
  await waitForOwnSkills(page);
  expect(await state()).toMatchObject({ id: 'shino', weapon: 'iai' });
  const scale = await page.evaluate(() => {
    const scene = (window as unknown as { __battleScene: { views: { body: { scaleY: number } }[] } }).__battleScene;
    return scene.views[0].body.scaleY;
  });
  expect(scale).toBeCloseTo(0.5 * 1.091, 4);
  await page.screenshot({ path: 'e2e/screenshots/shino-aim.png' });
  const { power, x } = await state();
  await holdFire(page);
  await expect.poll(state).toMatchObject({ aiming: true, cancel: false, shots: 0, power, x });
  await page.screenshot({ path: 'e2e/screenshots/shino-ready.png' });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect.poll(state).toMatchObject({ aiming: false, cancel: false, shots: 0, power, x });
  await tapNamedIn(page, 'Hud', 'weapon-1');
  await expect.poll(state).toMatchObject({ charge: false, shots: 0, weapon: 'smoke_step' });
  await holdFire(page);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await tapNamedIn(page, 'Hud', 'weapon-0');
  await expect.poll(state).toMatchObject({ charge: false, shots: 0, weapon: 'iai' });
  await holdFire(page);
  await page.mouse.up();
  await expect.poll(state).toMatchObject({ shots: 0, aiming: false, cancel: false });
  const touch = fireTouches(page);
  await touch('touchstart', 1);
  await expect.poll(state).toMatchObject({ aiming: true });
  await touch('touchstart', 2, 710, 390);
  await touch('touchmove', 2, 580, 460);
  await touch('touchend', 2);
  await touch('touchend', 1);
  await expect.poll(async () => (await state()).shots).toBe(1);
  expect((await state()).charge).toBe(false);
  await expect.poll(async () => (await state()).ready, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(400);
  await tapNamedIn(page, 'Hud', 'weapon-2');
  expect((await state()).weapon).toBe('smoke_flash');
  const damageBefore = (await state()).damage;
  const hpBefore = await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: Scene }).__battleScene;
    const b = s.battle, t = b.tanks[0];
    const enemy = b.tanks.find(o => o.team !== t.team)!;
    Object.assign(enemy, { x: t.x + 52, y: t.y });
    b.apply({ type: 'face', facing: 1 });
    b.apply({ type: 'aim', angle: 0 });
    b.apply({ type: 'power', power: 90 });
    s.cmdFire();
    return enemy.hp;
  });
  const flashState = () => page.evaluate(() => {
    const s = (window as unknown as { __battleScene: Scene }).__battleScene;
    const b = s.battle;
    return { hp: b.tanks[1].hp, damage: b.tanks[0].stats.damageDealt, cut: !!s.children.getByName('shino-cut') };
  });
  await page.waitForFunction(() => {
    const s = (window as unknown as { __battleScene: Scene }).__battleScene;
    return (s.battle.flashProgress ?? 0) >= 0.45 && s.children.getByName('shino-cut') && s.children.getByName('skill-film-moon');
  }, null, { timeout: 8000 });
  expect(await flashState()).toEqual({ hp: hpBefore, damage: damageBefore, cut: true });
  await expectSpecialBehindUnits(page, ['shino-veil', 'shino-cut']);
  await page.screenshot({ path: 'e2e/screenshots/shino-flash.png' });
  await expect.poll(async () => (await flashState()).damage).toBeGreaterThan(damageBefore);
  const after = await flashState();
  expect(after.cut).toBe(false);
  expect(after.hp).toBeLessThan(hpBefore);
  await page.waitForFunction(() => !(window as unknown as { __battleScene: Scene }).__battleScene.children.getByName('shino-veil'));
});
});

test('勝利の主役：分割立ち絵とMVPを見てから経験値とドロップを開き、二重に受け取らない', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  type App = { __game: Phaser.Game; __battleScene: import('../src/ui/BattleScene').BattleScene; __result: { performance: import('../src/core/contrib').PerformanceRow[] } };
  await page.waitForFunction(() => (window as unknown as App).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as App).__game;
    g.scene.stop('Title');
    const team = ['shino', 'elf_archer', 'guardian'].map(tankId => ({ tankId, pilotId: null }));
    g.scene.start('Battle', { config: { mode: 'vsAi', team, allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'meadow', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as App).__battleScene?.battle);
  await page.waitForTimeout(750);
  await page.evaluate(() => {
    const s = (window as unknown as App).__battleScene;
    const b = s.battle;
    // テスト用に戦績を固定。戦闘の計算から連鎖が記録されることは links.test で検証。
    const enemy = { id: 99, hp: 8000, team: 1 };
    const units = [...b.tanks, enemy];
    const ledger = b.contrib;
    ledger.onEvent({ type: 'turnStart', unitId: 0 }, units);
    for (const [sourceId, amount, linkedBy] of [[0, 2350, []], [1, 940, [2]], [2, 553, [1]]] as const) {
      enemy.hp -= amount;
      ledger.onEvent({ type: 'damage', unitId: 99, sourceId, amount, hpAfter: enemy.hp, linkedBy }, units);
      Object.assign(b.tanks[sourceId].stats, { damageDealt: amount, hits: 1, shots: 1 });
    }
    ledger.onEvent({ type: 'intercept', guardId: 2, saved: 720 }, units);
    ledger.onEvent({ type: 'heal', sourceId: 1, unitId: 0, amount: 620 }, units);
    ledger.onEvent({ type: 'heal', sourceId: 3, unitId: 3, amount: 385 }, units);
    s.drops.push({ id: 'w_sword', rarity: 'SR', lv: 3, unitId: 4, x: 0, y: 0 });
    const end = b as unknown as { destroy(t: object, cause: string): void; checkEnd(): boolean };
    for (const t of b.tanks) if (t.team !== 0 && t.alive) end.destroy(t, 'hp');
    end.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as App).__game.scene.isActive('Result'));
  await page.waitForFunction(() => ['shino', 'elf_archer', 'guardian'].every(k => (window as unknown as App).__game.textures.exists('portrait_' + k)));
  // 低速な描画環境でも数値のカウントアップが終わってから表示を検査する。
  await page.waitForFunction(() => {
    const scene = (window as unknown as App).__game.scene.getScene('Result');
    const group = scene.children.getByName('victory-team') as Phaser.GameObjects.Container;
    return (group.getByName('victory-0-dealt') as Phaser.GameObjects.Text)?.text === '2,350';
  });
  const info = await page.evaluate(() => {
    const w = window as unknown as App;
    const scene = w.__game.scene.getScene('Result');
    const group = scene.children.getByName('victory-team') as Phaser.GameObjects.Container;
    return {
      mvp: w.__result.performance.filter(row => row.mvp).map(row => row.id),
      scores: ['0-dealt', '2-prevented', '1-chain', '1-healed'].map(k => (group.getByName('victory-' + k) as Phaser.GameObjects.Text).text),
      loot: !!scene.children.getByName('loot-gear-0'),
    };
  });
  expect(info).toEqual({ mvp: [0], scores: ['2,350', '720', '553', '620'], loot: false });
  const first = await saveData(page);
  expect(first.gear.some((g: { id: string }) => g.id === 'w_sword')).toBe(true);
  expect(first.units.find((u: { tank: string }) => u.tank === 'shino').xp).toBeGreaterThan(0);
  await page.screenshot({ path: 'e2e/screenshots/victory-mvp.png' });
  await tapNamedIn(page, 'Result', 'match-stats');
  expect(await page.evaluate(() => {
    const scene = (window as unknown as App).__game.scene.getScene('Result');
    const table = scene.children.getByName('match-modal') as Phaser.GameObjects.Container;
    const find = (c: Phaser.GameObjects.Container): string[] => c.list.flatMap(o =>
      'list' in o ? find(o as Phaser.GameObjects.Container) : o.name.startsWith('match-') ? [o.name + ':' + (o as Phaser.GameObjects.Text).text] : []);
    return find(table);
  })).toEqual(expect.arrayContaining(['match-3-healed:385', 'match-mvp-3:MVP', 'match-0-dealt:2,350']));
  await page.screenshot({ path: 'e2e/screenshots/match-stats.png' });
  await tapNamedIn(page, 'Result', 'modal-close');
  await revealRewards(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/victory-rewards.png' });
  const after = await saveData(page);
  expect(after.coins).toBe(first.coins);
  expect(after.units).toEqual(first.units);
  expect(after.gear).toEqual(first.gear);
  await tapNamedIn(page, 'Result', 'loot-gear-0');
  await tapNamedIn(page, 'Result', 'modal-close');
  await tapNamedIn(page, 'Result', 'retry-team');
  await page.waitForFunction(() => (window as unknown as App).__game.scene.isActive('Select'));
  expect(await page.evaluate(() => (window as unknown as App).__game.textures.exists('result-victory'))).toBe(false);
});

test('戦利品の比較で装備してから編成に戻っても報酬は一度だけ', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'vsAi');
  await page.waitForTimeout(1100);
  await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
    s.drops.push({ id: 'w_sword', rarity: 'SR', lv: 3, unitId: 4, x: 0, y: 0 });
    const b = s.battle as unknown as { tanks: { team: number; alive: boolean }[]; destroy(t: object, cause: string): void; checkEnd(): boolean };
    for (const t of b.tanks) if (t.team === 0 && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Result'));
  await page.waitForTimeout(600);
  const first = await saveData(page);
  await tapNamedIn(page, 'Result', 'loot-gear-0');
  await page.screenshot({ path: 'e2e/screenshots/loot-comparison.png' });
  await tapNamedIn(page, 'Result', 'loot-equip-0');
  await tapNamedIn(page, 'Result', 'modal-close');
  await tapNamedIn(page, 'Result', 'retry-team');
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Select'));
  const after = await saveData(page);
  expect(after.gear.length).toBe(first.gear.length);
  expect(after.team[0].weapon).toBe(first.gear.at(-1).uid);
});

test('戦闘を始め直すと、前の戦闘の軌道・落ちた装備・場が残らない', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  const start = (seed: number) =>
    page.evaluate((seed) => {
      const g = (window as unknown as { __game: any }).__game;
      g.scene.stop('Title');
      g.scene.stop('Battle');
      g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'storm', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed } });
    }, seed);
  await start(11);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  // 前の戦闘の記録を作っておく
  await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: any }).__battleScene;
    s.lastShots.set(0, { projId: 1, path: [{ x: 1, y: 1 }], impact: { x: 2, y: 2 }, weaponId: 'normal' });
    s.drops.push({ id: 'x', rarity: 'R', unitId: 1, x: 0, y: 0 });
  });
  await start(12);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle?.seed === 12 || (window as unknown as { __battleScene?: any }).__battleScene?.config?.seed === 12);
  const left = await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: any }).__battleScene;
    return { shots: s.lastShots.size, drops: s.drops.length, zones: s.zoneViews.size };
  });
  expect(left).toEqual({ shots: 0, drops: 0, zones: 0 });
});

test('連鎖：味方の札の鎖の印を押すと、その味方の連鎖の説明が出る', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', team: [{ tankId: 'storm', pilotId: null }, { tankId: 'guardian', pilotId: null }, { tankId: 'vulcan', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '3', enemyCount: 3, stageId: 'meadow', seed: 4 } });
  });
  await page.waitForFunction(() => (window as unknown as { __game: any }).__game.scene.getScene('Hud')?.children?.list?.some((c: any) => c.name === 'link-1'));
  const icon = await page.evaluate(() => {
    const h = (window as unknown as { __game: any }).__game.scene.getScene('Hud');
    const o = h.children.list.find((c: any) => c.name === 'link-1');
    return { x: o.x, y: o.y };
  });
  const box = (await page.locator('#game canvas').boundingBox())!;
  await page.mouse.click(box.x + (icon.x / 1280) * box.width, box.y + (icon.y / 720) * box.height);
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __game: any }).__game.scene.getScene('Hud').linkInfo)).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/link-info.png' });
});

test('「放つ」「跳ぶ」ボタンは無い。突き飛ばしのような狙いの要らないわざは、わざのボタンをもう一度押すと発動', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId: 'guardian', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'meadow', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const names = await page.evaluate(() => (window as unknown as { __game: any }).__game.scene.getScene('Hud').children.list.map((c: any) => c.name));
  expect(names).not.toContain('fire');
  expect(names).not.toContain('jump');
  const slashes = () => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.eventLog.filter((e: any) => e.type === 'slash').length as number);
  // 特攻（1番目）を選んでから、突き飛ばし（2番目）を選ぶ（選ぶだけでは振らない。盾を構えるは廃止。DECISIONS 378）
  await tapLogical(page, 1196, 445);
  await tapLogical(page, 1196, 623);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.active.weaponId)).toBe('knock_strike');
  const st0 = await slashes();
  await page.waitForTimeout(300);
  expect(await slashes()).toBe(st0);
  // もう一度押すと振る
  await tapLogical(page, 1196, 623);
  await expect.poll(slashes).toBeGreaterThan(st0);
});

test('一枚絵：騎士の詳細に一枚絵が出て、押すと全画面で見られる', async ({ page }) => {
  await lowQuality(page);
  // 騎士を持っているセーブ（sanitizeSave が足りない所を埋める）
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ units: [{ uid: 'k1', tank: 'guardian', xp: 0, stars: 1, skills: {} }] })));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  // 騎士の詳細を開く（所持キャラの一覧のどのページにいても）
  const opened = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    const u = sc.pages.flat().find((v: any) => v.tank === 'guardian');
    if (u) sc.openHero(u.uid);
    return !!u;
  });
  expect(opened).toBe(true);
  // 一枚絵が読み込まれる
  await page.waitForFunction(() => (window as unknown as { __game: any }).__game.textures.exists('portrait_guardian'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/hero-portrait.png' });
  const hit = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    const find = (list: any[]): any => { for (const o of list) { if (o.name === 'hero-portrait') return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
    const m = find(sc.children.list).getWorldTransformMatrix();
    return { x: m.tx, y: m.ty };
  });
  await tapLogical(page, hit.x, hit.y);
  await page.waitForFunction(() => !!(window as unknown as { __game: any }).__game.scene.getScene('Select').children.getByName('portrait-full'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/portrait-full.png' });
  await tapLogical(page, 640, 360); // どこを押しても閉じる
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __game: any }).__game.scene.getScene('Select').children.getByName('portrait-full'))).toBe(false);
});

for (const skip of [true, false]) {
  test('召喚の演出：単発の' + (skip ? 'タップ早送りで当選者を表示' : '通常再生で当選者を表示'), async ({ page }) => {
    await lowQuality(page);
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: import('phaser').Game }).__game?.scene.isActive('Title'));
    await page.evaluate(() => {
      const game = (window as unknown as { __game: import('phaser').Game }).__game;
      game.scene.getScene('Title').scene.start('Summon', { results: [
        { banner: 'tank', id: 'frost_witch', rarity: 'SR', isNew: false, limitBreak: null, refund: 0, pity: false, owned: 2 },
      ] });
    });
    await page.waitForFunction(() => !!(window as unknown as { __summon?: Phaser.Scene }).__summon?.children.getByName('summon-altar'));
    expect(await page.evaluate(() => {
      const sc = (window as unknown as { __summon: Phaser.Scene }).__summon;
      const altar = sc.children.getByName('summon-altar') as Phaser.GameObjects.Container;
      return (altar.getByName('summon-alert') as Phaser.GameObjects.Graphics).visible;
    })).toBe(false);
    if (skip) await tapLogical(page, 640, 410);
    await expect.poll(() => page.evaluate(() => {
      const sc = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Summon');
      return sc.children.list.filter(o => o.name === 'summon-card').map(o => o.getData('resultId'));
    })).toEqual(['frost_witch']);
    await expect(page.locator('#summon-movie')).toHaveCount(0);
  });
}

for (const color of ['red', 'rainbow'] as const) {
  const lightId = color === 'rainbow' ? 'summon-rainbow' : 'summon-alert';
  test(`召喚の演出：${color === 'red' ? '赤は1音' : '虹は0.2秒差で2音'}、SSR2個で白フラッシュと0.9秒の振動は各1回`, async ({ page }) => {
    await lowQuality(page);
    let alertRequests = 0;
    page.on('request', r => { if (r.url().endsWith('/sfx_summon_alert.mp3')) alertRequests++; });
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    expect(alertRequests).toBe(0);
    await progressTo(page, '1-5');
    await tapNamedIn(page, 'Title', 'menu-summon');
    await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Gacha'));
    await expect.poll(() => alertRequests).toBe(1);
    type AlertSound = { lit: boolean; rate: number; at: number; flashing: boolean };
    await page.evaluate(({ color, lightId }) => {
      const seen: number[] = [];
      const played: AlertSound[] = [];
      const flashes: number[][] = [];
      Object.assign(window, { alertSounds: played, flashes });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        const buf = this.buffer;
        if (buf && buf.numberOfChannels === 2 && Math.abs(buf.duration - 4) < 0.05) {
          const s = (window as unknown as { __summon?: Phaser.Scene }).__summon;
          const altar = s?.children.getByName('summon-altar') as Phaser.GameObjects.Container | undefined;
          const light = altar?.getByName(lightId) as Phaser.GameObjects.Graphics | undefined;
          played.push({ lit: !!light?.visible, rate: this.playbackRate.value, at: args[0] ?? 0,
            flashing: !!s?.cameras.main.flashEffect.isRunning });
        }
        start.apply(this, args);
      };
      Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: (ms: number) => { seen.push(ms); return true; } });
      Object.assign(window, { pulses: seen });
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      const ssr = { banner: 'tank', id: 'star_princess', rarity: 'SSR', isNew: false, soulTotal: 1 };
      const sc = g.scene.getScene('Summon');
      // 色と発生時刻を固定。効果音と同じタイミングでカメラ全体が白くなることを確認する。
      sc.events.once('create', () => {
        Object.assign(sc, { ritual: { tint: 'violet', alertColor: color, alertAt: 1612, vibrateAt: 1612 } });
        sc.cameras.main.on('cameraflashstart', (_camera: unknown, _fx: unknown, _ms: number, r: number, g: number, b: number) => {
          flashes.push([r, g, b]);
        });
      });
      g.scene.getScene('Gacha').scene.start('Summon', { results: [ssr, ssr] });
    }, { color, lightId });
    await page.waitForFunction(lightId => {
      const sc = (window as unknown as { __summon?: Phaser.Scene }).__summon;
      const altar = sc?.children.getByName('summon-altar') as Phaser.GameObjects.Container | undefined;
      return (altar?.getByName(lightId) as Phaser.GameObjects.Graphics | undefined)?.visible;
    }, lightId, { timeout: 15_000 });
    await page.waitForTimeout(470);
    await page.screenshot({ path: `e2e/screenshots/${lightId}.png` });
    expect(await page.evaluate(() => (window as unknown as { pulses: number[] }).pulses)).toEqual([900]);
    expect(alertRequests).toBe(1);
    const result = await page.evaluate(() => {
      const w = window as unknown as { alertSounds: AlertSound[]; flashes: number[][]; __summon: Phaser.Scene };
      return { played: w.alertSounds, flashes: w.flashes, flashing: w.__summon.cameras.main.flashEffect.isRunning };
    });
    expect(result.flashes).toEqual([[255, 255, 255]]);
    expect(result.flashing).toBe(false);
    expect(result.played).toHaveLength(color === 'rainbow' ? 2 : 1);
    expect(result.played[0]).toMatchObject({ lit: true, rate: 1, flashing: true });
    if (color === 'rainbow') {
      expect(result.played[1].rate).toBe(1);
      expect(result.played[1].at - result.played[0].at).toBeCloseTo(0.2, 6);
    }
    await tapNamedIn(page, 'Summon', 'summon-skip');
    await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Gacha'));
  });
}

test('召喚の演出：祭壇→順に札をめくる→SSRの詳細→一覧', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '1-5');
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    const results = [
      { banner: 'tank', id: 'guardian', rarity: 'R', isNew: true, limitBreak: null, refund: 0, pity: false },
      { banner: 'tank', id: 'star_princess', rarity: 'SSR', isNew: true, limitBreak: null, refund: 0, pity: false },
      { banner: 'tank', id: 'frost_witch', rarity: 'SR', isNew: false, limitBreak: null, refund: 0, pity: false, owned: 2 },
    ];
    g.scene.getScenes(true)[0].scene.start('Summon', { results, back: { scene: 'Gacha' } });
  });
  await page.waitForFunction(() => {
    const sc = (window as unknown as { __summon?: Phaser.Scene }).__summon;
    return !!sc?.children.getByName('summon-altar') && (sc as unknown as { elapsed: number }).elapsed > 620;
  }, null, { timeout: 15_000 });
  expect(await page.evaluate(() => (window as unknown as { __summon: Phaser.Scene }).__summon.textures.getTextureKeys().some(k => k.startsWith('summon_bg_')))).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { __game: import('phaser').Game }).__game.textures.exists('sheet_star_princess'))).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/summon-stage.png' });
  // 祭壇から自動で札に移る
  await page.waitForFunction(() => !!(window as unknown as { __summon: any }).__summon.children.getByName('summon-grid'));
  await page.waitForFunction(() => (window as unknown as { __game: any }).__game.textures.exists('portrait_guardian'));
  // SSR は札がためてからめくれ、大きなカードで見せる
  await page.waitForFunction(() => !!(window as unknown as { __summon: any }).__summon.children.getByName('summon-card'), null, { timeout: 20_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'e2e/screenshots/summon-ssr.png' });
  expect(await page.locator('#summon-movie').count()).toBe(0);
  expect(await page.evaluate(() => {
    const sc = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Summon');
    return sc.children.getByName('summon-card')?.getData('resultId');
  })).toBe('star_princess');
  // 戻って残りをめくり、札の外をタップで一覧へ
  await expect
    .poll(async () => {
      await tapLogical(page, 640, 660);
      await page.waitForTimeout(500);
      return page.evaluate(() => (window as unknown as { __game: any }).__game.scene.isActive('Gacha'));
    }, { timeout: 30_000 })
    .toBe(true);
  await page.waitForFunction(() => (window as unknown as { __gacha?: any }).__gacha?.overlay?.getByName('gacha-ok'), null, { timeout: 20_000 });
});

test('細かい文字はタップで大きく読める・攻撃力は数値（DECISIONS 356）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  const pos = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    sc.openHero(sc.pages.flat()[0].uid, 'info');
    const f = (l: any[]): any => { for (const o of l) { if (o.name === 'zoom-hero-trait') return o; if (o.list) { const r = f(o.list); if (r) return r; } } return null; };
    const m = f(sc.children.list).getWorldTransformMatrix();
    return { x: m.tx, y: m.ty };
  });
  await page.waitForTimeout(400);
  await tapLogical(page, pos.x, pos.y);
  await expect
    .poll(() => page.evaluate(() => { const z = (window as unknown as { __game: any }).__game.scene.getScene('Select').children.getByName('zoom-text'); return z ? z.list.filter((o: any) => o.type === 'Text').map((o: any) => o.text).join('|') : ''; }))
    .toContain('パッシブ【');
  const stat = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    const all: string[] = [];
    const f = (l: any[]) => { for (const o of l) { if (o.type === 'Text') all.push(o.text); if (o.list) f(o.list); } };
    f(sc.children.list);
    const i = all.indexOf('攻撃力');
    return all[i + 1];
  });
  expect(stat).toMatch(/^\d+$/);
});

test('赤星：赤★4 の英雄の詳細にわざ性能の倍率が出る', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ starRule: 2, units: [{ uid: 'r1', tank: 'guardian', xp: 0, stars: 10, skills: {} }] })));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  const text = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    const u = sc.pages.flat().find((v: any) => v.uid === 'r1');
    if (!u) return null;
    sc.openHero(u.uid, 'info');
    const find = (list: any[]): any => { for (const o of list) { if (o.name === 'hero-redstar') return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
    const evo = (n: number) => { const f = (list: any[]): any => { for (const o of list) { if (o.name === `evo-${n}`) return o; if (o.list) { const r = f(o.list); if (r) return r; } } return null; }; return f(sc.children.list)?.text ?? ''; };
    return `${find(sc.children.list)?.text ?? ''}|${evo(2)}|${evo(4)}|${evo(6)}`;
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/hero-redstar.png' });
  expect(text).toContain('×1.45');
  expect(text).toContain('赤★6');
  // 騎士：赤★2 で特攻・改、赤★4 で突き飛ばし・改、赤★6 で突き飛ばし・真
  expect(text).toContain('特攻・改');
  expect(text).toContain('突き飛ばし・真');
});

test.describe('編成のタッチ操作', () => {
  test.use({ hasTouch: true });
  test('編成の交代：横払い、ドラッグ、枠外の取り消し、魂で覚醒、再読み込み', async ({ page, context }) => {
    await lowQuality(page);
    await page.addInitScript(() => {
      const key = 'fortress-rogue.save.v1';
      if (localStorage.getItem(key)) return;
      const units = ['storm', 'guardian', 'medic', 'vulcan', 'vulcan'].map((tank, i) =>
        ({ tank, uid: 'u' + (i + 1), stars: 3, xp: 0, skills: {} }));
      const team = units.slice(0, 3).map(u => ({ tank: u.tank, unit: u.uid }));
      localStorage.setItem(key, JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
    });
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    await toSelect(page);
    const roster = async () => (await saveData(page)).team.map((s: { tank: string }) => s.tank);
    const cdp = await context.newCDPSession(page);
    const drag = async (x: number, y: number, tx: number, ty: number, highlight: boolean) => {
      const point = (x: number, y: number) => ({ x, y, id: 1 });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(x, y)] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(tx, ty)] });
      if (highlight) {
        await page.waitForFunction(() => {
          const g = (window as unknown as { __game: Phaser.Game }).__game;
          return !!g.scene.getScene('Select').children.getByName('team-target');
        }, null, { timeout: 3000 });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(220);
    };
    expect((await saveData(page)).souls.vulcan).toBe(1);
    await drag(104, 140, 245, 130, true);
    expect(await roster()).toEqual(['guardian', 'storm', 'medic']);
    await drag(940, 122, 129, 139, true);
    expect(await roster()).toEqual(['medic', 'storm', 'guardian']);
    const pos = await page.evaluate(() => {
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      const sc = g.scene.getScene('Select') as unknown as { grid: Phaser.GameObjects.Container };
      const zone = sc.grid.getByName('tank-vulcan') as Phaser.GameObjects.Zone;
      return { x: zone.x, y: zone.y };
    });
    await drag(pos.x, pos.y, 795, 220, false);
    expect(await roster()).toEqual(['medic', 'storm', 'guardian']);
    await drag(pos.x, pos.y, 630, 157, true);
    expect(await roster()).toEqual(['medic', 'vulcan', 'guardian']);
    await tapNamedIn(page, 'Select', 'grow-selected');
    await tapNamedIn(page, 'Select', 'hero-fuse');
    await tapNamedIn(page, 'Select', 'fuse-go');
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    expect(await roster()).toEqual(['medic', 'vulcan', 'guardian']);
    const saved = await saveData(page);
    expect(saved.souls?.vulcan ?? 0).toBe(0);
    const mage = saved.units.filter((u: { tank: string }) => u.tank === 'vulcan');
    expect(mage).toHaveLength(1);
    expect(mage[0].stars).toBe(4);
  });
});

test('スキルLv5の特典を確認して解放し、振り直せる', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(xp => localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
    version: 1, starRule: 2, gearRule: 2, units: [{ uid: 'u1', tank: 'storm', xp, stars: 3, skills: { normal: 4 } }],
    team: [{ tank: 'storm', unit: 'u1' }], tutorial: { battle: true },
  })), xpForLevel(25));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  const press = (name: string) => tapNamedIn(page, 'Select', name);
  await press('grow-selected');
  await press('skill-info-0');
  await page.screenshot({ path: 'e2e/screenshots/skill-detail.png' });
  await press('skill-detail-close');
  await press('skill-0');
  const level = async () => (await saveData(page)).units.find((u: { uid: string }) => u.uid === 'u1').skills.normal ?? 1;
  await expect.poll(level).toBe(5);
  await page.screenshot({ path: 'e2e/screenshots/skill-bonus.png' });
  await press('skill-passive');
  const passive = async () => (await saveData(page)).units.find((u: { uid: string }) => u.uid === 'u1').skills.passive ?? 1;
  await expect.poll(passive).toBe(2);
  await press('skill-reset');
  await expect.poll(level).toBe(1);
  await expect.poll(passive).toBe(1);
  const preview = () => page.evaluate(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    const sc = game.scene.getScene('Select') as Phaser.Scene & { modal: { c: Phaser.GameObjects.Container } };
    return (sc.modal.c.getByName('passive-preview') as Phaser.GameObjects.Text).text;
  });
  expect(await preview()).toBe('予測線　×1.8 → ×1.9');
  for (let i = 0; i < 3; i++) await press('skill-passive');
  expect(await preview()).toBe('予測線　×2.1 → ×2.3・判定＋1');
  await page.screenshot({ path: 'e2e/screenshots/passive-preview.png' });
  await press('skill-passive');
  expect(await preview()).toBe('予測線　×2.3・判定＋1');
});

test('編成から強化と装備変更を往復し、控えは交代を選ぶまで編成を変えない', async ({ page }) => {
  await lowQuality(page);
  await ownEverything(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  const press = (name: string) => tapNamedIn(page, 'Select', name);
  const focus = () => page.evaluate(() => {
    const s = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select') as unknown as { gearOwner: string; slot: number; gearFocus: string };
    return { uid: s.gearOwner, slot: s.slot, item: s.gearFocus };
  });
  const gearNote = () => page.evaluate(() => {
    const s = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select') as unknown as { modal: { c: Phaser.GameObjects.Container } };
    return (s.modal.c.getByName('hero-gear-note') as Phaser.GameObjects.Text).text;
  });
  const original = (await saveData(page)).team;
  await press('equip-selected');
  await press('pilot-crow');
  const gear = await focus();
  expect(gear).toMatchObject({ uid: original[0].unit, slot: 0 });
  await press('hero-tab-grow');
  await press('hero-train');
  await press('hero-tab-gear');
  expect(await focus()).toEqual(gear);
  await press('modal-close');
  await press('tank-phantom');
  expect(await gearNote()).toContain('装備なし');
  await press('hero-tab-gear');
  await press('equip-assign-cancel');
  expect((await saveData(page)).team).toEqual(original);
  await press('hero-tab-gear');
  await press('equip-assign-2');
  const changed = (await saveData(page)).team;
  expect(changed[2].tank).toBe('phantom');
  expect(await focus()).toMatchObject({ uid: changed[2].unit, slot: 2 });
  await press('hero-tab-grow');
  expect(await gearNote()).toContain('仲間2の装備');
  await press('hero-tab-gear');
  expect(await focus()).toMatchObject({ uid: changed[2].unit, slot: 2 });
  await press('modal-close');
  await press('tank-storm');
  expect(await gearNote()).toContain('リーダーの装備');
  await press('hero-tab-gear');
  expect(await focus()).toMatchObject({ uid: original[0].unit, slot: 0 });
  expect((await saveData(page)).team).toEqual(changed);
});

test('装備の一括売却は確認後に選択分だけ処理し、ロックと使用中は保護する', async ({page}) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.save.v1',JSON.stringify({
      version:1,starRule:2,gearRule:2,tutorial:{battle:true},
      units:[{uid:'u1',tank:'storm',xp:0,stars:3,skills:{}}],
      team:[{unit:'u1',tank:'storm',gear:'g1',pilot:'hal'}],
      gear:['hal','mina','crow','mina'].map((id,i)=>({uid:'g'+(i+1),id,lv:1,q:.5,opts:[],lock:i===3})),
    }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as {__game:Phaser.Game}).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as {__game:Phaser.Game}).__game.scene.isActive('Select'));
  const tap = (n:string)=>tapNamedIn(page,'Select',n);
  await tap('equip-0');
  await tap('gear-sell-many');
  for (const id of ['g1','g2','g3','g4']) await tap('sale-'+id);
  await tap('sale-review');
  await tap('sale-back');
  expect((await saveData(page)).gear).toHaveLength(4);
  await tap('sale-review');
  await tap('sale-confirm');
  expect((await saveData(page)).gear.map((g:{uid:string})=>g.uid)).toEqual(['g1','g4']);
});

test('編成と装備：横送りは詳細を開かず、表示中の品を選ぶ', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript((ids: string[]) => {
    const gear = Array.from({ length: 10 }, (_, i) => ({ uid: `g${i + 1}`, id: 'hal', lv: 1, q: 0.5, opts: [] }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
      version: 1, gearRule: 2, starRule: 2, gear, tutorial: { battle: true },
      units: ids.map((tank, i) => ({ uid: 'u' + (i + 1), tank, xp: 0, stars: 3, skills: {} })),
      team: [{ tank: 'storm', unit: 'u1', gear: 'g1', pilot: 'hal' }],
    }));
  }, ['storm', ...HERO_LIST.filter(h => h.id !== 'storm').slice(0, 10).map(h => h.id)]);
  const state = () => page.evaluate(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
    const s = scene as unknown as { page: number; pages: unknown[]; gearPage: number; gearFocus: string | null; modal: unknown };
    return { page: s.page, pages: s.pages.length, gearPage: s.gearPage, focus: s.gearFocus, modal: !!s.modal };
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Select'));
  const start = await state();
  expect(start.pages).toBeGreaterThan(1);
  expect(await page.evaluate(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
    return (scene.children.getByName('page-next') as Phaser.GameObjects.Container).visible;
  })).toBe(true);
  await dragLogical(page, 720, 352, -370, 0);
  expect(await state()).toMatchObject({ page: (start.page + 1) % start.pages, modal: false });
  await tapNamedIn(page, 'Select', 'equip-0');
  expect(await state()).toMatchObject({ gearPage: 0, focus: 'g1' });
  await dragLogical(page, 490, 210, -345, 0);
  expect(await state()).toMatchObject({ gearPage: 1, focus: 'g10' });
  await dragLogical(page, 160, 210, 345, 0);
  expect(await state()).toMatchObject({ gearPage: 0, focus: 'g1' });
  expect((await saveData(page)).team[0].gear).toBe('g1');
});

test('強化：経験の書でレベルが上がり、強化石で装備が +1 になる', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'fortress-rogue.save.v1',
      JSON.stringify({ version: 1, coins: 1000, gems: 0, starRule: 2, gearRule: 2, units: [{ uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} }], team: [{ tank: 'storm', unit: 'u1', gear: 'g1', pilot: 'hal' }], gear: [{ uid: 'g1', id: 'hal', lv: 1, q: 0.5, opts: [] }], materials: { book_m: 2, stone: 5 }, tutorial: { battle: true } }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  const tapNamed = async (name: string, cancel = false) => {
    const pos = await page.evaluate((n) => {
      const sc = (window as unknown as { __game: any }).__game.scene.getScene('Select');
      const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
      const z = find(sc.children.list);
      const m = z.getWorldTransformMatrix();
      return { x: m.tx, y: m.ty };
    }, name);
    if (cancel) await dragLogical(page, pos.x, pos.y, 0, -110);
    else await tapLogical(page, pos.x, pos.y);
    await page.waitForTimeout(250);
  };
  await tapNamed('grow-selected');
  await tapNamed('hero-train');
  await tapNamed('book-all-book_m', true);
  expect((await saveData(page)).materials.book_m).toBe(2);
  await tapNamed('book-all-book_m');
  await page.screenshot({ path: 'e2e/screenshots/hero-train.png' });
  let s = await saveData(page);
  expect(s.units[0].xp).toBe(600);
  expect(s.materials.book_m ?? 0).toBe(0);
  await page.evaluate(() => (window as unknown as { __game: any }).__game.scene.getScene('Select').openEquip());
  await page.waitForTimeout(300);
  await tapNamed('gear-enhance');
  await tapNamed('gear-enhance-go', true);
  const cancelled = await saveData(page);
  expect(cancelled.coins).toBe(1000);
  expect(cancelled.materials.stone).toBe(5);
  await tapNamed('gear-enhance-go');
  await page.screenshot({ path: 'e2e/screenshots/gear-enhance.png' });
  s = await saveData(page);
  expect(s.gear[0].plus).toBe(1);
  expect(s.materials.stone).toBe(4);
  expect(s.coins).toBe(960);
});

test('ストーリー：会話→編成→戦闘→★とダイヤ→戦闘の後の会話→次のステージが解放', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168); // ストーリー（メニュー1段目）
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapLogical(page, 245, 260); // 1-1
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/story-stage.png' });
  await tapNamedIn(page, 'Story', 'story-go'); // 出陣（ステージの詳細）
  await page.waitForTimeout(300);
  await tapLogical(page, 640, 300); // 会話を1つ進める
  // 章の絵への切り替えが完了してから確認する。
  await page.waitForFunction(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    const root = game.scene.getScene('Story').children.getByName('dialogue') as Phaser.GameObjects.Container;
    const bg = root.getByName('dialogue-art') as Phaser.GameObjects.Container;
    if (bg.list.length !== 1) return false;
    const img = (bg.list[0] as Phaser.GameObjects.Container).list[0] as Phaser.GameObjects.Image | undefined;
    return img?.texture.key === 'story_ch1' && img.alpha === 1 && bg.alpha === 1;
  });
  await page.screenshot({ path: 'e2e/screenshots/story-dialogue.png' });
  await tapLogical(page, 640, 300);
  await page.waitForFunction(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    const root = game.scene.getScene('Story').children.getByName('dialogue') as Phaser.GameObjects.Container;
    const bg = root.getByName('dialogue-art') as Phaser.GameObjects.Container;
    return game.textures.exists('portrait_storm') && bg.alpha < 1;
  });
  await page.waitForTimeout(280);
  await page.screenshot({ path: 'e2e/screenshots/story-speaker.png' });
  await tapNamedIn(page, 'Story', 'dialogue-skip'); // スキップ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const enemies = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks.filter((t: any) => t.team !== 0).map((t: any) => t.defId));
  expect(enemies).toEqual(['goblin_archer', 'goblin_archer']);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    // 復活する英雄（不死など）もいるので、全員が倒れるまで繰り返す
    for (let i = 0; i < 5 && b.tanks.some((t: any) => t.team !== 0 && t.alive); i++) for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  const r = await page.evaluate(() => (window as unknown as { __result: any }).__result);
  expect(r.story.stars).toBeGreaterThanOrEqual(1);
  expect(r.gems).toBeGreaterThanOrEqual(50);
  await page.waitForTimeout(400);
  await revealRewards(page);
  // 勝ったあとの広告で報酬2倍（DECISIONS 416）：テストの仮の広告を最後まで見ると、金貨と素材をもう一度
  const before = await saveData(page);
  await page.screenshot({ path: 'e2e/screenshots/result-ad-double.png' });
  await tapLogical(page, 1000, 570); // 広告を見て報酬2倍
  await page.waitForTimeout(3400);
  await tapLogical(page, 990, 180); // 広告を閉じる
  await page.waitForTimeout(300);
  const after = await saveData(page);
  expect(after.coins).toBe(before.coins + r.reward);
  expect(after.shop.adDouble).toBe(1);
  await page.screenshot({ path: 'e2e/screenshots/result-ad-doubled.png' });
  await tapLogical(page, 640, 570); // 物語の続きへ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Story', 'dialogue-skip'); // 戦闘の後の会話をスキップ
  await page.waitForTimeout(500);
  const s = await saveData(page);
  expect(s.story.stars['1-1']).toBeGreaterThanOrEqual(1);
  await page.screenshot({ path: 'e2e/screenshots/story-map.png' });
});

test('対戦：ライバル英雄3人と戦い、勝つとランクポイントとダイヤ', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '5-6');
  await tapLogical(page, 940, 360); // 対戦（メニュー3段目）
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Arena'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/arena.png' });
  const gems = (await saveData(page)).gems;
  await tapLogical(page, 790, 590); // 互角の相手に挑む
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const foes = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks.filter((t: any) => t.team !== 0).length);
  expect(foes).toBe(3);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    // 復活する英雄（不死など）もいるので、全員が倒れるまで繰り返す
    for (let i = 0; i < 5 && b.tanks.some((t: any) => t.team !== 0 && t.alive); i++) for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  const s = await saveData(page);
  expect(s.arena.points).toBe(20);
  expect(s.arena.wins).toBe(1);
  expect(s.gems).toBe(gems + 300);
  await revealRewards(page);
  await tapLogical(page, 640, 570); // 対戦へ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Arena'));
});

test('ショップ：タイトルから開き、広告でダイヤ・パック購入・日替わりの品を買う', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'fortress-rogue.save.v1',
      JSON.stringify({ version: 1, coins: 5000, gems: 500, starRule: 2, units: [{ uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} }], team: [{ tank: 'storm', unit: 'u1', pilot: 'hal' }], gear: [], materials: {}, tutorial: { battle: true } }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(500);
  const tapNamed = async (scene: string, name: string) => {
    const pos = await page.evaluate(([sn, n]) => {
      const sc = (window as unknown as { __game: any }).__game.scene.getScene(sn);
      const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
      const m = find(sc.children.list).getWorldTransformMatrix();
      return { x: m.tx, y: m.ty };
    }, [scene, name]);
    await tapLogical(page, pos.x, pos.y);
    await page.waitForTimeout(400);
  };
  await tapNamed('Title', 'menu-shop');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Shop'));
  await page.waitForTimeout(400);
  // 日替わり：金貨で装備を買う
  await tapNamed('Shop', 'shop-daily-1');
  let s = await saveData(page);
  expect(s.shop.bought).toEqual([1]);
  expect(s.gear.length).toBeGreaterThan(0);
  expect(s.coins).toBeLessThan(5000);
  // 強化パック：ダイヤで買う
  await tapNamed('Shop', 'shop-tab-packs');
  await tapNamed('Shop', 'shop-pack-pack_coins');
  await tapNamedIn(page, 'Shop', 'gem-accept');
  s = await saveData(page);
  expect(s.gems).toBe(380);
  // ダイヤ：広告を最後まで見ると設定額を受け取る
  await tapNamed('Shop', 'shop-tab-gems');
  await tapNamed('Shop', 'shop-ad');
  await page.waitForTimeout(3600);
  await tapNamed('Shop', 'shop-ad-close');
  await page.waitForTimeout(400);
  s = await saveData(page);
  expect(s.gems).toBe(380 + AD_GEMS.amount);
  expect(s.shop.adGems).toBe(1);
  await page.screenshot({ path: 'e2e/screenshots/shop.png' });
});

test('ミッション：タイトルから開き、ログインボーナスとログインのミッションを受け取る', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'fortress-rogue.save.v1',
      JSON.stringify({ version: 1, coins: 0, gems: 0, starRule: 2, units: [{ uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} }], team: [{ tank: 'storm', unit: 'u1', pilot: 'hal' }], gear: [], materials: {}, tutorial: { battle: true } }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(500);
  const tapNamed = async (scene: string, name: string) => {
    const pos = await page.evaluate(([sn, n]) => {
      const sc = (window as unknown as { __game: any }).__game.scene.getScene(sn);
      const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
      const m = find(sc.children.list).getWorldTransformMatrix();
      return { x: m.tx, y: m.ty };
    }, [scene, name]);
    await tapLogical(page, pos.x, pos.y);
    await page.waitForTimeout(400);
  };
  await tapNamed('Title', 'dock-mission');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Daily'));
  await page.waitForTimeout(400);
  await tapNamed('Daily', 'daily-login');
  await page.waitForTimeout(900);
  await tapNamed('Daily', 'daily-m-m_login');
  await page.waitForTimeout(900);
  const s = await saveData(page);
  expect(s.gems).toBe(70);
  expect(s.daily.loginDays).toBe(1);
  expect(s.daily.claimed).toEqual(['m_login']);
  await page.screenshot({ path: 'e2e/screenshots/daily.png' });
});

async function revealRewards(page: Page) {
  await tapNamedIn(page, 'Result', 'victory-next');
  // ソフトウェア描画では初回の立ち絵の転送だけで400msを超える場合がある。
  await page.waitForFunction(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Result');
    const group = scene.children.getByName('victory-team') as Phaser.GameObjects.Container;
    return group.alpha < .34 && !scene.children.getByName('victory-next');
  });
}

/** 名前の付いたボタンを、画面上の位置を調べて押す */
const tapNamedIn = async (page: Page, scene: string, name: string) => {
  const pos = await page.evaluate(([sn, n]) => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene(sn);
    const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
    const m = find(sc.children.list).getWorldTransformMatrix();
    return { x: m.tx, y: m.ty };
  }, [scene, name]);
  await tapLogical(page, pos.x, pos.y);
  await page.waitForTimeout(400);
};

test('イベント：タイトルから開き、初級に勝つと今週の初回報酬を受け取る', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(400);
  const gems0 = (await saveData(page))?.gems ?? 0;
  await progressTo(page, '1-6');
  await tapNamedIn(page, 'Title', 'menu-3');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('EventHub'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/event_hub.png' });
  await tapNamedIn(page, 'EventHub', 'hub-weekly');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Event'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/event.png' });
  await tapNamedIn(page, 'Event', 'event-go-0');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(500);
  // 骸骨の戦士は一度よみがえるので、残っていればもう一度倒す
  for (let i = 0; i < 3; i++) {
    const alive = await page.evaluate(() => {
      const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
      for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
      b.checkEnd();
      return b.tanks.some((t: any) => t.team !== 0 && t.alive);
    });
    if (!alive) break;
    await page.waitForTimeout(400);
  }
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  const r = await page.evaluate(() => (window as unknown as { __result: any }).__result);
  expect(r.event?.reward).toBeTruthy();
  const s = await saveData(page);
  expect(s.event.cleared).toEqual([0]);
  expect(s.gems).toBeGreaterThanOrEqual(gems0 + 60);
  expect(s.codex).toBeUndefined();
});

test('ホームのショップ・召喚から直接往復し、編成と訓練を切り替える', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  type Win = { __game: Phaser.Game };
  const wait = async (key: string) => {
    await page.waitForFunction(k => (window as unknown as Win).__game?.scene.isActive(k), key);
    await page.waitForTimeout(400);
  };
  await wait('Title');
  expect(await page.evaluate(() => Object.keys((window as unknown as Win).__game.scene.keys))).not.toContain('Collection');
  await page.screenshot({ path: 'e2e/screenshots/menu-628.png' });
  for (const key of ['menu-summon', 'menu-1', 'menu-2', 'menu-3', 'title-daily-poster']) {
    await tapNamedIn(page, 'Title', key);
    expect(await page.evaluate(() => (window as unknown as Win).__game.scene.isActive('Title'))).toBe(true);
  }
  await progressTo(page, '1-5');
  for (const [name, scene, back] of [['menu-shop', 'Shop', 'shop-back'], ['menu-summon', 'Gacha', 'gacha-back']]) {
    await tapNamedIn(page, 'Title', name);
    await wait(scene);
    await tapNamedIn(page, scene, back);
    await wait('Title');
  }
  await tapNamedIn(page, 'Title', 'menu-5');
  await wait('Select');
  await page.screenshot({ path: 'e2e/screenshots/party-628.png' });
  await tapNamedIn(page, 'Select', 'select-training');
  await wait('Training');
  await tapNamedIn(page, 'Training', 'training-select');
  await wait('Select');
  await tapNamedIn(page, 'Select', 'edit-done');
  await wait('Title');
});

test('新キャラ：アネモネの使い魔が戦場に出て撃ち（カメラが寄る見せ場つき）・糸の守りで盾、ハルモニアのアンコールで直前の仲間がもう一度動く（ボタンを2回押して発動）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', team: [{ tankId: 'anemone', pilotId: null }, { tankId: 'harmonia', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '3', enemyCount: 1, stageId: 'meadow', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(600);
  // アネモネの手番にして、敵のそばに砲台を置く（着弾の処理を直接呼ぶ）
  const placed = await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: any }).__battleScene;
    const b = s.battle;
    const me = b.tanks.find((t: any) => t.defId === 'anemone');
    me.turnCd = {}; // 手番・砲台と合わせて糸の守りの準備を固定
    const foe = b.tanks.find((t: any) => t.team !== 0);
    for (const o of b.tanks) o.nextTime = o.id === me.id ? -1000 : 10_000;
    b.activeId = -1;
    b.startTurn(false);
    for (let x = foe.x - 40; x > foe.x - 400; x -= 20) {
      const y = b.terrain.firstSolidBelow(Math.round(x), 0);
      if (b.turretTarget({ team: 0, x, y, range: 520 })) {
        b.resolveImpact({ id: 999, ownerId: me.id, weaponId: 'puppet_turret', generation: 0, x, y, vx: 0, vy: 0, t: 1, prevVy: 0, warhead: { damage: 0, blastRadius: 0, craterRadius: 0, craterShape: 'circle', rockPower: 0, turret: { hp: 300, turns: 3, damage: 110, range: 520 } }, alive: true }, { kind: 'terrain', x, y, prevX: x, prevY: y - 1 });
        break;
      }
    }
    return b.turrets.length;
  });
  expect(placed).toBe(1);
  await page.waitForFunction(() => (window as unknown as { __battleScene: any }).__battleScene.turretViews.size === 1);
  // 置いた瞬間は撃たない（ターン制は手番の終わりから撃つ。DECISIONS 288）
  const shotCount = () => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.eventLog.filter((e: any) => e.type === 'turret' && e.state === 'shot').length);
  expect(await shotCount()).toBe(0);
  await page.waitForTimeout(300);
  const tapNamed = async (name: string) => {
    const pos = await page.evaluate((n) => {
      const sc = (window as unknown as { __game: any }).__game.scene.getScene('Hud');
      const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; if (o.list) { const r = find(o.list); if (r) return r; } } return null; };
      const m = find(sc.children.list).getWorldTransformMatrix();
      return { x: m.tx, y: m.ty };
    }, name);
    await tapLogical(page, pos.x, pos.y);
    await page.waitForTimeout(300);
  };
  // 糸の守り（2つ目のわざ。DECISIONS 286）：1回目で選び、2回目で発動 → アネモネに盾
  await tapNamed('weapon-1');
  await tapNamed('weapon-1');
  await page.waitForFunction(() => ((window as unknown as { __battleScene: any }).__battleScene.battle.tanks.find((t: any) => t.defId === 'anemone').shield ?? 0) > 0, null, { timeout: 10_000 });
  // スタミナ制（DECISIONS 407）：守りのあとも手番は続くので、待機で終える
  await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cmdEndTurn());
  // 手番の終わりに使い魔が撃つ。見せ場：撃つ間は戦闘が止まり、カメラが寄って弾が飛ぶのを見せる（DECISIONS 263・288）
  await page.waitForFunction(() => !!(window as unknown as { __battleScene: any }).__battleScene.turretShow, null, { timeout: 10_000 });
  expect(await shotCount()).toBeGreaterThan(0);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'e2e/screenshots/turret.png' });
  await page.waitForFunction(() => !(window as unknown as { __battleScene: any }).__battleScene.turretShow, null, { timeout: 15_000 });
  // ハルモニアの手番：直前に動いたアネモネにアンコール
  await page.waitForFunction(() => (window as unknown as { __battleScene: any }).__battleScene.battle.phase === 'aiming');
  const ids = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    const h = b.tanks.find((t: any) => t.defId === 'harmonia');
    const a = b.tanks.find((t: any) => t.defId === 'anemone');
    h.turnCd = {}; // アンコールの演出を確認する手番
    for (const o of b.tanks) o.nextTime = o.id === h.id ? -1000 : 10_000;
    b.activeId = -1;
    b.startTurn(false);
    return { h: h.id, a: b.encoreTarget(h)?.id ?? a.id };
  });
  // 手番の始めに使い魔が撃つ（DECISIONS 284）ので、見せ場が終わってから押す
  await page.waitForFunction(() => !(window as unknown as { __battleScene: any }).__battleScene.turretShow, null, { timeout: 15_000 });
  await page.waitForTimeout(300);
  await tapNamed('weapon-1');
  await tapNamed('weapon-1');
  await page.waitForFunction((a) => (window as unknown as { __battleScene: any }).__battleScene.battle.activeId === a, ids.a, { timeout: 10_000 });
  expect(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.eventLog.some((e: any) => e.type === 'status' && e.kind === 'encore'))).toBe(true);
});

test.describe('スマートフォン横画面（2本指）', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('2本指をそろえて動かすと視点が動き、狙いにはならない', async ({ page, context }) => {
    await lowQuality(page);
    await startBattle(page, 'practice', '?speed=3');
    await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
    await page.evaluate(() => { const s = (window as unknown as { __battleScene: any }).__battleScene; s.setZoom(2.5, true); s.lookAt(s.battle.tanks[0].x + 200, s.battle.tanks[0].y); });
    await page.waitForTimeout(1200);
    const camX = () => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.cameras.main.scrollX as number);
    const cam0 = await camX();
    const box = (await page.locator('#game canvas').boundingBox())!;
    const cdp = await context.newCDPSession(page);
    const touch = (type: string, pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q.x, y: q.y, id: i })) } as never);
    const a1 = { x: box.x + box.width * 0.35, y: box.y + box.height * 0.38 };
    const a2 = { x: box.x + box.width * 0.6, y: box.y + box.height * 0.38 };
    await touch('touchStart', [a1]);
    await touch('touchStart', [a1, a2]);
    for (let k = 1; k <= 8; k++) await touch('touchMove', [{ x: a1.x - k * 15, y: a1.y }, { x: a2.x - k * 15, y: a2.y }]);
    expect(await page.evaluate(() => !!(window as unknown as { __battleScene: any }).__battleScene.draw)).toBe(false);
    await touch('touchEnd', []);
    expect(Math.abs((await camX()) - cam0)).toBeGreaterThan(20);
    expect((await snap(page))!.phase).toBe('aiming');
  });
});

/** ストーリー1章の途中のセーブ（はじめての案内の確かめ用） */
const ch1Save = (stars: Record<string, number>, mage: boolean) => ({
  version: 1,
  coins: 500,
  gems: 1500,
  starRule: 2,
  units: [
    { uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} },
    { uid: 'u2', tank: 'guardian', xp: 0, stars: 3, skills: {} },
    { uid: 'u3', tank: 'medic', xp: 0, stars: 3, skills: {} },
    ...(mage ? [{ uid: 'u4', tank: 'vulcan', xp: 0, stars: 3, skills: {} }] : []),
  ],
  nextUid: 5,
  team: [
    { tank: 'storm', unit: 'u1', gear: 'g1', pilot: 'hal' },
    { tank: 'guardian', unit: 'u2', gear: null, pilot: null },
    { tank: 'medic', unit: 'u3', gear: null, pilot: null },
  ],
  gear: [{ uid: 'g1', id: 'hal', lv: 1, q: 0.5, opts: [] }],
  gearRule: 2,
  nextGearUid: 2,
  materials: {},
  story: { stars },
  tutorial: { battle: 2 },
});

test('ストーリーの敵も発言時だけ会話用の立ち絵を読み込む', async ({ page }) => {
  await page.addInitScript((v) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(v));
  }, ch1Save({ '1-1': 1 }, true));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: import('phaser').Game }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168);
  await page.waitForFunction(() => (window as unknown as { __game?: import('phaser').Game }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Story', 'stage-1-2');
  await tapNamedIn(page, 'Story', 'story-go');
  const portraitKeys = () => page.evaluate(() => {
    const game = (window as unknown as { __game: import('phaser').Game }).__game;
    const dialogue = game.scene.getScene('Story').children.getByName('dialogue') as import('phaser').GameObjects.Container | null;
    const keys: string[] = [];
    for (const layer of dialogue?.list ?? []) {
      if (layer.type !== 'Container') continue;
      for (const child of (layer as import('phaser').GameObjects.Container).list) {
        if (child.type === 'Image') keys.push((child as import('phaser').GameObjects.Image).texture.key);
      }
    }
    return keys;
  });
  await expect.poll(portraitKeys).toContain('portrait_guardian');
  const key = 'portrait_story_goblin_bomber';
  expect(await page.evaluate((k) => (window as unknown as { __game: import('phaser').Game }).__game.textures.exists(k), key)).toBe(false);
  await tapLogical(page, 600, 400);
  await expect.poll(portraitKeys).toContain(key);
  await page.waitForTimeout(280);
  await page.screenshot({ path: 'e2e/screenshots/story-enemy-dialogue.png' });
  await tapNamedIn(page, 'Story', 'dialogue-skip');
});

test('はじめての案内：1-2 の前にキャラ強化（書をもらって使う）', async ({ page }) => {
  await page.addInitScript((sv) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(sv));
      sessionStorage.setItem('seeded', '1');
    }
  }, ch1Save({ '1-1': 1 }, false));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168); // ストーリー
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Story', 'stage-1-2');
  await tapNamedIn(page, 'Story', 'story-go');
  await tapNamedIn(page, 'Story', 'dialogue-skip'); // 会話をスキップ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-levelup-card.png' });
  expect((await saveData(page)).materials.book_s).toBe(3);
  await tapNamedIn(page, 'Select', 'guide-ok');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-levelup-1.png' });
  await tapNamedIn(page, 'Select', 'slot-0');
  await tapNamedIn(page, 'Select', 'hero-train');
  await page.screenshot({ path: 'e2e/screenshots/tutorial-levelup-3.png' });
  await tapNamedIn(page, 'Select', 'book-use-book_s');
  await page.waitForTimeout(300);
  const s = await saveData(page);
  expect(s.tutorial.levelup).toBe(2);
  expect(s.units[0].xp).toBeGreaterThan(0);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-levelup-done.png' });

});

test('はじめての案内：1-5 の後にストーリー画面で召喚の案内 → 1回引く', async ({ page }) => {
  await page.addInitScript((sv) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(sv));
  }, ch1Save({ '1-1': 1, '1-2': 1, '1-3': 1, '1-4': 1, '1-5': 1 }, true));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-gacha-card.png' });
  await tapNamedIn(page, 'Story', 'guide-ok');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Gacha'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-gacha.png' });
  expect((await saveData(page)).gems).toBe(1600);
  await tapNamedIn(page, 'Gacha', 'pull-1');
  if (!GACHA.freePulls) await tapNamedIn(page, 'Gacha', 'gem-accept');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Summon'));
  const g = await saveData(page);
  expect(g.tutorial.gacha).toBe(2);
  expect(g.gems).toBe(GACHA.freePulls ? 1600 : 1500);
});

test('はじめての案内：1-1 の初回は実際に角度、パワー、発射を操作して案内を終える', async ({ page }) => {
  await page.addInitScript((sv) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ ...sv, tutorial: {} }));
  }, ch1Save({}, false));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Story', 'stage-1-1');
  await tapNamedIn(page, 'Story', 'story-go');
  await tapNamedIn(page, 'Story', 'dialogue-skip');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  // 1-1 では召喚はまだ解放されない。
  await tapNamedIn(page, 'Select', 'dock-settings');
  await tapNamedIn(page, 'Settings', 'settings-back');
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.getScene('Hud')?.coachStep >= 0, null, { timeout: 30_000 });
  await page.waitForTimeout(400);
  const step = () => page.evaluate(() => ((window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Hud') as unknown as { coachStep: number }).coachStep);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-battle-0.png' });
  await holdFire(page);
  await expect.poll(step).toBe(1);
  await page.mouse.move(1082, 690);
  await expect.poll(step).toBe(2);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-battle-2.png' });
  const readTrial = () => page.evaluate(() => {
    const bs = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
    return { count: bs.shotPractice?.count, turn: bs.battle.turn, hp: bs.battle.tanks.map(t => t.hp),
      shots: bs.battle.tanks.map(t => t.stats.shots) };
  });
  const before = await readTrial();
  await page.mouse.up();
  await expect.poll(readTrial).toEqual({ ...before, count: 1 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/tutorial-trial.png' });
  await holdFire(page);
  await page.mouse.move(1050, 675);
  await page.mouse.up();
  await expect.poll(readTrial).toEqual({ ...before, count: 2 });
  await tapNamedIn(page, 'Hud', 'coach-skip');
  await expect.poll(async () => (await saveData(page)).tutorial.battle).toBe(2);
  await holdFire(page);
  await page.mouse.move(1082, 690);
  await page.mouse.up();
  await expect.poll(async () => (await readTrial()).shots).not.toEqual(before.shots);
});

/** ストーリーのステージから編成画面へ（初めて挑む：会話はスキップ） */
async function storyToSelect(page: Page, sv: object, stageId: string) {
  await page.addInitScript((v) => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify(v));
  }, sv);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 940, 168);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Story'));
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Story', `stage-${stageId}`);
  await tapNamedIn(page, 'Story', 'story-go');
  await tapNamedIn(page, 'Story', 'dialogue-skip');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await page.waitForTimeout(500);
  await tapNamedIn(page, 'Select', 'guide-ok');
}

test('はじめての案内：1-3 の前に編成（魔法使いを仲間2へ）', async ({ page }) => {
  await storyToSelect(page, ch1Save({ '1-1': 1, '1-2': 1 }, true), '1-3');
  await tapNamedIn(page, 'Select', 'slot-2');
  await page.screenshot({ path: 'e2e/screenshots/tutorial-team.png' });
  await tapNamedIn(page, 'Select', 'tank-vulcan');
  await tapNamedIn(page, 'Select', 'hero-pick');
  const s = await saveData(page);
  expect(s.team[2].tank).toBe('vulcan');
  expect(s.tutorial.team).toBe(2);
});

test('はじめての案内：1-4 の前に装備（もらった指輪を騎士に）', async ({ page }) => {
  await storyToSelect(page, ch1Save({ '1-1': 1, '1-2': 1, '1-3': 1 }, true), '1-4');
  await tapNamedIn(page, 'Select', 'equip-1');
  await page.screenshot({ path: 'e2e/screenshots/tutorial-equip.png' });
  // もらった指輪（いちばん強い）が選ばれている：そのまま装備する
  await tapNamedIn(page, 'Select', 'gear-equip');
  const s = await saveData(page);
  expect(s.gear.find((g: any) => g.uid === s.team[1].gear)?.id).toBe('mina');
  expect(s.tutorial.equip).toBe(2);
});

test('はじめての案内：1-5 の前に装備強化', async ({ page }) => {
  await storyToSelect(page, { ...ch1Save({ '1-1': 1, '1-2': 1, '1-3': 1, '1-4': 1 }, true), tutorial: { battle: 2, equip: 2 } }, '1-5');
  await tapNamedIn(page, 'Select', 'equip-0');
  await page.screenshot({ path: 'e2e/screenshots/tutorial-enhance.png' });
  await tapNamedIn(page, 'Select', 'gear-enhance');
  await tapNamedIn(page, 'Select', 'gear-enhance-go');
  const s = await saveData(page);
  expect(s.gear[0].plus).toBe(1);
  expect(s.tutorial.enhance).toBe(2);
});

test('メニューのアイコン：どの画面でも上の帯から開ける。メールでプレゼントを受け取り、お知らせを読み、戻ると元の画面へ（DECISIONS 267）', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'fortress-rogue.save.v1',
      JSON.stringify({ version: 1, coins: 0, gems: 0, starRule: 2, units: [{ uid: 'u0', tank: 'storm', xp: 0, stars: 3, skills: {} }], team: [{ tank: 'storm', unit: 'u0', pilot: 'hal' }], gear: [], materials: {}, tutorial: { battle: true }, battlesWon: 1 }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(500);
  // タイトルのロゴが絵で出ている（文字のまま残らない。DECISIONS 271）
  expect(await page.evaluate(() => (window as unknown as { __game: any }).__game.scene.getScene('Title').children.list.some((o: any) => o.texture?.key === 'title_logo'))).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/title.png' });
  // タイトル → メール：まとめて受け取る
  await tapNamedIn(page, 'Title', 'dock-mail');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Mail'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/mail.png' });
  await tapNamedIn(page, 'Mail', 'mail-all');
  await page.waitForTimeout(1000);
  let s = await saveData(page);
  expect(s.gems).toBeGreaterThanOrEqual(500);
  expect(s.coins).toBe(3000);
  expect(s.inbox.claimed).toContain('m-welcome');
  // メール → お知らせ（開くと既読）→ 戻るとメール
  await tapNamedIn(page, 'Mail', 'dock-news');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('News'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/news.png' });
  s = await saveData(page);
  expect(s.inbox.read.length).toBe(1);
  await tapNamedIn(page, 'News', 'inbox-row-1');
  await page.waitForTimeout(500);
  s = await saveData(page);
  expect(s.inbox.read.length).toBe(2);
  await tapNamedIn(page, 'News', 'inbox-back');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Mail'));
  await tapNamedIn(page, 'Mail', 'inbox-back');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  // 編成 → 設定 → 戻ると編成
  await tapNamedIn(page, 'Title', 'menu-5');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await page.waitForTimeout(400);
  await tapNamedIn(page, 'Select', 'dock-settings');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Settings'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/settings.png' });
  await tapNamedIn(page, 'Settings', 'settings-back');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
});

test('狙いの調整：感度・目盛り音と振動を個別に保存し、狙いだけ標準に戻せる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: import('phaser').Game }).__game?.scene.isActive('Title'));
  await tapNamedIn(page, 'Title', 'dock-settings');
  const tap = (id: string) => tapNamedIn(page, 'Settings', id);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.settings.v1')!));
  await tap('settings-aim');
  await tap('aim-normal-fast');
  await tap('aim-fine-slow');
  await tap('aim-hold-off');
  await tap('aim-sound-off');
  await tap('aim-vibration-major');
  await tap('modal-close');
  expect(await saved()).toMatchObject({ aimSensitivity: 'fast', fineSensitivity: 'slow', fineHold: 'off', fineSound: 'off', fineVibration: 'major' });
  await tap('settings-aim');
  const previewAngle = () => page.evaluate(() => {
    const s = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Settings');
    const pending = [...s.children.list];
    while (pending.length) {
      const o = pending.pop()!;
      if (o.name === 'aim-preview-angle') return (o as import('phaser').GameObjects.Text).text;
      if ('list' in o && Array.isArray(o.list)) pending.push(...o.list);
    }
    return null;
  });
  await page.mouse.move(380, 535);
  await page.mouse.down();
  await page.mouse.move(380, 435, { steps: 6 });
  await page.mouse.up();
  // 引く向きの反対を狙う。下へ引くと上向きになる。
  await expect.poll(previewAngle).toBe('-6.0°');
  await page.mouse.down();
  await page.mouse.move(380, 535, { steps: 6 });
  await page.mouse.up();
  await expect.poll(previewAngle).toBe('6.0°');
  await page.screenshot({ path: 'e2e/screenshots/arch522-aim.png' });
  await tap('aim-default');
  expect(await previewAngle()).toBe('0.0°');
  expect(await saved()).toMatchObject({ aimSensitivity: 'normal', fineSensitivity: 'normal', fineHold: 'normal', fineSound: 'all', fineVibration: 'all', quality: 'low', bgm: false });
});

test('メインメニューの「編成」：戦わずに編成だけでき、決定でメインメニューへ戻る', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(400);
  const homeUnits = () => page.evaluate(() => {
    const title = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Title');
    return title.children.list.filter((o) => o.name.startsWith('home-unit-')).length;
  });
  const sheetKeys = () => page.evaluate(() => {
    const game = (window as unknown as { __game: import('phaser').Game }).__game;
    return game.textures.getTextureKeys().filter(k => k.startsWith('sheet_')).sort();
  });
  expect(await homeUnits()).toBe(3);
  const initial = await sheetKeys();
  expect(initial.length).toBeGreaterThanOrEqual(3);
  expect(initial).not.toContain('sheet_star_princess');
  await page.screenshot({ path: 'e2e/screenshots/arch519-title.png' });
  await tapNamedIn(page, 'Title', 'menu-5');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await page.waitForTimeout(500);
  const names = await page.evaluate(() => {
    const s = (window as unknown as { __game: any }).__game.scene.getScene('Select');
    return ['edit-done', 'sortie', 'battle-settings'].map((n) => !!s.children.getByName(n));
  });
  expect(names).toEqual([true, false, false]);
  await expect.poll(async () => (await sheetKeys()).length).toBeGreaterThan(initial.length);
  await page.screenshot({ path: 'e2e/screenshots/team-edit.png' });
  // 初期セーブで見られる英雄を全ページ確認。編成中の3体と直近の2ページ（1ページ10体）まで。
  const pages = await page.evaluate(() => {
    const scene = (window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Select');
    return (scene as unknown as { pages: unknown[] }).pages.length;
  });
  for (let i = 0; i < pages; i++) {
    await tapNamedIn(page, 'Select', 'page-next');
    await page.waitForFunction(() => !(window as unknown as { __game: import('phaser').Game }).__game.scene.getScene('Select').load.isLoading());
    const keys = await sheetKeys();
    expect(keys.length).toBeLessThanOrEqual(initial.length + 20);
    expect(keys).toEqual(expect.arrayContaining(initial));
  }
  await tapNamedIn(page, 'Select', 'edit-done');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await expect.poll(homeUnits).toBe(3);
  await expect.poll(sheetKeys).toEqual(initial);
});

test('ホームの読み込み：地図を初めて開く時に章の枠と地図を読み、再訪でも表示できる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  const scene = (name: string) => page.waitForFunction(n =>
    (window as unknown as { __game?: import('phaser').Game }).__game?.scene.isActive(n), name, { timeout: 30_000 });
  const art = () => page.evaluate(() => {
    const tex = (window as unknown as { __game: import('phaser').Game }).__game.textures;
    return ['story_shard', 'ui_parchment_map', 'ui_stage_frame', 'ui_chapter_tab'].map(k => tex.exists(k));
  });
  await scene('Title');
  expect(await art()).toEqual([true, false, false, false]);
  for (let visit = 0; visit < 2; visit++) {
    await tapNamedIn(page, 'Title', 'menu-0');
    await scene('Story');
    await expect.poll(art).toEqual([true, true, true, true]);
    await page.waitForTimeout(350);
    await tapLogical(page, 110, 676);
    await scene('Title');
  }
});

test('装備の3部位：編成の枠の「武器」から武器のタブが開き、装備すると武器の欄に入る（DECISIONS 306）', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    const ids = ['storm', 'guardian', 'medic'];
    localStorage.setItem(
      'fortress-rogue.save.v1',
      JSON.stringify({
        version: 1, coins: 0, gems: 0, starRule: 2, gearRule: 2,
        units: ids.map((t, i) => ({ uid: `u${i}`, tank: t, xp: 0, stars: 3, skills: {} })),
        team: ids.map((t, i) => ({ tank: t, unit: `u${i}`, pilot: null })),
        gear: [{ uid: 'g1', id: 'hal', lv: 1, q: 0.5, opts: [] }, { uid: 'g2', id: 'w_sword', lv: 1, q: 0.8, opts: [] }, { uid: 'g3', id: 'a_plate', lv: 1, q: 0.5, opts: [] }],
        materials: {}, tutorial: { battle: true },
      }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(400);
  await tapNamedIn(page, 'Title', 'menu-5');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await page.waitForTimeout(500);
  await tapNamedIn(page, 'Select', 'equip-0-weapon');
  await page.waitForTimeout(400);
  await tapNamedIn(page, 'Select', 'pilot-w_sword'); // 種類の最初の1つは種類名で辿れる
  await page.waitForTimeout(300);
  await tapNamedIn(page, 'Select', 'gear-equip');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/gear-weapon.png' });
  const s = await saveData(page);
  expect(s.team[0].weapon).toBe('g2');
  expect(s.team[0].armor ?? null).toBeNull();
});

test('プレイヤー名を決定して再起動し、対戦とランキングに表示する', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?pvp=memory&nameSetup=1');
  const input = page.locator('#nickname');
  await input.fill('公式');
  await page.locator('#player-name button[type=submit]').click();
  await expect(input).toBeVisible();
  await input.fill('シノ丸77');
  await page.locator('#player-name button[type=submit]').click();
  await progressTo(page, '5-6');
  await expect(input).toHaveCount(0);
  await tapLogical(page, 940, 360);
  await page.waitForFunction(() => (window as unknown as { __pvp?: { defenses: Map<string, {name:string}> } }).__pvp?.defenses.get('me')?.name === 'シノ丸77');
  await page.waitForTimeout(400);
  await tapLogical(page, 680, 36);
  await page.waitForFunction(() => {
    type Node = { name?: string; text?: string; list?: Node[] };
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    const found = (o: Node): boolean => (o.name === 'ranking-player' && o.text === 'シノ丸77') || !!o.list?.some(found);
    return game.scene.getScene('Arena').children.list.some(found);
  });
});

test('対戦（プレイヤーどうし）：守りを置き、他の人の守りに挑むと相手の記録に残る（?pvp=memory）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/?pvp=memory');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '5-6');
  await tapLogical(page, 940, 360); // 対戦
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Arena'));
  const arena = () => (window as unknown as { __game: any }).__game.scene.getScene('Arena');
  await page.waitForFunction((f) => (new Function(`return (${f})()`)() as any).children.getByName('arena-net')?.text.startsWith('オンライン'), arena.toString());
  // 自分の守りが置かれた
  expect(await page.evaluate(() => (window as unknown as { __pvp: any }).__pvp.defenses.has('me'))).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/arena-online.png' });
  // 守りの編成の画面
  await tapLogical(page, 705, 676);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/arena-defense.png' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.goto('/?pvp=memory');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '5-6');
  await tapLogical(page, 940, 360);
  await page.waitForFunction((f) => (new Function(`return (${f})()`)() as any).children.getByName('arena-net')?.text.startsWith('オンライン'), arena.toString());
  const isPlayer = await page.evaluate((f) => !!(new Function(`return (${f})()`)() as any).children.getByName('arena-player-1'), arena.toString());
  await tapLogical(page, 790, 590); // 互角の相手に挑む
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    // 復活する英雄（不死など）もいるので、全員が倒れるまで繰り返す
    for (let i = 0; i < 5 && b.tanks.some((t: any) => t.team !== 0 && t.alive); i++) for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  await page.waitForTimeout(300);
  const logs = await page.evaluate(() => [...(window as unknown as { __pvp: any }).__pvp.logs.values()].flat().length);
  expect(logs).toBe(isPlayer ? 1 : 0);
});

test('混戦：非表示中のモードを直接開き、4組で戦って順位でポイントが付く（?pvp=memory）', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, sfx: false })));
  await page.goto('/?pvp=memory');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await progressTo(page, '5-6');
  await tapLogical(page, 940, 360); // 対戦
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Arena'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    game.scene.stop('Arena');
    game.scene.start('Melee');
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Melee'));
  const melee = () => (window as unknown as { __game: any }).__game.scene.getScene('Melee');
  await page.waitForFunction((f) => (new Function(`return (${f})()`)() as any).children.getByName('melee-net')?.text.startsWith('オンライン'), melee.toString());
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/melee.png' });
  await tapLogical(page, 590, 590); // デスマッチ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const hud = (key: string) => (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Hud').children.getByName(key) != null;
  await page.waitForFunction(hud, 'battle-opening', { timeout: 6000 });
  await page.waitForTimeout(640);
  await page.screenshot({ path: 'e2e/screenshots/arch526-opening.png' });
  await page.waitForFunction(() => !(window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Hud').children.getByName('battle-opening'));
  for (let i = 0; i < 4; i++) expect(await page.evaluate(hud, 'conquest-score-' + i)).toBe(true);
  await page.waitForTimeout(390);
  const info = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    return { ffa: b.setup.ffa, teams: [...new Set(b.tanks.filter((t: any) => !t.mob).map((t: any) => t.team))].sort(), n: b.tanks.filter((t: any) => !t.mob).length };
  });
  expect(info.ffa).toBe(true);
  expect(info.teams).toEqual([0, 1, 2, 3]);
  expect(info.n).toBe(12);
  await page.screenshot({ path: 'e2e/screenshots/melee-battle.png' });
  // 陣営2・3を倒し、残り陣営1との勝負で自分が勝つ → 1位
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    for (const tm of [2, 3, 1]) for (let i = 0; i < 5 && b.tanks.some((t: any) => t.team === tm && t.alive); i++) for (const t of b.tanks) if (t.team === tm && t.alive) b.destroy(t, 'hp');
    b.checkEnd();
  });
  await page.waitForFunction(hud, 'melee-champion', { timeout: 6000 });
  await page.waitForTimeout(940);
  expect(await page.evaluate(() => {
    const h = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Hud');
    const button = h.children.getByName('fire-btn');
    return button && (button.cameraFilter & h.cameras.main.id) !== 0;
  })).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/arch527-champ.png' });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => (window as unknown as { __result: any }).__result.melee);
  expect(r.place).toBe(1);
  expect(r.delta).toBe(30);
  await page.screenshot({ path: 'e2e/screenshots/melee-result.png' });
  await revealRewards(page);
  await tapNamedIn(page, 'Result', 'match-stats');
  await tapNamedIn(page, 'Result', 'match-tab-2');
  await tapNamedIn(page, 'Result', 'match-tab-1');
  await page.screenshot({ path: 'e2e/screenshots/match-melee.png' });
  await tapNamedIn(page, 'Result', 'modal-close');
  await tapLogical(page, 640, 570); // 混戦へ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Melee'));
});

test('混戦の陣取り：拠点が3つ出て、手番の上限で点の多い順に順位が付く', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, sfx: false })));
  await page.goto('/?pvp=memory');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Melee');
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Melee'));
  await page.waitForTimeout(400);
  await tapLogical(page, 1005, 590); // 陣取り
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(1500);
  const info = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    return { conquest: b.setup.conquest, bases: b.bases.length, cap: b.setup.ffaTurns };
  });
  expect(info.conquest).toBe(true);
  expect(info.bases).toBe(3);
  // 拠点の上へ寄せたカメラで撮る
  await page.evaluate(() => {
    const bs = (window as unknown as { __battleScene: any }).__battleScene;
    bs.cameras.main.centerOn(bs.battle.bases[1].x, bs.battle.bases[1].y - 60);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'e2e/screenshots/conquest-battle.png' });
  // 自分の組に一番多く点を入れて、手番の上限に
  await page.evaluate(() => {
    const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
    b.scores = { 0: 50, 1: 30, 2: 20, 3: 10 };
    b.turn = b.setup.ffaTurns;
    b.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => (window as unknown as { __result: any }).__result.melee);
  expect(r.place).toBe(1);
  await page.screenshot({ path: 'e2e/screenshots/conquest-result.png' });
});

test('戦場の味方をタップすると、そのキャラの手動／オートが切り替わる', async ({ page }) => {
  await lowQuality(page);
  // 初戦の案内が途中で開いて2回目のタップを遮らないようにする。
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, tutorial: { battle: true } })));
  await page.goto('/?speed=2');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: any }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', team: [{ tankId: 'storm', pilotId: null }, { tankId: 'guardian', pilotId: null }, { tankId: 'vulcan', pilotId: null }], allyControl: 'all', difficulty: 'normal', formation: '3', enemyCount: 3, stageId: 'meadow', seed: 4 } });
  });
  await page.waitForFunction(() => (window as unknown as { __game: any }).__game.scene.getScene('Hud')?.children?.list?.some((c: any) => c.name === 'link-1'));
  // 画面に映っている味方を1人選ぶ（カメラが敵を映しているときは、映るまで待つ）
  const onScreen = () =>
    page.evaluate(() => {
      const bs = (window as unknown as { __game: any }).__game.scene.getScene('Battle');
      const cam = bs.cameras.main;
      for (const t of bs.battle.tanks) {
        if (t.team !== 0 || !t.alive) continue;
        const h = bs.battle.defOf(t).hitbox.h;
        const x = (t.x - cam.worldView.x) * cam.zoom + cam.x;
        const y = (t.y - h / 2 - cam.worldView.y) * cam.zoom + cam.y;
        if (x > 200 && x < 1080 && y > 120 && y < 560) return { id: t.id as number, x, y };
      }
      return null;
    });
  await expect.poll(async () => (await onScreen()) !== null, { timeout: 60000 }).toBe(true);
  const id = (await onScreen())!.id;
  const tapAlly = async () => {
    const pt = await page.evaluate((uid) => {
      const bs = (window as unknown as { __game: any }).__game.scene.getScene('Battle');
      const t = bs.battle.tanks[uid];
      const h = bs.battle.defOf(t).hitbox.h;
      const cam = bs.cameras.main;
      return { x: (t.x - cam.worldView.x) * cam.zoom + cam.x, y: (t.y - h / 2 - cam.worldView.y) * cam.zoom + cam.y };
    }, id);
    const box = (await page.locator('#game canvas').boundingBox())!;
    await page.mouse.click(box.x + (pt.x / 1280) * box.width, box.y + (pt.y / 720) * box.height);
  };
  const isAuto = () => page.evaluate((uid) => (window as unknown as { __game: any }).__game.scene.getScene('Battle').isAuto(uid), id);
  // キャラもカメラも動いているので、外れたら切り替わるまでタップし直す
  const toggleTo = async (want: boolean) => {
    for (let i = 0; i < 8 && (await isAuto()) !== want; i++) {
      await tapAlly();
      await page.waitForTimeout(300);
    }
    expect(await isAuto()).toBe(want);
  };
  const before = await isAuto();
  await toggleTo(!before);
  await page.screenshot({ path: 'e2e/screenshots/tap-auto.png' });
  await toggleTo(before);
});

test('日替わりの収集イベント：タイトルのポスターから入り、再挑戦で残り1回を使い切り、全部倒すと報酬（DECISIONS 470）', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(600);
  await progressTo(page, '1-6');
  await tapNamedIn(page, 'Title', 'title-daily-poster');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('DailyEvent'));
  await page.waitForTimeout(600);
  // 土日は5つのポスターから選ぶ
  const weekend = await page.evaluate(() => {
    const sc = (window as unknown as { __game: any }).__game.scene.getScene('DailyEvent');
    return sc.children.list.some((o: any) => o.name === 'daily-pick-gold');
  });
  if (weekend) {
    await page.screenshot({ path: 'e2e/screenshots/daily_event_weekend.png' });
    await tapNamedIn(page, 'DailyEvent', 'daily-pick-gold');
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: 'e2e/screenshots/daily_event.png' });
  await tapNamedIn(page, 'DailyEvent', 'daily-go-0');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(500);
  expect((await saveData(page)).dailyEvent.used).toBe(1);
  await tapNamedIn(page, 'Hud', 'menu');
  await page.screenshot({ path: 'e2e/screenshots/daily-retry.png' });
  await tapNamedIn(page, 'Hud', 'pause-retry');
  await expect.poll(async () => (await saveData(page)).dailyEvent.used).toBe(2);
  await page.waitForTimeout(600);
  await tapNamedIn(page, 'Hud', 'menu');
  await tapNamedIn(page, 'Hud', 'pause-retry');
  expect((await saveData(page)).dailyEvent.used).toBe(2);
  await tapLogical(page, 640, 280);
  // 波ごとに出てくる魔物を倒し続ける
  for (let i = 0; i < 12; i++) {
    const over = await page.evaluate(() => {
      const b = (window as unknown as { __battleScene: any }).__battleScene.battle;
      for (const t of b.tanks) if (t.team !== 0 && t.alive) b.destroy(t, 'hp');
      // テストでは手番中の時間が止まるため、雑魚更新の最後と同じ判定を呼ぶ。
      b.spawnWaveIfClear();
      b.checkEnd();
      return b.phase === 'over';
    });
    if (over) break;
    await page.waitForTimeout(500);
  }
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  const r = await page.evaluate(() => (window as unknown as { __result: any }).__result);
  expect(r.dailyEvent).toBeTruthy();
  const s = await saveData(page);
  expect(s.dailyEvent.used).toBe(2);
  await revealRewards(page);
  await page.screenshot({ path: 'e2e/screenshots/daily_event_result.png' });
});

test('英雄タイプ：4種類の札で絞り込み、ページをまたいでも全員を選べる', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(ids => {
    const units = ids.map((tank, i) => ({ tank, uid: 'u' + (i + 1), stars: 3, xp: 0, skills: {} }));
    const team = units.slice(0, 3).map(u => ({ tank: u.tank, unit: u.uid }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
  }, HERO_LIST.map(t => t.id));
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  const roster = () => page.evaluate(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
    const { grid } = scene as unknown as { grid: Phaser.GameObjects.Container };
    const tiles = grid.list.filter(o => o.name.startsWith('tank-')) as Phaser.GameObjects.Zone[];
    const symbols = grid.list.filter(o => o.name.startsWith('type-')) as Phaser.GameObjects.Image[];
    return {
      ids: tiles.map(o => o.name.slice(5)),
      labels: grid.list.filter(o => o.name.startsWith('hero-type-')).length,
      icons: symbols.map(o => o.frame.name),
      topLeft: symbols.every((icon, i) => {
        const tile = tiles[i];
        return tile && icon.x < tile.x - tile.width / 4 && icon.y < tile.y - tile.height / 4;
      }),
    };
  });
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Select'));
  const first = await roster();
  const before = (await saveData(page)).team;
  for (const type of HERO_TYPES) {
    await tapNamedIn(page, 'Select', 'filter-' + type);
    const ids = HERO_LIST.filter(t => heroTypeOf(t.id) === type).map(t => t.id);
    const found: string[] = [];
    for (let i = 0; i < Math.ceil(ids.length / 10); i++) {
      if (i) await tapNamedIn(page, 'Select', 'page-next');
      const cards = await roster();
      expect(cards.labels).toBe(0);
      expect(cards.topLeft).toBe(true);
      expect(cards.icons.map(Number)).toEqual(cards.ids.map(() => HERO_TYPES.indexOf(type)));
      found.push(...cards.ids);
    }
    expect(found.sort()).toEqual(ids.sort());
    if (type === 'guard') await page.screenshot({ path: 'e2e/screenshots/type-guard.png' });
  }
  await tapNamedIn(page, 'Select', 'filter-all');
  expect(await roster()).toEqual(first);
  expect((await saveData(page)).team).toEqual(before);
  await page.screenshot({ path: 'e2e/screenshots/type-party.png' });
});

test('火力の型は詳細で確認でき、コントロール系には準備の条件を表示する', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    const units = ['shino', 'flower_fairy', 'marionetta'].map((tank, i) => ({ tank, uid: 'u' + i, stars: 3, xp: 0, skills: {} }));
    const team = units.map(u => ({ tank: u.tank, unit: u.uid }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Select'));
  for (const [id, style, hint] of [
    ['shino', 'アグロ系', '居合い'],
    ['flower_fairy', 'コントロール系', '弱体'],
    ['marionetta', 'コントロール系', '2体以上'],
  ]) {
    const info = await page.evaluate(id => {
      const sc = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
      const menu = sc as unknown as {
        pages: { uid: string; tank: string }[][]; openHero(uid: string, tab: string): void;
        modal: { c: Phaser.GameObjects.Container };
      };
      menu.openHero(menu.pages.flat().find(u => u.tank === id)!.uid, 'info');
      const find = (name: string) => menu.modal.c.getByName(name) as Phaser.GameObjects.Text;
      const hint = find('hero-damage-hint');
      return { style: find('hero-damage-style').text, hint: hint.text, fits: hint.y + hint.height < find('hero-pick').y - 36 };
    }, id);
    expect(info.style).toContain(style);
    expect(info.hint).toContain(hint);
    expect(info.fits).toBe(true);
    await page.waitForTimeout(350);
    await page.screenshot({ path: 'e2e/screenshots/style-' + id + '.png' });
  }
});

test('仲間との相性：スロットに応じて札を替え、連携と弾の連鎖を往復できる', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    const units = ['flower_fairy', 'smoke_alchemist', 'frost_witch'].map((tank, i) =>
      ({ tank, uid: 'u' + (i + 1), stars: 3, xp: 0, skills: {} }));
    const team = units.map(u => ({ tank: u.tank, unit: u.uid }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  const labels = () => page.evaluate(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
    const out: Record<string, string> = {};
    const visit = (list: Phaser.GameObjects.GameObject[]) => {
      for (const obj of list) {
        if ('text' in obj && obj.name) out[obj.name] = String(obj.text);
        if ('list' in obj && Array.isArray(obj.list)) visit(obj.list);
      }
    };
    visit(scene.children.list);
    return out;
  });
  await expect.poll(async () => (await labels())['synergy-focus']).toContain('フローラ');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'e2e/screenshots/synergy-party.png' });
  await tapNamedIn(page, 'Select', 'filter-special'); // 別タイプの候補を選ぶと絞り込みを解除
  await tapNamedIn(page, 'Select', 'synergy');
  expect((await labels())['synergy-count']).toMatch(/^フローラと相性のよい仲間　全\d+人$/);
  expect((await labels())['pair-flower_fairy-guardian']).toContain('肩代わり');
  expect((await labels())['pair-flower_fairy-smoke_alchemist']).toContain('毒');
  expect((await labels())['pair-flower_fairy-frost_witch']).toContain('凍結');
  await page.screenshot({ path: 'e2e/screenshots/synergy-detail.png' });
  await tapNamedIn(page, 'Select', 'synergy-tab');
  expect((await labels())['synergy-example']).toBeUndefined();
  await tapNamedIn(page, 'Select', 'synergy-tab');
  expect((await labels())['synergy-example']).toContain('フローラ');
  const before = (await saveData(page)).team;
  // 控えの続きからも目的の相手へ移動できる。
  for (let i = 0; i < 5 && !(await labels())['pair-flower_fairy-shadow_hunter']; i++) {
    await tapNamedIn(page, 'Select', 'next-candidates');
  }
  await tapNamedIn(page, 'Select', 'show-candidate-shadow_hunter');
  expect((await labels())['match-shadow_hunter']).toBe('足止め');
  expect((await saveData(page)).team).toEqual(before);
  await tapNamedIn(page, 'Select', 'slot-1');
  expect((await labels())['synergy-focus']).toContain('ミアズマ');
  await tapNamedIn(page, 'Select', 'synergy');
  await expect.poll(async () => (await labels())['synergy-count']).toContain('ミアズマと相性のよい仲間');
});

test('放置訓練：編成とタブで往復し、3日分の成長・閃きの保留と交代が残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await lowQuality(page);
  await page.addInitScript(() => {
    const key = 'fortress-rogue.save.v1';
    const aged = sessionStorage.getItem('training-offline');
    if (aged) {
      localStorage.setItem(key, aged);
      sessionStorage.removeItem('training-offline');
    }
    if (localStorage.getItem(key)) return;
    const units = ['shino', 'storm', 'medic'].map((tank, i) =>
      ({ uid: 'u' + (i + 1), tank, xp: 0, stars: i ? 3 : 5, skills: {} }));
    const team = units.map(u => ({ tank: u.tank, unit: u.uid, pilot: null }));
    localStorage.setItem(key, JSON.stringify({ version: 1, starRule: 2, units, team, story: { stars: { '1-6': 1, '3-6': 1 } } }));
  });
  const wait = async (name: string) => {
    await page.waitForFunction(key => (window as unknown as { __game: Phaser.Game }).__game?.scene.isActive(key), name);
    await page.waitForTimeout(600);
  };
  const tap = (name: string) => tapNamedIn(page, 'Training', name);
  const enter = async () => {
    await wait('Title');
    await tapNamedIn(page, 'Title', 'menu-5');
    await wait('Select');
    await tapNamedIn(page, 'Select', 'select-training');
    await wait('Training');
  };
  await page.goto('/');
  await wait('Title');
  await page.screenshot({ path: 'e2e/screenshots/training-title.png' });
  await enter();
  await tap('training-add-0');
  await page.screenshot({ path: 'e2e/screenshots/training-pick.png' });
  await tap('training-pick-shino');
  await tap('training-add-1');
  await tap('training-pick-storm');
  await tap('training-add-2');
  await tap('training-pick-medic');
  expect((await saveData(page)).training.slots).toEqual(['u1', 'u2', 'u3']);
  await tap('training-back');
  await wait('Title');
  // 更新時刻をずらして、オフラインでの成長と抽選を再現。
  await page.evaluate(() => {
    const key = 'fortress-rogue.save.v1', s = JSON.parse(localStorage.getItem(key)!);
    s.training.heroes.forEach((h: { updatedAt: number; waitMs: number }, i: number) => {
      h.updatedAt -= [73, 30, 5][i] * 3600000;
      h.waitMs = 3600000;
    });
    sessionStorage.setItem('training-offline', JSON.stringify(s));
  });
  await page.reload();
  await enter();
  await page.screenshot({ path: 'e2e/screenshots/training-first.png' });
  await tap('insight-ok');
  const first = await saveData(page);
  expect(first.units[0].xp).toBe(xpForLevel(30));
  expect(first.training.heroes[0].insight).toBeTruthy();
  expect(first.training.heroes[1].insight).toBeUndefined();
  await page.screenshot({ path: 'e2e/screenshots/training-board.png' });
  await tap('training-back');
  await wait('Title');
  await page.evaluate(() => {
    const key = 'fortress-rogue.save.v1', s = JSON.parse(localStorage.getItem(key)!);
    const hero = s.training.heroes[0];
    hero.updatedAt -= hero.waitMs;
    hero.insight = { k: 'atk', q: 0.15 };
    hero.pending = { k: 'hp', q: 0.97 };
    sessionStorage.setItem('training-offline', JSON.stringify(s));
  });
  await page.reload();
  await enter();
  await page.screenshot({ path: 'e2e/screenshots/training-compare.png' });
  await tap('modal-close');
  await tap('training-remove-0');
  expect((await saveData(page)).training.heroes[0].pending.q).toBe(0.97);
  await tap('training-notice');
  await tap('insight-replace');
  const result = await saveData(page);
  expect(result.training.heroes[0].insight).toEqual({ k: 'hp', q: 0.97 });
  expect(result.training.heroes[0].pending).toBeUndefined();
  expect(result.training.slots).toEqual([null, 'u2', 'u3']);
  await tap('training-back');
  await wait('Title');
  await tapNamedIn(page, 'Title', 'menu-5');
  await wait('Select');
  await tapNamedIn(page, 'Select', 'select-training');
  await wait('Training');
  await tap('training-select');
  await wait('Select');
  await startBattle(page, 'practice');
  const battle = await page.evaluate(() => {
    const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
    return { mods: s.battle.setup.units[0].gearMods, eye: !!s.children.getByName('insight-eye') };
  });
  expect(battle.mods?.hpMult).toBeCloseTo(1 + (0.03 + 0.03 * 0.97) * 1.3);
  expect(battle.eye).toBe(true);
  await page.screenshot({ path: 'e2e/screenshots/training-battle.png' });
  expect(errors).toEqual([]);
});

test('訓練場の初期状態は1枠。解放条件と閃きの説明を表示する', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game?.scene.isActive('Title'));
  await tapNamedIn(page, 'Title', 'menu-5');
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game?.scene.isActive('Select'));
  await tapNamedIn(page, 'Select', 'select-training');
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game?.scene.isActive('Training'));
  await page.waitForTimeout(700);
  const labels = await page.evaluate(() => {
    const s = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Training');
    return s.children.list.flatMap(item => 'list' in item
      ? (item as Phaser.GameObjects.Container).list.flatMap(o => 'text' in o ? [o.text] : []) : []);
  });
  expect(labels).toContain('ストーリー 1-6 クリアで解放');
  expect(labels).toContain('ストーリー 3-6 クリアで解放');
  await page.screenshot({ path: 'e2e/screenshots/training-initial.png' });
  await tapNamedIn(page, 'Training', 'training-help');
  await page.screenshot({ path: 'e2e/screenshots/training-help.png' });
  await tapNamedIn(page, 'Training', 'modal-close');
  await tapNamedIn(page, 'Training', 'training-back');
});

for (const [id, weapon, film] of [['storm','split','flare'], ['phantom_mirage','duel_shot','prism']] as const) {
  test('レア別の強技 ' + film + ' は代表技だけで発動し操作を止めない', async ({ page }) => {
    type Win = { __battleScene: import('../src/ui/BattleScene').BattleScene };
    await lowQuality(page);
    await page.goto('/');
    await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
    await page.evaluate(tankId => {
      const g = (window as unknown as { __game: Phaser.Game }).__game;
      g.scene.stop('Title');
      g.scene.start('Battle', { config: { mode: 'practice', team: [{ tankId, pilotId: null }], allyControl: 'all',
        difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
    }, id);
    await page.waitForFunction(() => (window as unknown as Win).__battleScene?.isPlayerTurn);
    await waitForOwnSkills(page);
    await page.waitForTimeout(700);
    await page.evaluate(w => {
      const s = (window as unknown as Win).__battleScene;
      s.cmdWeapon(s.battle.defOf(s.battle.active!).weapons.indexOf(w));
      s.cmdFire();
    }, weapon);
    await page.waitForFunction(f => {
      const s = (window as unknown as Win).__battleScene;
      const root = s.children.getByName('hero-special') as Phaser.GameObjects.Container | null;
      const fx = root?.getByName('skill-film-' + f) as Phaser.GameObjects.Image | null;
      const mark = root?.getByName(f === 'flare' ? 'hero-mark-fan' : 'hero-mark-duel') as Phaser.GameObjects.Graphics | null;
      return fx && mark && mark.alpha > .3 && Number(fx.frame.name) >= 7 && s.specialHudAlpha === 1;
    }, film, { timeout: 5000 });
    await page.screenshot({ path: 'e2e/screenshots/shared-' + film + '.png' });
    await page.waitForFunction(() => !(window as unknown as Win).__battleScene.children.getByName('hero-special'));
  });
}

test.describe('発射ボタンの長押し', () => {
  test.use({ hasTouch: true });
  test('弓の強さは精密中も引いた距離に連動し、中心・発射側を先に離す・引かずに離す操作で狙いを終了（取り消し枠は DECISIONS 647 でやめた）', async ({ page }) => {
    await startBattle(page, 'practice', '', 'meadow');
    await page.waitForFunction(() => {
      const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      return s.aimable && s.fortressAim && s.battle.active?.grounded && s.scene.isActive('Hud');
    });
    const touch = fireTouches(page);
    const read = () => page.evaluate(() => {
      const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
      const a = s.battle.tanks[0];
      const hud = s.scene.get('Hud');
      return { mode: s.aiming, fine: s.aimFine !== null, ready: s.drawReady, angle: a.angle, power: a.power,
        shown: s.shownPower, shots: s.lastAim.size, shot: s.lastAim.get(a.id)?.power, zoom: s.zoomLevel,
        input: hud.children.getByName('aim-pull')?.input?.enabled, pan: s.manualPan };
    });
    const before = await read();
    for (const action of ['引かない', '弱すぎる', '中心', '枠で発射を離す', '発射']) {
      await touch('touchstart', 1);
      await expect.poll(read).toMatchObject({ mode: true, input: true, shown: 0, ready: false, shots: 0 });
      if (action === '引かない') {
        await touch('touchend', 1);
      } else {
        await touch('touchstart', 2, 820, 340);
        if (action === '弱すぎる') {
          await touch('touchmove', 2, 800, 340);
        } else if (action.startsWith('枠')) {
          await touch('touchmove', 2, 290, 270);
          if (action === '枠で発射を離す') {
            await touch('touchend', 1);
            // 発射側を先に離しても、猶予（FIRE_RELEASE_GRACE_MS）の間は引く指を離せば撃つ。引いたまま猶予を過ぎると取り消し
            await page.waitForTimeout(300);
          }
        } else {
          await touch('touchmove', 2, 742, 340);
          await expect.poll(read).toMatchObject({ fine: true, angle: 0, ready: true, shown: 40, power: 40 });
          // 精密切り替え時の振動から40ms以上離し、最大の前後を行き来しても合図は1回。
          await page.waitForTimeout(60);
          const pulses = await page.evaluateHandle(() => {
            const values: number[] = [];
            Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (ms: number) => {
              values.push(ms);
              return true;
            } });
            return values;
          });
          await touch('touchmove', 2, 590, 340);
          await expect.poll(read).toMatchObject({ fine: true, angle: 0, shown: 100, power: 100 });
          await touch('touchmove', 2, 628, 340);
          await page.waitForTimeout(60);
          await touch('touchmove', 2, 625, 340);
          expect(await pulses.jsonValue()).toHaveLength(1);
          await pulses.dispose();
          await touch('touchmove', 2, 703, 340);
          await expect.poll(read).toMatchObject({ fine: true, angle: 0, shown: 60, power: 60 });
          if (action === '中心') {
            await touch('touchmove', 2, 819, 340);
            await expect.poll(read).toEqual(before);
          } else {
            await page.screenshot({ path: 'e2e/screenshots/bow-precision.png' });
          }
        }
        await touch('touchend', 2);
        if (action !== '発射') await expect.poll(read).toEqual(before);
        else await expect.poll(read).toMatchObject({ mode: false, input: false, shots: 1, shot: 60 });
        if (action !== '枠で発射を離す') await touch('touchend', 1);
      }
      if (action !== '発射') await expect.poll(read).toEqual(before);
      else await expect.poll(read).toMatchObject({ mode: false, input: false, shots: 1, shot: 60 });
    }
  });

  for (const release of ['引いた指を先に離す', '同時に離して発射側から通知される', '同時に離して引く側から通知される'] as const) {
    test(release + '場合も一度だけ発射。構えを解くと視点も元に戻る', async ({ page }) => {
      await startBattle(page, 'practice', '', 'meadow');
      await page.waitForFunction(() => {
        const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
        return s.aimable && s.fortressAim && s.battle.active?.grounded && s.scene.isActive('Hud');
      });
      const touch = fireTouches(page);
      const read = () => page.evaluate(() => {
        const s = (window as unknown as { __battleScene: import('../src/ui/BattleScene').BattleScene }).__battleScene;
        const a = s.battle.tanks[0], cam = s.cameras.main;
        return { x: Math.round((a.x - cam.worldView.x) * cam.zoom),
          y: Math.round((a.y - s.battle.defOf(a).hitbox.h / 2 - cam.worldView.y) * cam.zoom),
          angle: a.angle, facing: a.facing, power: a.power, drawing: !!s.draw, aim: s.aiming, charge: !!s.powerCharge,
          shots: s.lastAim.size, shot: s.lastAim.get(a.id), pan: s.manualPan?.x, view: cam.scrollX,
          weapon: a.weaponId, unitX: a.x, count: a.stats.shots };
      });
      await page.waitForTimeout(1100);
      const init = await read();
      const unchanged = { aim: false, drawing: false, charge: false, shots: 0, angle: init.angle, power: init.power, facing: init.facing };
      // 押した瞬間に狙いモード（DECISIONS 671）。引かずに離すと撃たずに元へ戻る
      await touch('touchstart', 1);
      await expect.poll(read).toMatchObject({ aim: true, drawing: false, shots: 0 });
      await touch('touchend', 1);
      await expect.poll(read).toMatchObject(unchanged);
      await touch('touchstart', 1, init.x, init.y);
      await touch('touchmove', 1, init.x - 50, init.y + 10);
      expect(await read()).toMatchObject(unchanged);
      await touch('touchend', 1);
      await touch('touchstart', 1, 851, 320);
      await touch('touchmove', 1, 551, 320);
      await touch('touchend', 1);
      await page.waitForTimeout(450);
      const panned = await read();
      expect(panned.pan).toEqual(expect.any(Number));
      const separate = release === '引いた指を先に離す';
      // 取り消しボタンは DECISIONS 647 でやめた（左を置いただけ＝持ち替えは撃たない）
      const modes = separate ? ['持ち替え', '戻す', '中断', '右を離す', '放つ'] : ['放つ'];
      for (const mode of modes) {
        await touch('touchstart', 1);
        await expect.poll(read, { intervals: [50] }).toMatchObject({ aim: true, drawing: false, shots: 0 });
        expect((await read()).pan).not.toBe(panned.pan);
        const restored = { ...unchanged, pan: panned.pan };
        if (mode === '取り消し' || mode === '持ち替え') {
          // 右の指（発射ボタン）を動かしても弦は引かない（DECISIONS 657）。左を置いただけでも撃たない。
          await touch('touchmove', 1, 1092, 680);
          await page.waitForTimeout(100);
          expect(await read()).toMatchObject({ aim: true, drawing: false, shots: 0 });
          await touch('touchstart', 2, mode === '取り消し' ? 290 : 600, 270);
          if (mode === '取り消し') await expect.poll(read).toMatchObject(restored);
          await touch('touchend', 2);
          await expect.poll(read).toMatchObject(restored);
          await touch('touchend', 1);
          continue;
        }
        // 左手の開始点は歩行パッドやスキルの上でもよい。左右の画面座標では判別しない。
        const [sx, sy, dx, dy] = separate ? [205, 480, -70, 35] : [1120, 360, 140, 70];
        await touch('touchstart', 2, sx, sy);
        await touch('touchmove', 2, sx + dx, sy + dy);
        await touch('touchmove', 1, 1180, 632);
        const shot = { angle: 26.5, facing: separate ? 1 : -1, power: separate ? 40 : 80.5 };
        await expect.poll(read).toMatchObject({ ...shot, shots: 0, drawing: true, unitX: init.unitX, weapon: init.weapon });
        if (mode === '戻す') {
          await expect.poll(async () => (await read()).view).not.toBe(panned.view);
          await touch('touchmove', 2, sx, sy);
          await expect.poll(read).toMatchObject(restored);
          await touch('touchmove', 2, sx + dx, sy + dy);
          await page.waitForTimeout(100);
          expect(await read()).toMatchObject(restored);
        }
        if (mode === '右を離す') {
          await touch('touchend', 1);
          await expect.poll(read).toMatchObject(restored);
          await touch('touchmove', 2, 120, 540);
          await touch('touchend', 2);
          expect(await read()).toMatchObject(restored);
          continue;
        }
        if (mode === '放つ' && separate) await page.screenshot({ path: 'e2e/screenshots/hold-fire.png' });
        if (separate) await touch(mode === '中断' ? 'touchcancel' : 'touchend', 2);
        else await touch('endBoth', release === '同時に離して発射側から通知される' ? 1 : 2);
        const result = mode === '放つ' ? { aim: false, shots: 1, count: 1, shot } : restored;
        await expect.poll(read).toMatchObject(result);
        if (separate) {
          await touch('touchmove', 1, 1100, 645);
          await touch('touchend', 1);
          expect(await read()).toMatchObject(result);
        }
      }
    });
  }
});

test.describe('変身攻撃のタッチ操作', () => {
  test.use({ hasTouch: true });
  for (const id of ['glen', 'setsuna'] as const) test('変身中の通常攻撃を操作する ' + id, async ({ page }) => {
    const state = await startNinjaPractice(page, id);
    type Win = { __battleScene: import('../src/ui/BattleScene').BattleScene };
    const x = (await state()).x;
    await page.evaluate(() => {
      const s = (window as unknown as Win).__battleScene;
      const me = s.battle.active!, form = s.battle.defOf(me).fieldForm!;
      s.battle.zones.push({ kind: form.element, id: 300, ownerId: me.id, team: me.team,
        x: me.x, y: me.y - 8, radius: 55, turnsLeft: 3, amount: 0 });
      s.aimSet(20);
    });
    await page.waitForTimeout(400);
    await tapNamedIn(page, 'Hud', 'weapon-0');
    const touch = fireTouches(page);
    await touch('touchstart', 1);
    await expect.poll(state).toMatchObject({ weapon: 'normal', x, shots: 0, aiming: true });
    await touch('touchstart', 2, 710, 390);
    await touch('touchmove', 2, 560, 445);
    await expect.poll(state).toMatchObject({ fine: true, shots: 0, leaps: 0, x });
    await page.screenshot({ path: 'e2e/screenshots/form-attack-' + id + '.png' });
    await touch('touchend', 2);
    // ガルドと同じく、跳躍回数は射撃の統計とは別。
    await expect.poll(state).toMatchObject({ aiming: false, shots: id === 'glen' ? 0 : 1, charge: false, leaps: id === 'glen' ? 1 : 0 });
    await touch('touchend', 1);
    expect(await page.evaluate(() => {
      const b = (window as unknown as Win).__battleScene.battle;
      return b.eventLog.some(e => e.type === 'iai' && e.unitId === 0);
    })).toBe(id === 'setsuna');
    await expect.poll(async () => (await state()).x).not.toBe(x);
  });
});

test('省電力でホーム待機と全員オートを軽くし、操作でホームの描画を戻す', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ powerSave: true, bgm: false, sfx: false }));
  });
  await page.goto('/?auto=1');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  const cap = () => page.evaluate(() => (window as unknown as { __game: Phaser.Game }).__game.loop.fpsLimit);
  await expect.poll(cap).toBe(20);
  await page.mouse.click(10, 10);
  await expect.poll(cap).toBe(30);
  await toSelect(page);
  await page.waitForFunction(() => (window as unknown as { __game: Phaser.Game }).__game.scene.isActive('Select'));
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => {
    const scene = (window as unknown as { __battleScene?: { battle?: { tick: number }; effects: { intensity: number } } }).__battleScene;
    return scene?.battle && scene.battle.tick > 30 && scene.effects.intensity === 0.75;
  });
  expect(await cap()).toBe(30);
});

test('対戦で敗北した時も両陣営の戦績を確認し、ランク結果を変えずに戻れる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as {__game:Phaser.Game}).__game?.scene.isActive('Title'));
  await progressTo(page, '5-6');
  type App = { __game: Phaser.Game; __battleScene?: import('../src/ui/BattleScene').BattleScene };
  await page.waitForFunction(() => (window as unknown as App).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as App).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: {
      mode: 'vsAi', team: ['shino', 'elf_archer', 'guardian'].map(tankId => ({ tankId, pilotId: null })),
      enemies: ['guardian', 'shino', 'elf_archer'].map(tankId => ({ tankId, level: 3, stars: 3 })),
      arena: { name: '月影の騎士団', tier: 1 }, allyControl: 'all', difficulty: 'normal',
      formation: '3', enemyCount: 3, stageId: 'meadow', seed: 11,
    } });
  });
  await page.waitForFunction(() => (window as unknown as App).__battleScene?.battle);
  await page.evaluate(() => {
    const b = (window as unknown as App).__battleScene!.battle;
    const end = b as unknown as { destroy(t: object, cause: string): void; checkEnd(): boolean };
    const units = b.tanks;
    for (const [sourceId, unitId, amount, linkedBy] of [[0, 3, 935, [1]], [1, 4, 410, []], [2, 4, 249, []],
      [3, 0, 512, [5]], [4, 1, 1420, [3]], [5, 2, 627, []]] as const) {
      b.contrib.onEvent({ type: 'damage', unitId, sourceId, amount, hpAfter: 800, linkedBy }, units);
    }
    for (const guardId of [2, 3]) b.contrib.onEvent({ type: 'intercept', guardId, saved: 438 }, units);
    for (const sourceId of [1, 5]) b.contrib.onEvent({ type: 'heal', sourceId, unitId: sourceId, amount: 360 }, units);
    for (const t of units) if (t.team === 0 && t.alive) end.destroy(t, 'hp');
    end.checkEnd();
  });
  await page.waitForFunction(() => (window as unknown as App).__game.scene.getScene('Result').children.getByName('match-stats'));
  const first = await saveData(page);
  await tapNamedIn(page, 'Result', 'match-stats');
  await page.waitForFunction(() => (window as unknown as App).__game.scene.getScene('Result').children.getByName('match-modal'));
  await page.screenshot({ path: 'e2e/screenshots/match-defeat.png' });
  await tapNamedIn(page, 'Result', 'modal-close');
  await tapNamedIn(page, 'Result', 'to-mode');
  await page.waitForFunction(() => (window as unknown as App).__game.scene.isActive('Arena'));
  expect((await saveData(page)).arena.points).toBe(first.arena.points);
});

test('守護の移動中だけ範囲と仲間を示し、肩代わり後は元の位置に戻る', async ({ page }) => {
  type View = import('../src/rendering/tankView').TankView;
  type Win = { __battleScene: {
    battle: import('../src/core/battle').Battle;
    isPlayerTurn: boolean; views: View[]; cmdMove(dir: 0 | 1): void;
    handleEvents(events: import('../src/core/types').BattleEvent[]): void;
  } };
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await page.evaluate(() => {
    const g = (window as unknown as { __game: Phaser.Game }).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', enemies: [{ tankId: 'orc_warrior' }], team: ['guardian', 'storm'].map(tankId => ({ tankId, pilotId: null })),
      allyControl: 'all', difficulty: 'normal', formation: '1', enemyCount: 1, stageId: 'fortress', seed: 11 } });
  });
  await page.waitForFunction(() => (window as unknown as Win).__battleScene?.isPlayerTurn);
  const result = await page.evaluate(async () => {
    const s = (window as unknown as Win).__battleScene;
    const b = s.battle;
    const [g, a, enemy] = b.tanks;
    b.activeId = g.id;
    const v = s.views[0];
    const ranges: number[][] = [];
    const show = v.showCoverRange.bind(v);
    v.showCoverRange = (r, allies) => { ranges.push([r, ...allies.map(u => u.id)]); show(r, allies); };
    Object.assign(a, { x: g.x + 46, y: g.y });
    s.cmdMove(1);
    await new Promise(resolve => setTimeout(resolve, 300));
    s.cmdMove(0);
    await new Promise(resolve => setTimeout(resolve, 150));
    const count = ranges.length;
    Object.assign(a, { x: g.x + 46, y: g.y });
    (b as unknown as { iaiStrike(t: typeof g, o: typeof g, w: string, base: number): void }).iaiStrike(enemy, a, 'iai', 100);
    s.handleEvents(b.drainEvents());
    v.sync(.16, true);
    const dash = v.body.x - g.x;
    v.sync(.45, true);
    const back = Math.abs(v.body.x - g.x);
    await new Promise(resolve => setTimeout(resolve, 150));
    return { active: b.active?.defId, ranges, stopped: ranges.length === count, dash, back };
  });
  expect(result.active).toBe('guardian');
  expect(result.ranges).toContainEqual([85, 1]);
  expect(result.stopped).toBe(true);
  expect(result.dash).toBeGreaterThan(15);
  expect(result.back).toBeLessThan(2);
});

test('対戦の入れ替えは毎日初回無料、再入場後も広告完了でだけ更新', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  type App = { __game: Phaser.Game };
  const wait = (name: string) => page.waitForFunction(n => (window as unknown as App).__game?.scene.isActive(n), name);
  await wait('Title');
  await progressTo(page, '5-6');
  await tapNamedIn(page, 'Title', 'menu-2');
  await wait('Arena');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'e2e/screenshots/arena-631.png' });
  expect(await page.evaluate(() => {
    const a = (window as unknown as App).__game.scene.getScene('Arena');
    return ['arena-free', 'arena-practice', 'arena-melee', 'menu-dock'].some(k => !!a.children.getByName(k));
  })).toBe(false);
  const tap = (name: string) => tapNamedIn(page, 'Arena', name);
  const seed = async () => (await saveData(page)).arena.seed;
  const first = await seed();
  await tap('arena-reroll');
  expect(await seed()).toBe(first + 1);
  await tap('arena-back');
  await wait('Title');
  await tapNamedIn(page, 'Title', 'menu-2');
  await wait('Arena');
  await tap('arena-reroll');
  await tap('arena-ad-close');
  expect(await seed()).toBe(first + 1);
  await tap('arena-reroll');
  await page.waitForTimeout(3500);
  await tap('arena-ad-close');
  expect(await seed()).toBe(first + 2);
});

for (const [stage, tankId, film] of [
  ['1-6','orc_chief','cleave'], ['2-6','hydra','venom'], ['3-6','dragon','amethyst'],
  ['4-6','golem','shatter'], ['5-6','cyclops','quake'], ['8-6','abyss_summoner','eclipse'],
  ['6-6','dragon','amethyst'], ['7-6','hydra','cleave'], ['9-6','abyss_summoner','eclipse'],
  ['10-6','dragonblood_giant','quake'], ['11-6','dragonblood_hydra','venom'], ['12-6','dragon','amethyst'],
]) test('章ボス演出 ' + stage + ' ' + film, async ({ page }, testInfo) => {
  type App = { __game: Phaser.Game; __battleScene: import('../src/ui/BattleScene').BattleScene };
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
      version: 1, starRule: 2, units: [{ uid: 'u0', tank: 'storm', stars: 3, xp: 0, skills: {} }],
      team: [{ unit: 'u0', tank: 'storm' }], tutorial: { battle: true }, story: { stars: { '1-5': 1 } },
    }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as App).__game?.scene.isActive('Title'));
  await page.evaluate(([id, boss]) => {
    const g = (window as unknown as App).__game;
    g.scene.stop('Title');
    g.scene.start('Battle', { config: { mode: 'vsAi', story: { stageId: id }, team: [{ tankId: 'storm', pilotId: null }],
      enemies: [{ tankId: boss }], allyControl: 'all', difficulty: 'normal', formation: '1',
      enemyCount: 1, stageId: 'lair', seed: 12 } });
  }, [stage,tankId]);
  await page.waitForFunction(() => (window as unknown as App).__battleScene?.isPlayerTurn);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const b = (window as unknown as App).__battleScene.battle;
    for (let i = 0; i < 20000 && !b.bossWarning?.ready; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    if (!b.bossWarning?.ready) throw Error('予告後の手番なし');
  });
  await page.waitForFunction(id => {
    const s = (window as unknown as App).__battleScene;
    const sheetKey = 'sheet_chapter_boss_' + id.split('-')[0];
    const boss = s.children.list.some(o => 'texture' in o && (o as Phaser.GameObjects.Image).texture.key === sheetKey);
    const hud = s.scene.get('Hud').children;
    const icon = hud.getByName('boss-hp-icon') as Phaser.GameObjects.Image | null;
    return boss && icon?.texture.key === sheetKey && s.children.getByName('boss-danger') && hud.getByName('boss-warning');
  }, stage, { timeout: 10000 });
  await page.screenshot({ path: testInfo.outputPath('warning-' + stage + '.png') });
  await page.evaluate(() => {
    const b = (window as unknown as App).__battleScene.battle;
    for (let i = 0; i < 10000 && !b.bossStrike; i++) {
      if (b.phase === 'aiming') b.apply({ type: 'endTurn' });
      b.step();
    }
    if (!b.bossStrike) throw Error('大技未発動');
  });
  await page.waitForFunction(key => {
    const s = (window as unknown as App).__battleScene;
    const c = s.children.getByName('boss-art') as Phaser.GameObjects.Container;
    return c?.getByName('skill-film-' + key) && (s.battle.bossStrike?.ticks ?? 0) >= 98;
  }, film, { timeout: 10000 });
  await page.screenshot({ path: testInfo.outputPath('boss-' + stage + '.png') });
  await page.waitForFunction(() => {
    const s = (window as unknown as App).__battleScene;
    return !s.children.getByName('boss-art') && !s.battle.bossStrike && s.battle.tanks[0].stats.damageTaken > 0;
  }, null, { timeout: 10000 });
  expect(errors).toEqual([]);
});
