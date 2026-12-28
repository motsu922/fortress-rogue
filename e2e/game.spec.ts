import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { HERO_LIST, TANKS } from '../src/data/tanks';
import { HERO_TYPES, heroTypeOf } from '../src/data/heroTypes';
import { AD_GEMS } from '../src/data/shop';
import { GACHA } from '../src/data/gacha';
import { xpForLevel } from '../src/meta/progression';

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

async function lowQuality(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false, powerMode: 'numeric' }));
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

/** 編成の画面を直接開く */
async function toSelect(page: Page) {
  await page.evaluate(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    game.scene.stop('Title');
    game.scene.start('Select', { mode: 'vsAi' });
  });
  await page.waitForFunction(() => {
    const game = (window as unknown as { __game: Phaser.Game }).__game;
    return game.scene.isActive('Select') && !!game.scene.getScene('Select').children.getByName('grow-selected');
  });
}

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

test('旧装備を開くとフック・風・地形破壊が新しい効果に置き換わる', async ({ page }) => {
  await lowQuality(page);
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({
      version: 1, starRule: 2, gearRule: 2, tutorial: { battle: true },
      units: [{ uid: 'u1', tank: 'storm', xp: 0, stars: 3, skills: {} }],
      team: [{ unit: 'u1', tank: 'storm', gear: 'g1', pilot: 'jin' }],
      gear: [{ uid: 'g1', id: 'jin', lv: 5, q: .8, plus: 10, lock: true,
        opts: ['wind', 'crater', 'hookRange'].map(k => ({ k, q: .8 })) }],
    }));
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  await toSelect(page);
  await tapNamedIn(page, 'Select', 'equip-0');
  const labels = await page.evaluate(() => {
    const scene = (window as unknown as { __game: Phaser.Game }).__game.scene.getScene('Select');
    const { modal } = scene as unknown as { modal: { c: Phaser.GameObjects.Container } };
    return modal.c.list.filter((o): o is Phaser.GameObjects.Text => o.type === 'Text').map(o => o.text);
  });
  expect(labels).toEqual(expect.arrayContaining(['通常攻撃ダメージ', 'HP80%以上で威力', '会心ダメージ', '技ダメージ']));
  expect(labels.join(' ')).not.toMatch(/フック|風の影響|地形を壊す/);
  await page.screenshot({ path: 'e2e/screenshots/gear-valley.png' });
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
  expect(s.gems).toBe(550); // ログイン1日目250＋ミッション300
  expect(s.daily.loginDays).toBe(1);
  expect(s.daily.claimed).toEqual(['m_login']);
  await page.screenshot({ path: 'e2e/screenshots/daily.png' });
});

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
  // 持っている英雄が2ページ以上になるセーブ（星詠みの姫は持たない）
  await page.addInitScript(ids => {
    const units = ids.map((tank, i) => ({ tank, uid: 'u' + (i + 1), stars: 3, xp: 0, skills: {} }));
    const team = units.slice(0, 3).map(u => ({ tank: u.tank, unit: u.uid }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
  }, ['storm', 'guardian', 'medic', ...HERO_LIST.map(h => h.id).filter(id => !['storm', 'guardian', 'medic', 'star_princess'].includes(id))].slice(0, 24));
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
  // 見下ろしのおまかせ対戦（DECISIONS 751）。あきらめて負けても、相手の守りの記録に残る
  await expect(page.locator('#rivals .member')).toHaveCount(3);
  await page.locator('#pause').click();
  await page.getByRole('button', { name: 'あきらめる' }).click();
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Result'), null, { timeout: 20_000 });
  await page.waitForTimeout(300);
  const logs = await page.evaluate(() => [...(window as unknown as { __pvp: any }).__pvp.logs.values()].flat().length);
  expect(logs).toBe(isPlayer ? 1 : 0);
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
  await page.addInitScript(ids => {
    const units = ids.map((tank, i) =>
      ({ tank, uid: 'u' + (i + 1), stars: 3, xp: 0, skills: {} }));
    const team = units.slice(0, 3).map(u => ({ tank: u.tank, unit: u.uid }));
    localStorage.setItem('fortress-rogue.save.v1', JSON.stringify({ version: 1, units, team, starRule: 2, tutorial: { battle: true } }));
  }, ['flower_fairy', 'smoke_alchemist', 'frost_witch', ...HERO_LIST.map(h => h.id).filter(id => !['flower_fairy', 'smoke_alchemist', 'frost_witch'].includes(id))]);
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
  expect(errors).toEqual([]);
});

test('省電力でホーム待機を軽くし、操作でホームの描画を戻す', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ powerSave: true, bgm: false, sfx: false }));
  });
  await page.goto('/?auto=1');
  await page.waitForFunction(() => (window as unknown as { __game?: Phaser.Game }).__game?.scene.isActive('Title'));
  const cap = () => page.evaluate(() => (window as unknown as { __game: Phaser.Game }).__game.loop.fpsLimit);
  await expect.poll(cap).toBe(20);
  await page.mouse.click(10, 10);
  await expect.poll(cap).toBe(30);
});

test('編成：入手済みの職業と装備を選ぶと編成に残る', async ({ page }) => {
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
});

test('イベント：タイトルから開き、初級へ出陣できる', async ({ page }) => {
  await lowQuality(page);
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(400);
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
  await tapNamedIn(page, 'Select', 'sortie');
  // 見下ろし戦闘が開き、出撃を待つ
  await expect(page.locator('#go')).toBeVisible({ timeout: 40_000 });
});

test('日替わりの収集イベント：タイトルのポスターから入り、出陣すると回数を1つ使う（DECISIONS 470）', async ({ page }) => {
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
  await tapNamedIn(page, 'Select', 'sortie');
  // 見下ろし戦闘が開き、出撃を待つ
  await expect(page.locator('#go')).toBeVisible({ timeout: 40_000 });
  expect((await saveData(page)).dailyEvent.used).toBe(1);
});
