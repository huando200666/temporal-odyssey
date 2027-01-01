/* Requires a running local preview and Playwright Chromium with H.264 and WebGL2.
   Real time, no preseeded rewards, video substitution or synthetic end events. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.TEMPORAL_CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({
    viewport: { width: 900, height: 520 },
    reducedMotion: 'reduce',
  });
  const p = await context.newPage();
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    localStorage.setItem('temporal.graphics', '0');
    localStorage.setItem('temporal_background_music', 'off');
  });
  const pick = async (k) =>
    p
      .locator('[data-cmd="' + k + '"]')
      .first()
      .click();
  const mode = (k) => p.locator('.panel[data-mode="' + k + '"]').waitFor({ state: 'attached' });
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('temporal.adv.laclong')));
  const shot = async (name) => {
    await p.waitForTimeout(600);
    await p.screenshot({ path: '_shots_adventure/' + name + '.jpg', quality: 91 });
  };
  async function walk(label) {
    const button = p.locator('.action');
    if ((await button.textContent()) === 'Dẫn đường') await pick('interact');
    await p.locator('.action').filter({ hasText: label }).waitFor({ timeout: 140000 });
    await pick('interact');
  }
  try {
    fs.mkdirSync('_shots_adventure', { recursive: true });
    await p.route('https://**', (route) => route.abort());
    await p.goto('http://127.0.0.1:8093/#/adventure/laclong', { waitUntil: 'domcontentloaded' });
    await p.locator('#guest-play-btn').click();
    await mode('select');
    await pick('female');
    await pick('begin');
    await p.locator('.hud').waitFor();
    await p.keyboard.down('w');
    await p.waitForTimeout(1200);
    await p.keyboard.up('w');
    await pick('pause');
    await p.waitForTimeout(100);
    assert.ok((await saved()).pos[1] < 14);
    await pick('resume');
    await walk('Trò chuyện');
    await mode('talk');
    await pick('watch');
    await mode('video');
    const v = p.locator('.film video');
    await v.evaluate((v) => v.play());
    await p.waitForTimeout(3100);
    await v.evaluate((v) => (v.currentTime = v.duration - 0.2));
    await p.waitForTimeout(1200);
    assert.ok(await v.evaluate((v) => v.currentTime < 10));
    await p.locator('[data-back]').click();
    const old = await saved();
    assert.ok(old.watched > 1 && !old.viewed);
    console.log('Saved first view', old.watched);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await mode('select');
    await pick('begin');
    await walk('Trò chuyện');
    await pick('watch');
    await mode('video');
    await v.evaluate((v) => v.play());
    await p.waitForTimeout(1200);
    assert.ok((await v.evaluate((v) => v.currentTime)) > old.watched - 0.4);
    await v.evaluate((v) => {
      v.currentTime = 1;
    });
    console.log('Watching the source movie at normal speed');
    await p.locator('.panel[data-mode="info"]').waitFor({ timeout: 260000 });
    assert.ok((await saved()).viewed);
    await pick('resume');
    for (let i = 0; i < 3; i++) {
      await walk('Thu thập');
      await mode('item');
      const s = await saved();
      assert.equal(s.found.length, i + 1);
      console.log(s.found);
      await shot('memory-' + i);
      await pick('resume');
    }
    await walk('Trò chuyện');
    await mode('quiz');
    await shot('quiz');
    await pick('answer-1');
    await mode('retry');
    await pick('quiz');
    await pick('answer-0');
    await mode('result');
    await shot('result');
    assert.equal((await saved()).cards.length, 3);
    const stats = () => p.evaluate(() => [window.xp, window.freeLeft, window.getPlayedCount('myth')]);
    assert.deepEqual(await stats(), [145, 5, 1]);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await mode('select');
    await pick('begin');
    await mode('result');
    assert.deepEqual(await stats(), [145, 5, 1]);
    await pick('exit');
    await p.locator('#legend-laclong[data-state="done"]').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS end-to-end guest adventure, replay and journal');
  } catch (e) {
    console.error(e, errors);
    console.log(await saved());
    await shot('failure');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
