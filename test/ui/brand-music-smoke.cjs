// Uses only local assets and fixtures, including the user-provided MP3.
const {chromium} = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const output = path.join(root,'_shots_brand_music');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (pathname === '/api/config') {res.setHeader('Content-Type','application/json');return res.end('{}');}
  const file = path.resolve(root,pathname === '/' ? 'static/index.html' : '.' + pathname);
  if (!file.startsWith(root+path.sep) || !fs.existsSync(file)) {res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({headless:true,...(process.env.TEMPORAL_CHROMIUM ? {executablePath:process.env.TEMPORAL_CHROMIUM} : {})});
  fs.mkdirSync(output,{recursive:true});
  try {
    const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await context.route('https://**',route=>route.abort());
    const page = await context.newPage();
    const errors = [];
    const oldLogoRequests = [];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(req.url().includes('auth-emblem.webp')) oldLogoRequests.push(req.url());});
    const base = `http://127.0.0.1:${server.address().port}/`;
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#s-auth.active');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.auth-emblem').getAttribute('src'),'/static/assets/images/icons/icon-2.jpg?v=icon2-1');
    assert.equal(await page.locator('#s-landing .tnbrand > img').count(),1,'Custom brand has only one logo');
    assert.ok(await page.locator('.landing-emblem').getAttribute('src').then(src=>src.includes('icon-2.jpg')));
    assert.equal(await page.locator('#background-music').evaluate(a=>a.paused),true,'No autoplay before interaction');
    assert.equal(await page.locator('#background-music').getAttribute('loop'),'');
    await page.screenshot({path:path.join(output,'auth-desktop.png')});
    await page.locator('#guest-play-btn').click();
    await page.waitForFunction(()=>{const a=document.getElementById('background-music');return !a.paused&&a.currentTime>0.1;});
    await page.waitForFunction(()=>Math.abs(document.getElementById('background-music').volume-0.12)<0.001,{},{timeout:10000});
    const audio = await page.locator('#background-music').evaluate(a=>({volume:a.volume,duration:a.duration,error:a.error?.code}));
    assert.ok(audio.duration>0,'User MP3 decodes');
    assert.ok(Math.abs(audio.volume-0.12)<0.001,'Music stays at 12%: '+JSON.stringify(audio));
    assert.equal(audio.error,undefined);
    await page.screenshot({path:path.join(output,'landing-desktop.png')});
    await page.locator('#music-toggle').click();
    assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('#background-music').evaluate(a=>a.paused),true);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#s-landing.active');
    await page.locator('.btn-start-journey').click();
    await page.waitForSelector('#s-catselect.active');
    assert.equal(await page.locator('#background-music').evaluate(a=>a.paused),true,'Mute preference persists after reload and navigation');
    await page.locator('#music-toggle').click();
    await page.waitForFunction(()=>!document.getElementById('background-music').paused);
    await page.evaluate(()=>document.getElementById('vmodal').classList.add('open'));
    await page.waitForFunction(()=>document.getElementById('background-music').paused);
    await page.evaluate(()=>document.getElementById('vmodal').classList.remove('open'));
    await page.waitForFunction(()=>!document.getElementById('background-music').paused);
    for (const [width,height] of [[390,844],[320,568],[844,390]]) {
      await page.setViewportSize({width,height});
      assert.equal(await page.locator('#music-toggle').evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;}),true);
      await page.screenshot({path:path.join(output,`music-${width}x${height}.png`)});
    }
    assert.deepEqual(oldLogoRequests,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS: unified logo, no duplicated brand, real MP3 playback, 12% volume, loop, toggle, mute persistence, navigation, video pause/resume, responsive control');
    await context.close();
  } finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
