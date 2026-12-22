const { chromium, devices } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
  try {
    const p = await b.newPage({ ...devices['iPhone 13'] });
    p.setDefaultTimeout(7000);
    const site = 'https://arch-chronicle-ops.web.app/',
      canonical = 'https://arch-chronicle.firebaseapp.com/ops/';
    p.on('pageerror', (e) => console.log(e.message));
    await p.route('**/*', (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === '/__/auth/handler') return r.fulfill({ contentType: 'text/html', body: '<p>Google</p>' });
      if (u.hostname === 'identitytoolkit.googleapis.com')
        return r.fulfill({
          json: { authorizedDomains: ['arch-chronicle.firebaseapp.com', 'arch-chronicle-ops.web.app'] },
        });
      if ([new URL(site).origin, new URL(canonical).origin].includes(u.origin)) {
        const path = u.pathname.replace(/^\/ops\//, '/');
        const file = '.ops-build' + (path === '/' ? '/index.html' : path);
        if (fs.existsSync(file)) return r.fulfill({ path: file });
      }
      return r.abort();
    });
    await p.goto(site);
    await p.waitForURL(canonical);
    await p.waitForSelector('#login:enabled');
    console.log('phone link OK');
    await p.click('#login');
    await p.waitForURL(/\/__\/auth\/handler/);
    const u = new URL(p.url());
    assert.equal(u.origin, new URL(canonical).origin);
    assert.equal(u.searchParams.get('redirectUrl'), canonical);
    assert.equal(p.context().pages().length, 1);
    console.log('same tab, same origin OK');
    const blocked = await b.newPage({ ...devices['iPhone 13'] });
    await blocked.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });
    await blocked.route('**/*', (r) => {
      const path = new URL(r.request().url()).pathname.replace(/^\/ops\//, '/');
      const file = '.ops-build' + (path === '/' ? '/index.html' : path);
      return fs.existsSync(file) ? r.fulfill({ path: file }) : r.abort();
    });
    blocked.setDefaultTimeout(5000);
    await blocked.goto(canonical);
    await blocked.waitForSelector('#loginHelp:visible');
    console.log('storage guidance OK');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
