import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** ゲーム内の論理座標(1280x720)を画面座標に変換してクリック */
async function tapLogical(page: Page, x: number, y: number) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.mouse.click(box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height);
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
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, powerMode: 'numeric' })));
}

async function startBattle(page: Page, mode: 'vsAi' | 'practice', query = '') {
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 640, mode === 'vsAi' ? 300 : 372);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
}

test('タイトル→機体選択→戦闘画面が表示され、3D背景と戦闘キャンバスが共存する', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/screenshots/title.png' });
  await tapLogical(page, 640, 300);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/select.png' });
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(2500);
  await expect(page.locator('#bg')).toBeVisible();
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/battle.png' });
});

test('プレイヤー操作：角度・パワー・武器を変えて発射すると地形が破壊されターンが進む', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'vsAi', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 90_000 }).toBe(true);
  const before = (await snap(page))!;
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await tapLogical(page, 756, 668); // パワー＋
  await tapLogical(page, 1004, 644); // 3番目の武器（ストームは地形破壊弾）
  const adjusted = (await snap(page))!;
  expect(adjusted.angle).toBe(before.angle + 2);
  expect(adjusted.power).toBe(before.power + 1);
  expect(adjusted.weapon).not.toBe(before.weapon);
  await tapLogical(page, 1172, 628); // 発射
  await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/battle-shot.png' });
  await expect.poll(async () => (await snap(page))!.turn, { timeout: 60_000 }).toBeGreaterThan(before.turn);
  expect((await snap(page))!.solid).toBeLessThan(before.solid);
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
    await page.touchscreen.tap(box.x + (404 / 1280) * box.width, box.y + (690 / 720) * box.height); // 角度＋
    expect((await snap(page))!.angle).toBe(before.angle + 1);
    await page.touchscreen.tap(box.x + (1172 / 1280) * box.width, box.y + (628 / 720) * box.height); // 発射
    await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'e2e/screenshots/mobile.png' });
  });
});

/** 所持データを事前に用意する（全機体・全パイロット所持） */
async function ownEverything(page: Page, coins = 1500) {
  await page.addInitScript((coins) => {
    const tanks = Object.fromEntries(['storm', 'vulcan', 'phantom', 'storm_blaze', 'vulcan_titan', 'phantom_mirage', 'storm_zenith', 'vulcan_meteor', 'phantom_nocturne', 'guardian', 'medic', 'commander', 'striker'].map((k) => [k, 1]));
    const pilots = Object.fromEntries(['hal', 'mina', 'gou', 'sora', 'rei', 'kagura', 'jin', 'artemis', 'crow', 'elena'].map((k) => [k, 1]));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, coins, tanks, pilots, pity: { pilot: 0, tank: 0 }, selectedTank: 'storm', selectedPilot: 'hal', totalPulls: 0, battlesWon: 0 }));
  }, coins);
}

const saveData = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1') ?? 'null'));

test('ガチャ：10連で入手→所持コアが減り、所持データが保存される', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 640, 444); // ガチャ
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Gacha'));
  await page.screenshot({ path: 'e2e/screenshots/gacha.png' });
  await tapLogical(page, 810, 628); // 10連
  await page.waitForFunction(() => (window as unknown as { __gacha?: any }).__gacha?.overlay?.getByName('gacha-ok'), null, { timeout: 120_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/gacha-result.png' });
  const s = await saveData(page);
  expect(s.coins).toBe(600);
  expect(s.totalPulls).toBe(10);
  const owned = Object.values(s.pilots as Record<string, number>).reduce((a, b) => a + b, 0);
  expect(owned).toBe(11); // 初期1 + 10連
  // OK（表示直後のフレームでは反応しないことがあるため、閉じるまで再タップ）
  await expect
    .poll(async () => {
      await tapLogical(page, 640, 668);
      await page.waitForTimeout(300);
      return page.evaluate(() => !!(window as unknown as { __gacha: any }).__gacha.overlay);
    }, { timeout: 20_000 })
    .toBe(false);
});

