// Guest and account flows against isolated fixtures only.
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, '_shots_guest');
const account = { username:'account-test', xp:888, free_left:3, is_admin:false, played:{myth:2}, journal:[], event_progress:{} };
const calls = [];
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json'};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (pathname.startsWith('/api/')) {
    calls.push({path:pathname, method:req.method});
    res.setHeader('Content-Type','application/json');
    if (pathname === '/api/config') return res.end('{}');
    if (pathname === '/api/profile') return res.end(JSON.stringify(account));
    if (pathname === '/api/login' || pathname === '/api/register') return res.end(JSON.stringify({...account,access_token:'isolated-account-token'}));
    return res.end('[]');
  }
  let file = path.resolve(root, '.' + pathname);
  if (pathname === '/fixture-adapter.js' && process.env.TEMPORAL_PAGES_ADAPTER) file = path.resolve(process.env.TEMPORAL_PAGES_ADAPTER);
  else if (!path.extname(pathname)) {
    res.setHeader('Content-Type', mime['.html']);
    let html = fs.readFileSync(path.join(root, 'static/index.html'), 'utf8');
    if (pathname === '/gas') html = html.replace('<script defer src="/static/js/app.js', '<script defer src="/fixture-adapter.js"></script>\n<script defer src="/static/js/app.js');
    return res.end(html);
  }
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({headless:true,...(process.env.TEMPORAL_CHROMIUM ? {executablePath:process.env.TEMPORAL_CHROMIUM} : {})});
  fs.mkdirSync(output,{recursive:true});
  try {
    for (const mode of process.env.TEMPORAL_PAGES_ADAPTER ? ['api','gas'] : ['api']) {
      if (process.env.TEMPORAL_GUEST_TEST_MODE && mode !== process.env.TEMPORAL_GUEST_TEST_MODE) continue;
      const context = await browser.newContext({viewport:{width:1440,height:900}, reducedMotion:'reduce'});
      const gasCalls = [];
      // Stub the transport before the adapter captures fetch; never contact GAS.
      if (mode === 'gas') await context.addInitScript(profile => {
        const nativeFetch = window.fetch.bind(window);
        window.__gasFixtureActions = [];
        window.fetch = function(input, options) {
          if (String(input).startsWith('https://script.google.com/')) {
            const body = JSON.parse(options.body);
            window.__gasFixtureActions.push(body.action);
            return Promise.resolve(new Response(JSON.stringify({ok:true,data:['login','register'].includes(body.action) ? {...profile,access_token:'isolated-gas-token'} : profile}),{headers:{'Content-Type':'application/json'}}));
          }
          return nativeFetch(input, options);
        };
      }, account);
      await context.route('https://**', route => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const url = `http://127.0.0.1:${server.address().port}/${mode === 'gas' ? 'gas' : 'landing'}`;
      await page.goto(url, {waitUntil:'domcontentloaded'});
      await page.waitForSelector('#s-auth.active #guest-play-btn');
      await page.waitForTimeout(400);
      assert.equal(await page.locator('#login-pass').isVisible(),true);
      for (const [width,height] of [[1440,900],[1366,600],[390,844],[320,568],[844,390]]) {
        await page.setViewportSize({width,height});
        await page.locator('#guest-play-btn').scrollIntoViewIfNeeded();
        assert.equal(await page.locator('#guest-play-btn').evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);
        await page.screenshot({path:path.join(output,`${mode}-auth-${width}x${height}.png`)});
      }
      await page.setViewportSize({width:1440,height:900});
      const before = calls.length, beforeGas = gasCalls.length;
      await page.locator('#guest-play-btn').click();
      await page.waitForSelector('#s-landing.active');
      assert.equal(await page.evaluate(()=>getCurrentUsername()),'Khách');
      assert.equal(await page.evaluate(()=>localStorage.getItem('token')),null);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('to_token')),null);
      await page.locator('.btn-start-journey').click();
      await page.waitForSelector('#s-catselect.active');
      await page.locator('#cs-myth-status').click();
      await page.waitForSelector('#legend-laclong');
      await page.locator('#legend-laclong').click();
      await page.locator('#legend-start').click();
      await page.waitForSelector('#s-event.active');
      await page.evaluate(async () => {
        await awardXp(10,{type:'story',title:'Khách hoàn thành câu chuyện',eventId:'laclong',category:'myth'});
        await consumeFreePlay();
        await recordPlay('myth');
        await logExperience({type:'complete',title:'Hoàn thành sự kiện',eventId:'laclong',category:'myth'});
      });
      const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('temporal_guest_profile_v1')));
      assert.equal(saved.xp,130); assert.equal(saved.free_left,4);
      assert.equal(saved.played.myth,1); assert.equal(saved.event_progress.laclong.completed,true);
      assert.equal(calls.length,before,'Guest gameplay must not call account APIs');
      assert.equal(await page.evaluate(()=>(window.__gasFixtureActions || []).length),beforeGas,'Guest gameplay must not call Apps Script');
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#s-landing.active');
      await page.waitForTimeout(700); // includes original delayed auth callbacks
      assert.equal(await page.locator('#s-auth').isVisible(),false);
      assert.equal(await page.evaluate(()=>window.xp),130);
      assert.equal(await page.evaluate(()=>window.freeLeft),4);
      await page.evaluate(()=>go('map','myth'));
      await page.waitForSelector('#legend-laclong[data-state="done"]');
      await page.evaluate(()=>go('journal','myth'));
      await page.waitForSelector('#journal-history-list .journal-item');
      assert.match(await page.locator('#journal-history-list').textContent(),/Khách hoàn thành/);
      await page.evaluate(()=>handleLogout());
      await page.waitForSelector('#s-auth.active');
      assert.equal(await page.evaluate(()=>localStorage.getItem('temporal_guest_active')),null);
      // Re-entering the guest profile resumes existing progress.
      await page.locator('#guest-play-btn').click();
      assert.equal(await page.evaluate(()=>window.xp),130);
      await page.evaluate(()=>handleLogout());
      await page.locator('#login-user').fill('account-test');
      await page.locator('#login-pass').fill('fixture-password');
      await page.locator('#login-box .auth-btn').click();
      try {
        await page.waitForFunction(()=>document.body.classList.contains('logged-in')&&!temporalGuest.isActive());
      } catch (error) {
        console.error({mode,gasCalls,errors,state:await page.evaluate(()=>({body:document.body.className,error:document.getElementById('login-err').textContent,hasToken:!!localStorage.getItem('token'),active:localStorage.getItem('temporal_guest_active'),config:window.__appConfig,loginHandler:String(window.handleLogin),scripts:Array.from(document.scripts).map(s=>s.src)}))});
        throw error;
      }
      assert.equal(await page.evaluate(()=>window.xp),888);
      assert.equal(await page.evaluate(()=>getCurrentUsername()),'account-test');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('temporal_guest_profile_v1')).xp),130,'Account state must not overwrite guest profile');
      await page.evaluate(()=>handleLogout());
      await page.waitForSelector('#s-auth.active');
      await page.locator('#login-box .auth-switch-link').click();
      await page.locator('#reg-user').fill('account-test');
      await page.locator('#reg-pass').fill('fixture-password');
      await page.locator('#reg-pass2').fill('fixture-password');
      await page.locator('#register-box .auth-btn').click();
      await page.waitForFunction(()=>document.body.classList.contains('logged-in')&&!temporalGuest.isActive());
      assert.equal(await page.evaluate(()=>window.xp),888);
      assert.deepEqual(errors,[]);
      if (mode === 'gas') assert.ok(await page.evaluate(()=>__gasFixtureActions.includes('login')&&__gasFixtureActions.includes('register')));
      console.log(`PASS ${mode}: guest entry, responsive auth, progress, reload, map, journal, logout/resume, account login and registration`);
      await context.close();
    }
  } finally { await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
