// Runs against an isolated local server and synthetic profiles; never uses real accounts.
// npm install --no-save playwright (or set TEMPORAL_PLAYWRIGHT to an existing install).
const { chromium } = require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, '_shots_journey');
fs.mkdirSync(output, { recursive: true });
const progress = {
  laclong:{completed:true,lastType:'complete',time:'2026-01-01'},
  sontinhts:{completed:true,lastType:'complete',time:'2026-01-03'},
  andvuong:{completed:false,lastType:'open',time:'2026-01-05'}
};
let profile = { username:'ui-test',xp:287,free_left:4,is_admin:false,played:{myth:40},journal:[],event_progress:progress };
const requests = [];
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
const server = http.createServer((req,res) => {
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (pathname.startsWith('/api/')) {
    requests.push({path:pathname,method:req.method});
    res.setHeader('Content-Type','application/json');
    if (pathname === '/api/config') return res.end(JSON.stringify({demo_mode:false,payment_live:false}));
    if (pathname === '/api/profile') return res.end(JSON.stringify(profile));
    if (pathname === '/api/journal' && req.method === 'GET') return res.end('[]');
    if (pathname === '/api/leaderboard') return res.end('[]');
    return res.end(JSON.stringify({ok:true}));
  }
  let file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  if (!path.extname(pathname)) file = path.join(root,'static/index.html');
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(pathname); }
  res.setHeader('Content-Type',mime[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({headless:true, ...(process.env.TEMPORAL_CHROMIUM ? {executablePath:process.env.TEMPORAL_CHROMIUM} : {})});
  const errors = [];
  try {
    const context = await browser.newContext({viewport:{width:1440,height:900}});
    const page = await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',res=>{if(res.status()>=400 && res.url().startsWith(base)) errors.push(res.status()+' '+res.url());});
    await context.addInitScript(() => {
      localStorage.setItem('token','isolated-ui-fixture');
      localStorage.setItem('temporal_currentUser','ui-test');
    });
    await page.goto(base+'/catselect');
    await page.waitForSelector('#s-catselect.active');
    await page.waitForTimeout(1200);
    if(process.env.TEMPORAL_UI_INSPECT) console.log(await page.evaluate(()=>['.catselect-title','.cats-select','#cs-myth','#cs-myth .cat-img','#cs-myth .cat-foot','#cs-myth .cat-name'].map(s=>{const n=document.querySelector(s),c=getComputedStyle(n);return {s,rect:n.getBoundingClientRect().toJSON(),css:Object.fromEntries(['display','height','max-height','min-height','width','max-width','position','flex','grid-template-columns','overflow','word-break','overflow-wrap','transform'].map(k=>[k,c.getPropertyValue(k)]))};})));
    assert.equal(await page.locator('.cats-select .cat').count(),3);
    assert.equal(await page.locator('#cs-battle-status').isDisabled(),true);
    assert.equal(await page.locator('#cs-dynasty-status').isDisabled(),true);
    const desktopCards = await page.locator('.cats-select .cat').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,right:n.getBoundingClientRect().right})));
    assert.ok(desktopCards.every(c=>c.y===desktopCards[0].y&&c.right<=1440));
    assert.equal(await page.locator('#cs-battle-status').evaluate(n=>getComputedStyle(n,'::before').display),'block');
    assert.equal(await page.locator('#cs-myth').evaluate(n=>n.querySelector('.cat-pill').getBoundingClientRect().bottom<=n.getBoundingClientRect().bottom),true,'Action stays inside the framed card');
    await page.screenshot({path:path.join(output,'journeys-desktop.png')});
    await page.locator('#cs-myth-status').click();
    await page.waitForSelector('.legend-node');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.legend-node').count(),33);
    assert.equal(await page.locator('#legend-laclong').getAttribute('data-state'),'done');
    assert.equal(await page.locator('#legend-autien').getAttribute('data-state'),'open');
    assert.equal(await page.locator('#legend-sontinhts').getAttribute('data-state'),'done');
    assert.equal(await page.locator('#legend-andvuong').getAttribute('data-state'),'current');
    assert.equal(await page.locator('#legend-m_hungvuong').getAttribute('data-state'),'open');
    assert.equal(await page.locator('.legend-node.is-locked').count(),3);
    assert.equal(await page.locator('#xp-disp').textContent(),'287');
    assert.equal(await page.locator('#free-disp').textContent(),'4');
    assert.equal(await page.locator('.legend-art > img.asset-icon').count(),0);
    const nodeRects = await page.locator('.legend-label').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
    for (let i=1;i<nodeRects.length;i++) assert.ok(nodeRects[i].left>nodeRects[i-1].right,'Node labels must not overlap');
    await page.screenshot({path:path.join(output,'map-desktop.png')});
    const immutable = await page.evaluate(()=>JSON.stringify({ev:EVS,cats:CATS}));
    const beforePreview = requests.filter(r=>r.method==='POST').length;
    await page.locator('#legend-andvuong').click();
    await page.waitForSelector('#legend-detail[open]');
    assert.match(await page.locator('#legend-detail-title').textContent(),/An Dương Vương/);
    assert.equal(requests.filter(r=>r.method==='POST').length,beforePreview,'Preview must not spend resources or log gameplay');
    await page.screenshot({path:path.join(output,'map-detail-desktop.png')});
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#legend-detail').getAttribute('open'),null);
    await page.locator('#legend-laclong').click();
    assert.match(await page.locator('#legend-start').textContent(),/Chơi lại/);
    await page.locator('#legend-close').click();
    const startScroll = await page.locator('#path-viewport').evaluate(n=>n.scrollLeft);
    await page.locator('#parr-r').click();
    await page.waitForTimeout(800);
    assert.ok(await page.locator('#path-viewport').evaluate(n=>n.scrollLeft)>startScroll,'Arrow scrolling');
    await page.locator('#legend-center').click();
    await page.waitForTimeout(800);
    await page.locator('#path-viewport').focus();
    await page.keyboard.press('End');
    await page.waitForFunction(()=>document.getElementById('parr-r').disabled);
    const pathBefore = await page.locator('.legend-path-gold').getAttribute('d');
    await page.locator('#legend-mythlock3').dispatchEvent('click');
    assert.equal(await page.locator('#legend-detail').getAttribute('open'),null,'Locked event must not open');
    await page.locator('#path-viewport').focus();
    await page.keyboard.press('Home');
    await page.waitForFunction(()=>document.getElementById('parr-l').disabled);
    assert.equal(await page.locator('.legend-path-gold').getAttribute('d'),pathBefore,'Path must remain continuous across scrolling');
    // Mouse drag must move the map and must not accidentally open a node.
    await page.mouse.move(600,460); await page.mouse.down(); await page.mouse.move(230,460,{steps:20}); await page.mouse.up();
    assert.ok(await page.locator('#path-viewport').evaluate(n=>n.scrollLeft)>200);
    assert.equal(await page.locator('#legend-detail').getAttribute('open'),null);
    await page.locator('#legend-motion').click();
    assert.equal(await page.locator('#s-map').evaluate(n=>n.classList.contains('reduced-effects')),true);
    assert.equal(await page.evaluate(()=>JSON.stringify({ev:EVS,cats:CATS})),immutable,'Data definitions unchanged');
    // Meaningful edge cases for progress: out-of-order completions, replay counts,
    // explicit locks, no progress, latest opened event, and all playable complete.
    await page.evaluate(() => {
      const list=CATS.myth.eras.flatMap(era=>era.events.map(eid=>({eid,data:EVS[eid]})));
      const s=JourneyMap.progressState(list,{played:{myth:99},journal:[]});
      if(s.completed!==0||s.current!=='laclong') throw Error('Play counts are not completion IDs');
      const done=JourneyMap.progressState(list,{journal:[{eventId:'m_chunong',type:'complete',time:'2026-01-01'},{eventId:'m_trongthu',type:'open',time:'2026-02-01'}]});
      if(done.states.m_chunong!=='done'||done.current!=='m_trongthu') throw Error('Journal progress');
      const all={}; list.forEach(ev=>{all[ev.eid]={completed:true};});
      const end=JourneyMap.progressState(list,{event_progress:all});
      if(end.current!==null||end.states.mythlock1!=='locked'||end.completed!==30) throw Error('Completion never unlocks explicit locks');
    });
    // Start uses the existing game screen and resource handling.
    await page.locator('#legend-center').click(); await page.waitForTimeout(700);
    await page.locator('#legend-andvuong').click(); await page.locator('#legend-start').click();
    await page.waitForSelector('#s-event.active');
    assert.match(page.url(),/event\/andvuong/);
    await page.evaluate(()=>go('map','myth')); await page.waitForTimeout(300);
    await page.locator('#s-map .bni').nth(1).click(); await page.waitForSelector('#s-journal.active');
    await page.evaluate(()=>go('map','myth')); await page.waitForTimeout(300);
    await page.locator('#s-map .bni').nth(2).click(); await page.waitForSelector('#s-pay.active');
    // 0 resources: preview allowed, starting must go to existing upgrade screen.
    await page.evaluate(()=>{freeLeft=0;go('map','myth');}); await page.waitForTimeout(300);
    await page.locator('#legend-andvuong').click(); await page.locator('#legend-start').click();
    await page.waitForSelector('#s-pay.active');
    await page.evaluate(()=>{freeLeft=99;go('map','myth');}); await page.waitForTimeout(300);
    assert.equal(await page.locator('#free-disp').textContent(),'∞');
    // Responsive tablet grid.
    await page.setViewportSize({width:820,height:1180});
    await page.evaluate(()=>go('catselect','')); await page.waitForTimeout(400);
    const tablet=await page.locator('.cats-select .cat').evaluateAll(ns=>ns.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,right:n.getBoundingClientRect().right})));
    assert.ok(tablet[0].y===tablet[1].y&&tablet[2].y>tablet[0].y&&tablet.every(r=>r.x>=0&&r.right<=820));
    await page.screenshot({path:path.join(output,'journeys-tablet.png')});
    const mobileContext = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
    await mobileContext.addInitScript(()=>{localStorage.setItem('token','isolated-ui-fixture');localStorage.setItem('temporal_currentUser','ui-test');});
    const mobile=await mobileContext.newPage(); mobile.on('pageerror',e=>errors.push(e.message));
    await mobile.goto(base+'/catselect'); await mobile.waitForSelector('#s-catselect.active'); await mobile.waitForTimeout(700);
    const phone=await mobile.locator('.cats-select .cat').evaluateAll(ns=>ns.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y,right:n.getBoundingClientRect().right})));
    assert.ok(phone.every(r=>r.x>=0&&r.right<=390)&&phone[1].y>phone[0].y&&phone[2].y>phone[1].y);
    await mobile.screenshot({path:path.join(output,'journeys-mobile.png')});
    await mobile.locator('#cs-myth-status').tap(); await mobile.waitForSelector('.legend-node'); await mobile.waitForTimeout(400);
    const currentRect = await mobile.locator('#legend-andvuong .legend-medallion').boundingBox();
    assert.ok(currentRect.x>=0&&currentRect.x+currentRect.width<=390,'Current event auto-centered');
    assert.ok(currentRect.width>=110,'Map is never shrunk to illegible size');
    assert.equal(await mobile.locator('#parr-l').isVisible(),true);
    assert.equal(await mobile.locator('#parr-r').isVisible(),true);
    await mobile.screenshot({path:path.join(output,'map-mobile.png')});
    const cdp=await mobileContext.newCDPSession(mobile);
    const beforeSwipe=await mobile.locator('#path-viewport').evaluate(n=>n.scrollLeft);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:325,y:460}]});
    for(let x=305;x>=65;x-=20) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:460}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await mobile.waitForTimeout(500);
    assert.ok(await mobile.locator('#path-viewport').evaluate(n=>n.scrollLeft)>beforeSwipe+50,'Real touch swipe scrolls map');
    await mobile.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await mobile.locator('#s-map').evaluate(n=>n.classList.contains('reduced-effects')),true);
    await mobile.setViewportSize({width:844,height:390}); await mobile.waitForTimeout(400);
    await mobile.screenshot({path:path.join(output,'map-mobile-landscape.png')});
    assert.equal(await mobile.locator('#legend-andvuong').getAttribute('data-state'),'current');
    assert.equal(await mobile.locator('#s-map').evaluate(n=>n.scrollWidth<=innerWidth),true);
    const landscapeLabel=await mobile.locator('#legend-andvuong .legend-year').boundingBox();
    const landscapeViewport=await mobile.locator('#path-viewport').boundingBox();
    assert.ok(landscapeLabel.y+landscapeLabel.height<=landscapeViewport.y+landscapeViewport.height,'Current event remains readable in phone landscape');
    await mobile.setViewportSize({width:320,height:740}); await mobile.waitForTimeout(350);
    assert.equal(await mobile.locator('#s-map .stat-row').evaluate(n=>n.getBoundingClientRect().right<=innerWidth),true,'Narrow phone HUD stays on screen');
    await mobile.evaluate(()=>{xp=123456;syncHud();});
    assert.equal(await mobile.locator('#s-map .stat-row').evaluate(n=>n.getBoundingClientRect().right<=innerWidth),true,'Large real XP values fit');
    await mobile.locator('#legend-andvuong').tap(); await mobile.waitForSelector('#legend-detail[open]');
    assert.equal(await mobile.locator('#legend-detail').evaluate(n=>n.getBoundingClientRect().right<=innerWidth),true);
    await mobile.screenshot({path:path.join(output,'map-detail-mobile.png')});
    await mobile.evaluate(()=>go('catselect',''));
    assert.equal(await mobile.locator('#legend-detail').getAttribute('open'),null,'Navigation dismisses the event dialog');
    assert.equal(await mobile.locator('#cs-myth').evaluate(n=>n.querySelector('.cat-pill').getBoundingClientRect().bottom<=n.getBoundingClientRect().bottom),true);
    assert.deepEqual(errors,[],'No JS or local resource errors');
    console.log('PASS: desktop/tablet/mobile layouts, all 33 events, actual progress, access rules, previews, replay, mouse drag, touch swipe, arrows, keyboard, reduced motion, journal/upgrade navigation.');
    console.log('Screenshots: '+output);
  } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
