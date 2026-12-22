// demo-arch 専用。Apple のネイティブ応答だけを擬似化し、認証と保存はローカルのエミュレーターへ。
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  const sub = crypto.randomUUID();
  const play = async () => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    p.setDefaultTimeout(16000);
    p.on('pageerror', (e) => console.log('game', e.message));
    p.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 120));
    });
    await p.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    await p.addInitScript((sub) => {
      performance.setResourceTimingBufferSize(5000);
      window.testModule = (name) => {
        const path = '/src/' + name + '.ts';
        const url = performance.getEntriesByType('resource').find((r) => new URL(r.name).pathname === path)?.name;
        if (!url) throw Error(path + ' not loaded');
        return import(url);
      };
      window.Capacitor = {
        PluginHeaders: [{ name: 'AppleAccount', methods: [{ name: 'authorize', rtype: 'promise' }] }],
        nativePromise: async () => ({
          idToken: JSON.stringify({ sub, iss: 'https://appleid.apple.com', aud: 'jp.motsu.archchronicle' }),
          rawNonce: 'demo',
          code: 'demo',
        }),
      };
    }, sub);
    await p.goto('http://127.0.0.1:6318/');
    await p.waitForFunction(() => window.__game?.scene.isActive('Title'));
    await p.waitForTimeout(900);
    if (process.env.CLOUD_PREVIEW) await p.screenshot({ path: process.env.CLOUD_PREVIEW + '-home.jpg' });
    await p.mouse.click(380, 35);
    await p.getByRole('button', { name: /Appleでサインイン/ }).waitFor();
    if (process.env.CLOUD_PREVIEW) await p.screenshot({ path: process.env.CLOUD_PREVIEW + '-login.jpg' });
    await p.getByRole('button', { name: /Appleでサインイン/ }).click();
    await p.waitForFunction(() => document.querySelector('#cloud-save header span')?.textContent === '');
    const text = await p.locator('#cloud-save section').innerText();
    console.log(text.slice(-165));
    assert(!text.includes('失敗'));
    if (process.env.CLOUD_PREVIEW) await p.screenshot({ path: process.env.CLOUD_PREVIEW + '-compare.jpg' });
    return p;
  };
  const update = (p, value) =>
    p.evaluate(async (v) => {
      const m = await window.testModule('meta/store');
      m.save.gems = v;
      m.persist();
    }, value);
  const gems = (p) => p.evaluate(async () => (await window.testModule('meta/store')).save.gems);
  try {
    const a = await play();
    await update(a, 4321);
    await a.getByText('この進行を保存', { exact: true }).click();
    await a.getByText('今すぐ保存', { exact: true }).waitFor();
    await update(a, 4567);
    await a.getByText('今すぐ保存', { exact: true }).click();
    await a.getByText(/新端末で同じ/).waitFor();
    const b = await play();
    assert.notEqual(await gems(b), 4567);
    await b.getByText('このiPhoneに引き継ぐ', { exact: true }).click();
    await b.getByText('やめる', { exact: true }).click();
    assert.notEqual(await gems(b), 4567);
    await b.getByText('このiPhoneに引き継ぐ', { exact: true }).click();
    await Promise.all([b.waitForEvent('load'), b.getByText('置き換えて再起動', { exact: true }).click()]);
    await b.waitForFunction(() => window.__game?.scene.isActive('Title'));
    assert.equal(await gems(b), 4567);
    await update(a, 1234);
    await a.getByText('今すぐ保存', { exact: true }).click();
    await a.getByText(/別の端末で保存が更新/).waitFor();
    await update(b, 6789);
    await b.waitForFunction(
      async () => (await (await window.testModule('net/cloud')).inspect()).data.gems === 6789,
      null,
      { polling: 1500, timeout: 25000 },
    );
    await b.mouse.click(380, 35);
    await b.getByText('サインアウト', { exact: true }).click();
    await b.getByText('サインアウト', { exact: true }).click();
    await b.getByRole('button', { name: /Appleでサインイン/ }).waitFor();
    assert.equal(await gems(b), 6789);
    assert.equal(await b.evaluate(async () => !!(await window.testModule('meta/store')).cloudLink), false);
    console.log('two devices, cancel, restore, stale save rejection, autosave and logout OK');
    await b.getByRole('button', { name: /Appleでサインイン/ }).click();
    await b.getByText('アカウント削除', { exact: true }).click();
    await b.getByText('再認証して削除', { exact: true }).click();
    await b.getByText(/クラウドと連携用IDを削除しました/).waitFor();
    assert.equal(await gems(b), 6789);
    await b.getByRole('button', { name: /Appleでサインイン/ }).click();
    await b.getByText('クラウドに保存はありません', { exact: true }).waitFor();
    console.log('delete and new registration OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
