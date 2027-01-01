// Run beside the local preview started by scripts/preview-adventure.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.TEMPORAL_CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await context.newPage(),
    errors = [];
  p.setDefaultTimeout(120000);
  p.on('pageerror', (err) => errors.push(String(err)));
  p.on('console', (msg) => {
    if (/Shader Error|INVALID_(OPERATION|VALUE)|WebGL.*lost/i.test(msg.text())) errors.push(msg.text());
  });
  await p.route('https://**', (r) => r.abort());
  await p.addInitScript(() => {
    localStorage.setItem('temporal_guest_active', '1');
    localStorage.setItem('temporal_background_music', 'off');
  });
  const button = (cmd) => p.locator('[data-cmd="' + cmd + '"]').first();
  const setting = p.locator('.detail select');
  const light = async (i) => {
    const b = p.locator('[data-hour="' + i + '"]');
    await b.evaluate((el) => el.click());
    assert.equal(await b.getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('[data-hour][aria-pressed=true]').count(), 1);
  };
  const snapshot = async (name) => {
    await p.waitForTimeout(1000);
    await p.screenshot({ path: '_shots_adventure/' + name + '.jpg', quality: 92 });
    console.log('Rendered', name);
  };
  try {
    fs.mkdirSync('_shots_adventure', { recursive: true });
    await p.goto('http://127.0.0.1:8093/#/adventure/laclong', { waitUntil: 'domcontentloaded' });
    await button('begin').waitFor();
    assert.equal(await setting.inputValue(), '2');
    const logo = await p.locator('.seal').evaluate(async (img) => {
      await img.decode();
      return [new URL(img.src).pathname, img.naturalWidth, img.naturalHeight];
    });
    assert.deepEqual(logo, ['/static/assets/images/icons/icon-2.jpg', 1254, 1254]);
    await snapshot('Start');
    await button('female').evaluate((el) => el.click());
    await light(1);
    await snapshot('Dusk');
    await light(2);
    await snapshot('Moon');
    await light(0);
    await button('begin').evaluate((el) => el.click());
    await p.locator('.hud').waitFor();
    await snapshot('Play');
    await p.keyboard.press('Escape');
    await p.locator('[data-mode="pause"]').waitFor();
    await light(2);
    await setting.selectOption('1');
    await snapshot('Settings');
    await button('resume').evaluate((el) => el.click());
    await p.locator('.hud').waitFor();
    await snapshot('PlayNight');
    await p.reload({ waitUntil: 'domcontentloaded' });
    await button('begin').waitFor();
    assert.equal(await setting.inputValue(), '1');
    assert.equal(await p.locator('[data-hour="2"]').getAttribute('aria-pressed'), 'true');
    await setting.selectOption('0');
    await light(0);
    for (const [width, height] of [
      [844, 390],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      await snapshot('Layout-' + width);
      for (const selector of ['.seal', '.hours', '.detail', '.begin']) {
        const rect = await p.locator(selector).boundingBox();
        assert.ok(
          rect.x >= 0 &&
            rect.y >= 0 &&
            rect.x + rect.width <= width + 1 &&
            rect.y + rect.height <= height + 1,
          selector + ' outside viewport',
        );
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS original logo, lighting, quality, saved settings, portrait and landscape');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
