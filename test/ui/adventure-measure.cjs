// WebGL2 smoke test & fixed-path timings. Force a GPU fence via one pixel per frame.
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const base = new URL('static/js/adventure/', process.env.CHAPTER_URL || 'http://127.0.0.1:8093/').href;
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.TEMPORAL_CHROMIUM,
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    fs.mkdirSync('_shots_chapter', { recursive: true });
    for (const [q, width, height] of [
      [0, 390, 844],
      [1, 1280, 720],
      [2, 1280, 720],
    ]) {
      const p = await b.newPage({ viewport: { width, height } });
      p.on('pageerror', (e) => console.error(e));
      p.on('console', (m) => {
        if (m.type() === 'error') console.error(m.text().slice(0, 300));
      });
      await p.goto(base + 'laclong.json');
      const results = await p.evaluate(
        async ({ base, q }) => {
          const { world } = await import(base + 'world.js'),
            {loadTraveler} = await import(base + 'travelers.js'),
            { findTrail } = await import(base + 'controls.js');
          const config = await (await fetch(base + 'laclong.json')).json(),
            bytes = await (await fetch(base + 'sanctuary.glb')).arrayBuffer();
          document.body.innerHTML =
            '<canvas style="width:100vw;height:100vh;position:fixed;inset:0"></canvas>';
          const canvas = document.querySelector('canvas'),
            s = performance.now(),
            w = world(canvas, config, q, bytes, {male:await loadTraveler('male'),female:await loadTraveler('female')});
          window.w = w;
          const built = performance.now() - s,
            gl = canvas.getContext('webgl2'),
            times = [];
          let a = { x: 0, z: 14 };
          const paths = [];
          for (const o of [
            config.npc,
            config.places.archive,
            ...config.items,
            config.places.archive,
            config.places.temple,
          ]) {
            const path = findTrail(w, a, o.at);
            paths.push(path.length);
            a = path.at(-1) || a;
          }
          window.draw = (
            x,
            z,
            yaw,
            pitch,
            hour,
            angle = yaw + 3.14,
            hero = 'female',
            distance = 5.3,
          ) => {
            w.setLight(hour);
            w.draw(
              5.5,
              0.016,
              { avatar: hero, found: ['eggs', 'forest', 'sea'], viewed: true },
              { x, z, yaw, pitch, distance, angle, speed: 0 },
              null,
              false,
            );
          };
          for (let i = 0; i < 12; i++) {
            await new Promise(requestAnimationFrame);
            w.draw(
              i / 60,
              0.016,
              { avatar: 'female', found: [] },
              { x: 0, z: 13 - i * 0.5, yaw: 0, pitch: 0.31, distance: 5.65, angle: 3.14, speed: 3 },
              null,
              false,
            );
            gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
            times.push(performance.now());
          }
          return {
            q,
            built,
            paths,
            frames: 10,
            fps: 10000 / (times[11] - times[1]),
            first: times[0] - s,
            width: canvas.width,
            height: canvas.height,
            ...w.info.render,
            ...w.info.memory,
          };
        },
        { base, q },
      );
      console.log(JSON.stringify(results));
      assert.ok(results.paths.every((n) => n > 0));
      if (q === 2) {
        for (const [id, ...args] of [
          ['temple', 2, -16, 0.46, 0.035, 1],
          ['archive', -1, -6.1, 1.45, 0.16, 0],
          ['waterfall', -13.5, -5, 1.35, 0.1, 0],
          ['sea', 20, 4, -1.32, 0.13, 1, 1.82, 'male', 5],
        ]) {
          await p.evaluate((args) => window.draw(...args), args);
          await p.screenshot({ path: '_shots_chapter/' + id + '.jpg', quality: 85 });
        }
      }
      const after = await p.evaluate(() => {
        window.w.dispose();
        return window.w.info.memory;
      });
      console.log('disposed', after);
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
