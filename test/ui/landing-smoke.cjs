// Isolated landing layout regression: no production accounts or services.
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, '_shots_landing');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify(pathname === '/api/profile' ? { username: 'layout-test', xp: 120, free_left: 5, played: {}, journal: [] } : {}));
  }
  const file = path.resolve(root, pathname === '/' || pathname === '/landing' ? 'static/index.html' : '.' + pathname);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, ...(process.env.TEMPORAL_CHROMIUM ? { executablePath: process.env.TEMPORAL_CHROMIUM } : {}) });
  fs.mkdirSync(output, { recursive: true });
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const context = await browser.newContext({ reducedMotion });
      await context.route('https://**', route => route.abort());
      await context.addInitScript(() => {
        localStorage.setItem('token', 'isolated-layout-fixture');
        localStorage.setItem('temporal_currentUser', 'layout-test');
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const [width, height] of [[1920, 900], [1440, 900], [1366, 768], [1024, 600], [820, 1180], [390, 844], [320, 568], [844, 390]]) {
        const label = `${width}x${height}-${reducedMotion}`;
        await page.setViewportSize({ width, height });
        await page.goto(`http://127.0.0.1:${server.address().port}/landing`);
        await page.waitForSelector('#s-landing.active');
        await page.waitForTimeout(1300);
        const layout = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
          return { nav: rect('#s-landing .topnav'), hero: rect('#s-landing .hero'), lockup: rect('.landing-lockup'), button: rect('.btn-start-journey'), intro: rect('.intro-trigger'), portalPosition: getComputedStyle(document.querySelector('.time-portal')).position };
        });
        assert.equal(layout.portalPosition, 'absolute', label + ': decoration stays outside flex flow');
        for (const key of ['lockup', 'button', 'intro']) {
          const rect = layout[key];
          assert.ok(rect.left >= -1 && rect.right <= width + 1 && rect.top >= layout.nav.bottom - 1 && rect.bottom <= height + 1, label + ': ' + key + ' fits viewport: ' + JSON.stringify(rect));
        }
        assert.ok(Math.abs(layout.lockup.left + layout.lockup.width / 2 - width / 2) < 2, label + ': centered content');
        if (reducedMotion === 'no-preference') await page.screenshot({ path: path.join(output, label + '.png') });
        await page.locator('.btn-start-journey').click();
        await page.waitForSelector('#s-catselect.active');
        console.log('PASS ' + label);
      }
      // At high zoom / very short viewport, controls remain reachable by scrolling.
      await page.setViewportSize({ width: 568, height: 250 });
      await page.goto(`http://127.0.0.1:${server.address().port}/landing`);
      await page.waitForTimeout(1300);
      await page.locator('.btn-start-journey').click();
      await page.waitForSelector('#s-catselect.active');
      assert.deepEqual(errors, []);
      await context.close();
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
