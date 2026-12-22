const { chromium, devices } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  try {
    const a = await browser.newPage({ viewport: { width: 390, height: 844 } });
    a.on('pageerror', (e) => console.log(e.message));
    a.setDefaultTimeout(20000);
    await a.goto('http://127.0.0.1:6317/');
    await a.waitForFunction(() => document.querySelector('header').textContent.includes('ローカル検証'));
    const open = a.waitForEvent('popup');
    assert.match(await a.textContent('header'), /ローカル検証/);
    await a.click('#login');
    const pop = await open;
    await pop.waitForLoadState();
    await pop.waitForTimeout(800);

    assert.equal(new URL(pop.url()).hostname, '127.0.0.1');
    await pop.getByText('Add new account').click();
    await pop.getByText('Auto-generate user information').click();
    await pop.getByText('Sign in with Google.com', { exact: true }).click();
    await a.waitForFunction(() => document.querySelector('#status').textContent.includes('UID'));
    const uid = (await a.textContent('#status')).split('　').at(-1);
    const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
    const env = await initializeTestEnvironment({
      projectId: 'demo-arch',
      firestore: { host: '127.0.0.1', port: 8197 },
    });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc('opsPrivate/schedule').delete();
      await ctx
        .firestore()
        .doc('opsAdmins/' + uid)
        .set({ role: 'admin' });
    });
    await env.cleanup();
    await a.reload();
    await a.locator('#app').waitFor();
    console.log('operator OK');

    const p = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      userAgent: devices['iPhone 13'].userAgent,
      hasTouch: true,
    });
    const googleRequests = [];
    p.on('request', (req) => {
      const u = new URL(req.url());
      if (u.hostname === 'apis.google.com' || u.pathname.endsWith('/auth/iframe')) googleRequests.push(u.pathname);
    });
    p.setDefaultTimeout(22000);
    p.on('pageerror', (e) => console.log('game', e.message));
    await p.goto('http://127.0.0.1:6318/');
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(1500);
    const tap = async (sn, n) => {
      const handle = await p.waitForFunction(
        ([sn, n]) => {
          const sc = window.__game.scene.getScene(sn);
          if (!sc?.sys.isActive()) return;
          const find = (list) => {
            for (const o of list) {
              if (o.name === n) return o;
              if (o.list) {
                const r = find(o.list);
                if (r) return r;
              }
            }
          };
          const m = find(sc.children.list)?.getWorldTransformMatrix();
          if (m) return [m.tx, m.ty];
        },
        [sn, n],
      );
      await p.waitForTimeout(280);
      await p.touchscreen.tap(...(await handle.jsonValue()));
      await p.waitForTimeout(440);
    };
    const waitMail = (s) =>
      p.waitForFunction(
        (s) =>
          window.__game.scene.getScene('Mail')?.children.list.some((o) => o.text?.includes(s) || o.label?.text === s),
        s,
      );
    const clickInbox = async () => {
      await p.mouse.click(154, 35);
      await p.getByText('メール', { exact: true }).click();
    };
    await p.touchscreen.tap(940, 168);
    await tap('Story', 'stage-1-1');
    await tap('Story', 'story-go');
    await tap('Story', 'dialogue-skip');
    await p.waitForFunction(() => window.__game.scene.isActive('Select'));
    await p.waitForTimeout(600);
    await p.touchscreen.tap(1130, 676);
    await p.waitForFunction(() => window.__game.scene.getScene('Hud')?.coachStep >= 0);
    const envMail = await initializeTestEnvironment({
      projectId: 'demo-arch',
      firestore: { host: '127.0.0.1', port: 8197 },
    });
    let pid;
    await envMail.withSecurityRulesDisabled(async (ctx) => {
      for (let i = 0; i < 25; i++) {
        const rows = await ctx.firestore().collection('opsRecipients').get();
        pid = rows.docs.find((d) => d.id.length >= 20)?.id;
        if (pid) break;
        await p.waitForTimeout(400);
      }
    });
    await envMail.cleanup();
    assert(pid && pid.length >= 20);
    assert.deepEqual(googleRequests, []);
    console.log('tutorial registration OK');
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await tap('Title', 'dock-mail');
    await waitMail('更新');
    await a.click('#mail');
    await a.selectOption('#target', 'one');
    await a.fill('#uid', pid);
    await a.check('#now');
    await a.fill('#title', '確認テスト');
    await a.fill('#body', 'テストの贈り物');
    await a.fill('#gems', '321');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({ timeout: 6000 });
    await a.locator('#review #check').check();
    await a.click('#publish');
    await a.waitForTimeout(1000);
    console.log(await a.textContent('#status'));
    const getGems = () => p.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1')).gems);
    const g = await getGems();
    const clock = '**/documents:batchGet';
    let stalled;
    await p.route(clock, (route) => {
      stalled = route;
    });
    await tap('Mail', 'mail-refresh');
    await waitMail('再読み込み');
    await stalled.abort();
    await p.unroute(clock);
    await tap('Mail', 'mail-refresh');
    await waitMail('確認テスト');
    await waitMail('冒険の支度金');
    console.log('combined inbox and retry OK');
    if (process.env.MAIL_PREVIEW) await p.screenshot({ path: process.env.MAIL_PREVIEW + '-mail.jpg' });
    await tap('Mail', 'mail-claim');
    await waitMail('受け取り済み');
    assert.equal(await getGems(), g + 321);
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(1300);
    await clickInbox();
    await waitMail('受け取り済み');
    assert.equal(await getGems(), g + 321);
    console.log('receipt OK');
    await a.click('#mail');
    await a.check('#now');
    await a.fill('#title', '全員向け');
    await a.fill('#body', '全体メール');
    await a.fill('#gems', '123');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({ timeout: 6000 });
    await a.locator('#review #check').check();
    await a.click('#publish');
    await a.locator('#history article').first().waitFor();
    await tap('Mail', 'mail-refresh');
    await waitMail('全員向け');
    await waitMail('全体メール');
    if (process.env.MAIL_PREVIEW) await p.screenshot({ path: process.env.MAIL_PREVIEW + '-note.jpg' });
    await tap('Mail', 'mail-claim');
    await waitMail('受け取り済み');
    assert.equal(await getGems(), g + 321 + 123);
    console.log('broadcast OK');

    await p.reload();
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await tap('Title', 'dock-settings');
    await tap('Settings', 'settings-reset');
    if (process.env.MAIL_PREVIEW) await p.screenshot({ path: process.env.MAIL_PREVIEW + '-reset.jpg' });
    await tap('Settings', 'reset-next');
    await tap('Settings', 'reset-final-ok');
    await p.waitForFunction(() => window.__game.scene.isActive('Title'));
    await p.waitForFunction(() => !JSON.parse(localStorage.getItem('fortress-rogue.save.v1')).mailResetPending);
    const fresh = await p.evaluate(async () => (await import('/src/net/mail.ts')).identity());
    assert(fresh && fresh !== pid);
    const beforeGift = await getGems();
    await tap('Title', 'dock-mail');
    await waitMail('全員向け');
    assert.equal(await p.evaluate(() => window.__game.scene.getScene('Mail').children.list.some(o => o.text?.includes('確認テスト'))), false);
    await tap('Mail', 'mail-claim');
    await waitMail('受け取り済み');
    assert.equal(await getGems(), beforeGift + 123);
    console.log('new ID, no old private letters, repeat broadcast OK');

    await a.click('#campaign');
    await a.click('#weekend');
    await a.fill('#title', '限定祭');
    await a.selectOption('#event', 'dragon_lair');
    await a.fill('#xp', '2');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({ timeout: 6000 });
    await a.locator('#review #check').check();
    await a.click('#publish');
    await a.waitForTimeout(1100);
    assert.match(await a.textContent('#history'), /限定祭/);
    console.log('schedule ok');
    const env2 = await initializeTestEnvironment({
      projectId: 'demo-arch',
      firestore: { host: '127.0.0.1', port: 8197 },
    });
    await env2.withSecurityRulesDisabled(async (ctx) => {
      const ref = ctx.firestore().doc('opsPublic/live');
      const items = JSON.parse((await ref.get()).get('payload'));
      const current = items.find((c) => c.title === '限定祭');
      assert(current);
      current.start = Date.now() - 60000;
      await ref.set({ payload: JSON.stringify([current]) });
    });
    await env2.cleanup();
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(1200);
    assert.equal(await p.evaluate(async () => (await import('/src/net/ops.ts')).liveOps().xp), 2);
    await p.mouse.click(154, 35);
    await p.getByText('限定祭', { exact: true }).waitFor();
    console.log('campaign OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
