// Run against scripts/preview-adventure.cjs. Uses only an isolated guest browser.
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const base = process.env.TIMELINE_URL || 'http://127.0.0.1:8093/';
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.TEMPORAL_CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 1366, height: 768 },
      reducedMotion: 'no-preference',
      hasTouch: true,
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript(() => {
      localStorage.setItem('temporal.graphics', '0');
      localStorage.setItem('temporal_background_music', 'off');
    });
    await p.goto(base + '#/timeline', { waitUntil: 'domcontentloaded' });
    await p.locator('#guest-play-btn').click();
    await p.locator('[data-action=period][data-id=founding]').click();
    await p.locator('.lm-actor.ready canvas').waitFor();
    const node = (id) => p.locator('.history-event[data-id="' + id + '"]');
    const start = p.locator('#s-chapter [data-action=start]');
    const snapshot = () =>
      p.evaluate(() =>
        JSON.stringify([xp, freeLeft, getUserProfile(getCurrentUsername()).event_progress]),
      );
    const before = await snapshot();
    assert.match(await p.locator('.lm-legend').innerText(), /không xác định niên đại/);
    assert.match(await p.locator('#s-chapter .history-brand img').getAttribute('src'), /icon-2\.jpg/);
    const x = () => p.locator('.lm-actor').evaluate((n) => n.getBoundingClientRect().left);
    const initial = await x();
    await node('laclong').focus();
    await p.keyboard.press('ArrowLeft');
    assert.equal(await node('kinh-duong-vuong').getAttribute('aria-pressed'), 'true');
    assert.ok(await start.isDisabled());
    await p.waitForFunction(
      (initial) => document.querySelector('.lm-actor').getBoundingClientRect().left < initial - 50,
      initial,
    );
    assert.ok((await x()) < initial);
    await p.locator('[data-map=next]').click();
    await start.click();
    await p.locator('.lm-enter .lm-gate').waitFor();
    await p.keyboard.press('Escape');
    await p.waitForTimeout(1650);
    assert.equal(await p.locator('#adventure-root').count(), 0);
    assert.equal(await snapshot(), before);
    const settings = p.locator('[data-map=settings]');
    await settings.click();
    await p.locator('.lm-settings input[name=lite]').check();
    assert.equal(await p.locator('.lm-actor canvas').count(), 0);
    await p.locator('.lm-actor img').evaluate((img) => img.decode());
    await p.locator('.lm-settings input[name=still]').check();
    await settings.click();
    await p.setViewportSize({ width: 390, height: 844 });
    await node('laclong').tap();
    assert.ok(await start.isVisible());
    await p.locator('.lm-x').tap();
    assert.ok(await p.locator('.lm-mini').isVisible());
    await p.evaluate(() => HistoryTimeline.period('culture'));
    const count = await p.locator('.history-event').count();
    assert.equal(
      count,
      await p.evaluate(
        () => HistoryTimeline.data.events.filter((e) => e.periodId === 'culture').length,
      ),
    );
    await p.locator('.lm-scroll').focus();
    await p.keyboard.press('End');
    assert.ok(await p.locator('.lm-scroll').evaluate((n) => n.scrollTop > n.clientHeight));
    assert.equal(await p.locator('.history-event').last().getAttribute('aria-pressed'), 'true');
    await p.keyboard.press('Escape');
    await p.evaluate(() => HistoryTimeline.period('founding'));
    await p.setViewportSize({ width: 1280, height: 800 });
    await settings.click();
    await p.locator('.lm-settings input[name=still]').uncheck();
    await settings.click();
    await node('laclong').click();
    assert.equal(await snapshot(), before);
    await p.evaluate(() => {
      const entry = AdventureEntry.enter;
      window.portalCheck = { start: performance.now(), calls: 0 };
      AdventureEntry.enter = (...args) => {
        portalCheck.elapsed = performance.now() - portalCheck.start;
        portalCheck.calls++;
        return entry(...args);
      };
      const button = document.querySelector('#s-chapter [data-action=start]');
      button.click();
      button.click();
    });
    await p.locator('#adventure-root .pick').waitFor({ timeout: 60000 });
    const check = await p.evaluate(() => window.portalCheck);
    assert.equal(check.calls, 1);
    assert.ok(check.elapsed >= 1000 && check.elapsed < 2300, 'portal ' + check.elapsed + ' ms');
    await p.locator('#s-chapter.lm-paused').waitFor({ state: 'attached' });
    assert.equal(await p.locator('.lm-actor canvas').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS map, movement, escape, guest progress, light mode, mobile sheet, ' +
        count +
        ' culture stops, single WebGL2 entry after ' +
        Math.round(check.elapsed) +
        'ms',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
