// Full playback with real controls. Start scripts/preview-adventure.cjs first.
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const c = require(process.cwd() + '/static/js/adventure/laclong.json');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.TEMPORAL_CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  const p = await browser.newPage({ viewport: { width: 1000, height: 620 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(65000);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('Browser error', e.message);
  });
  p.on('console', (e) => {
    if (e.type() === 'error' && /WebGL|Shader|undefined|Uncaught/i.test(e.text())) {
      console.log(e.text().slice(0, 230));
      errors.push(e.text().slice(0, 75));
    }
  });
  await p.route('https://**', (r) => r.abort());
  await p.addInitScript(() => {
    localStorage.setItem('temporal.graphics', '0');
    localStorage.setItem('temporal_background_music', 'off');
  });
  const url = process.env.CHAPTER_URL || 'http://127.0.0.1:8093/#/adventure/laclong';
  const loc = (sel) => p.locator(sel).first();
  const click = async (id) => {
    const b = loc('[data-cmd="' + id + '"]');
    await b.waitFor({ state: 'attached' });
    await b.evaluate((o) => o.click());
  };
  const mode = async () => loc('#adventure-root .panel').getAttribute('data-mode');
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('temporal.adv.laclong')));
  const shot = async (id) => {
    await p.waitForTimeout(980);
    await p.screenshot({ path: '_shots_adventure/' + id + '.jpg', quality: 88 });
  };
  const open = () => p.goto(url, { waitUntil: 'domcontentloaded' });
  let film = false,
    checked = false,
    wrong = new Set(['p0', 'f2', 'a3']);
  try {
    fs.mkdirSync('_shots_adventure', { recursive: true });
    await open();
    await clickGuest();
    async function clickGuest() {
      await loc('#guest-play-btn').click();
    }
    await click('female');
    await click('begin');
    await loc('.hud').waitFor();
    await click('journal');
    await shot('book');
    await click('page:4');
    await loc('.search input').fill('Nam Hải');
    assert.match(await loc('.hits').innerText(), /Miền Nam/);
    await loc('.search input').fill('lập trình javascript');
    assert.match(await loc('.hits').innerText(), /chưa có đủ/);
    await click('resume');
    for (let i = 0; i < 192; i++) {
      await p.waitForTimeout(110);
      const m = await mode();
      if (m === 'result') break;
      if (!m) {
        const label = await loc('.action').innerText();
        if (label === 'Dẫn đường') await click('interact');
        await p
          .locator('.action')
          .filter({ hasText: /Tương tác|Trò chuyện|Xem phim|Kết quả/ })
          .waitFor({ timeout: 130000 });
        await click('interact');
        continue;
      }
      if (m === 'talk') {
        await click('beginStudy');
        continue;
      }
      if (m === 'lesson') {
        await click('practice');
        continue;
      }
      if (m === 'practice') {
        const key = (await loc('[data-cmd^="pick:"]').getAttribute('data-cmd')).split(':')[1],
          q = c.questions[key];
        if (['f2', 'e1', 's1', 'h1', 't2', 'v5', 'b1'].includes(key)) await shot('task-' + key);
        const err = wrong.delete(key);
        console.log('Question', key, err ? 'retry case' : '');
        await click('pick:' + key + ':' + (err ? (q.correct + 1) % q.choices.length : q.correct));
        continue;
      }
      if (m === 'feedback') {
        await loc('.panel .buttons button.primary').evaluate((el) => el.click());
        continue;
      }
      if (m === 'brief') {
        await click('watch');
        continue;
      }
      if (m === 'video') {
        const v = loc('.film video');
        await v.evaluate((v) => v.play());
        if (!checked) {
          await p.waitForTimeout(3900);
          await v.evaluate((v) => (v.currentTime = 184));
          await p.waitForTimeout(1100);
          assert.ok(await v.evaluate((v) => v.currentTime < 12));
          await loc('[data-back]').evaluate((b) => b.click());
          await p.waitForTimeout(400);
          const s = await state();
          assert.ok(!s.viewed && s.watched > 1);
          await p.reload({ waitUntil: 'domcontentloaded' });
          await click('begin');
          await loc('.hud').waitFor();
          checked = true;
          continue;
        }
        console.log('Playing original film');
        await p.locator('[data-mode="info"]').waitFor({ timeout: 265000 });
        film = true;
        await shot('compare');
        continue;
      }
      if (m === 'info') {
        await click('resume');
        continue;
      }
      if (m === 'quiz') {
        await click('answer-' + ((await state()).attempts ? 0 : 1));
        continue;
      }
      if (m === 'retry') {
        await click('quiz');
        continue;
      }
      throw Error('Unrecognized mode ' + m);
    }
    assert.equal(await mode(), 'result');
    assert.ok(film);
    await shot('report');
    const s = await state();
    assert.deepEqual(s.found, ['eggs', 'forest', 'sea']);
    assert.ok(s.completed && s.study.answers.a3.count === 2 && s.cards.length === 4);
    const stats = () => p.evaluate(() => [window.xp, window.freeLeft, window.getPlayedCount('myth')]);
    assert.deepEqual(await stats(), [145, 5, 1]);
    await click('bag');
    await shot('bag');
    await p.reload({ waitUntil: 'domcontentloaded' });
    await click('begin');
    await loc('[data-mode="result"]').waitFor();
    assert.deepEqual(await stats(), [145, 5, 1]);
    await click('exit');
    await loc('#s-chapter.active .history-event[data-id="laclong"] .event-state.done').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS guest, 38 tasks, replay, source search, original movie and single reward');
  } catch (e) {
    console.log(
      e,
      await mode().catch(() => ''),
      await loc('.notice')
        .textContent()
        .catch(() => ''),
    );
    await shot('failure');
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