test('編成：入手済みの機体とパイロットで出撃でき、補正が戦闘に反映される', async ({ page }) => {
  await lowQuality(page);
  await ownEverything(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 640, 300);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  // 2枠目を選び、ファントム・ノクターン＋クロウを割り当てる
  await tapLogical(page, 24 + 412 + 200, 56 + 52);
  await tapLogical(page, 24 + 3 * 124 + 59, 172 + 1 * 90 + 42); // ファントム・ノクターン（9番目）
  await tapLogical(page, 24 + 8 * 70 + 32, 464 + 32); // クロウ
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/hangar.png' });
  const s = await saveData(page);
  expect(s.team[1]).toEqual({ tank: 'phantom_nocturne', pilot: 'crow' });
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
  expect(info.tank).toBe('phantom_nocturne');
  expect(info.pilot).toBe('crow');
  expect(info.delayMult).toBeCloseTo(0.72 * 0.94);
  expect(info.width).toBeGreaterThan(1200); // チーム戦は広いフィールド
});

test('溜め撃ち：発射ボタン長押しでパワーが溜まり、離すと発射される', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, powerMode: 'charge' })));
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.charge?.power ?? 0)).toBeGreaterThan(30);
  await page.screenshot({ path: 'e2e/screenshots/charge.png' });
  await page.keyboard.up('Space');
  await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
  const shot = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks[0].lastShot);
  expect(shot.power).toBeGreaterThan(30);
  expect(shot.power).toBeLessThan(100);
  // 発射されたパワーがコマンドとして記録されている（リプレイ可能）
  const logged = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.commandLog.filter((c: any) => c.cmd.type === 'power').length);
  expect(logged).toBeGreaterThan(0);
});

test('角度スライダー：目盛りをタップ・ドラッグした位置がそのまま角度になる', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  const angle = async () => (await snap(page))!.angle;
  const yOf = (a: number) => 528 - (a / 90) * (528 - 208);
  const start = await angle();
  // フィールドのドラッグでは角度は変わらない
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await page.mouse.move(560, 220, { steps: 5 });
  await page.mouse.up();
  expect(await angle()).toBe(start);
  // 30°の目盛りをタップ → 30°
  await page.mouse.move(1236, yOf(30));
  await page.mouse.down();
  expect(await angle()).toBe(30);
  // そのまま70°までドラッグ（つまみの左に角度が大きく表示される）
  await page.mouse.move(1236, yOf(70), { steps: 8 });
  expect(await angle()).toBe(70);
  await page.screenshot({ path: 'e2e/screenshots/angle-slider.png' });
  // スライダーの外（左）へ指がずれても、離すまで縦位置で追従
  await page.mouse.move(1100, yOf(55), { steps: 6 });
  expect(await angle()).toBe(55);
  await page.mouse.up();
  await page.mouse.move(1236, yOf(10), { steps: 4 });
  expect(await angle()).toBe(55);
});

test('ジャンプ：ボタンで跳び、移動力を消費して着地する', async ({ page }) => {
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
  // →（前進）を押したまま右側のジャンプボタン → 前方へ跳ぶ
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(150);
  await tapLogical(page, 1081, 644); // ジャンプ（右側）
  await expect.poll(async () => (await state()).grounded).toBe(false);
  await page.screenshot({ path: 'e2e/screenshots/jump.png' });
  await expect.poll(async () => (await state()).grounded, { timeout: 10_000 }).toBe(true);
  await page.keyboard.up('ArrowRight');
  const after = await state();
  expect(after.jumps).toBe(1);
  expect(after.moveUsed).toBeGreaterThanOrEqual(before.moveUsed + 30);
  expect(after.x).toBeGreaterThan(before.x + 20); // 前方へ跳んだ
});

test('ボス戦：編成で「ボス」を選ぶと竜の巣で巨竜と手下2体が現れる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 640, 300);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 657, 568); // 敵：ボス
  await tapLogical(page, 1130, 682);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  const info = await page.evaluate(() => {
    const b = (window as unknown as { __battleScene?: any }).__battleScene.battle;
    return { stage: b.stage.id, enemies: b.tanks.filter((t: any) => t.team !== 0).map((t: any) => t.defId) };
  });
  expect(info.stage).toBe('lair');
  expect(info.enemies).toHaveLength(3);
  expect(info.enemies[0]).toBe('dragon');
});
