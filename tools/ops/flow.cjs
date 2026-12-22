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

    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, userAgent: devices['iPhone 13'].userAgent, hasTouch: true });
    const googleRequests = [];
    p.on('request', req => {
      const u = new URL(req.url());
      if (u.hostname === 'apis.google.com' || u.pathname.endsWith('/auth/iframe')) googleRequests.push(u.pathname);
    });
    p.setDefaultTimeout(22000);
    p.on('pageerror', (e) => console.log('game', e.message));
    await p.goto('http://127.0.0.1:6318/');
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(1500);
    const clickInbox = async () => {
      await p.mouse.click(154, 35);
      await p.getByText('運営メール', { exact: true }).click();
    };
    await p.mouse.click(908, 25);
    await p.waitForFunction(() => window.__game?.scene.isActive('Mail'));
    await p.waitForTimeout(500);
    await p.mouse.click(371, 676);
    await p.getByText('受信箱を作る').tap();
    assert.deepEqual(googleRequests, []);
    await p.getByText(/届いているメールはありません/).waitFor();
    await p.getByText('IDをコピー').waitFor();
    const pid = await p.locator('#arch-inbox article p').first().innerText();
    assert(pid.length >= 20);
    console.log('registered');
    await a.click('#mail');
    await a.selectOption('#target', 'one');
    await a.fill('#uid', pid);
    await a.check('#now');
    await a.fill('#title', '確認テスト');
    await a.fill('#body', 'テストの贈り物');
    await a.fill('#gems', '321');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({timeout:6000});
    await a.locator('#review #check').check();
    await a.click('#publish');
    await a.waitForTimeout(1000);
    console.log(await a.textContent('#status'));
    const getGems = () => p.evaluate(() => JSON.parse(localStorage.getItem('fortress-rogue.save.v1')).gems);
    const g = await getGems();
    const clock = '**/documents:batchGet';
    let stalled;
    await p.route(clock, route => { stalled = route; });
    await p.getByText('運営メール', { exact: true }).click();
    await p.getByText('再読み込み').waitFor();
    await p.getByText(/メールの読み込みに時間がかかっています/).waitFor();
    await stalled.abort();
    await p.unroute(clock);
    await p.getByText('再読み込み').click();
    await p.getByText('確認テスト',{exact:true}).waitFor();
    console.log('dock to inbox and retry OK');
    await p.getByText('受け取る', { exact: true }).click({ timeout: 3000 });
    await p.getByText('受取済み').waitFor({ timeout: 3500 });
    assert.equal(await getGems(), g + 321);
    await p.reload();
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(1300);
    await clickInbox();
    await p.getByText('受取済み').waitFor({ timeout: 3500 });
    assert.equal(await getGems(), g + 321);
    console.log('receipt OK');
    await a.click('#mail');
    await a.check('#now');
    await a.fill('#title', '全員向け');
    await a.fill('#body', '全体メール');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({timeout:6000});
    await a.locator('#review #check').check();
    await a.click('#publish');
    await a.locator('#history article').first().waitFor();
    await p.getByText('運営メール', { exact: true }).click();
    await p.getByText('全員向け', { exact: true }).waitFor({ timeout: 5000 });
    console.log('broadcast OK');

    await a.click('#campaign');
    await a.click('#weekend');
    await a.fill('#title', '限定祭');
    await a.selectOption('#event', 'dragon_lair');
    await a.fill('#xp', '2');
    await a.click('#form button.primary');
    await a.locator('#review[open]').waitFor({timeout:6000});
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
