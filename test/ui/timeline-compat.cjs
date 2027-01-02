const {chromium}=require(process.env.TEMPORAL_PLAYWRIGHT||'playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.TEMPORAL_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 try{
  const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(),calls=[],errors=[];let saved;
  p.on('pageerror',e=>{errors.push(e.message);console.log('Browser error',e.message);});
  await ctx.addInitScript(()=>{
    window.GAS_API_URL='https://script.google.com/macros/s/test/exec';
    localStorage.setItem('token','isolated-fixture');localStorage.setItem('temporal_currentUser','fixture-user');
    localStorage.setItem('temporal_background_music','off');
  });
  await p.route('https://script.google.com/**',r=>{
    const req=JSON.parse(r.request().postData());calls.push(req);
    if(req.action==='journal_add')saved={type:req.payload.entry_type,details:req.payload.details,time:new Date().toISOString()};
    const profile={username:'fixture-user',xp:782,free_left:3,played:{myth:2},journal:saved?[saved]:[],event_progress:{laclong:{completed:true}}};
    r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,data:req.action==='profile'?profile:{ok:true}})});
  });
  const base=process.env.TIMELINE_GAS_URL||'http://127.0.0.1:8093/';
  await p.goto(base+'#/timeline',{waitUntil:'domcontentloaded'});await p.waitForTimeout(900);await p.locator('#s-timeline.active').waitFor();
  assert.match(await p.locator('#s-timeline .history-xp').innerText(),/782/);
  // Native touch scrolling of the timeline (not a synthetic scrollLeft write).
  const cdp=await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:330,y:450}]});
  for(let x=310;x>50;x-=20)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:450}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(400);
  assert.ok(await p.locator('.timeline-track').evaluate(n=>n.scrollLeft)>100);
  await p.locator('#s-timeline .history-avatar').click();await p.locator('.traveler-load').filter({hasText:/17 xương/}).waitFor();
  await p.locator('[data-gender=female]').click();await p.locator('#traveler-name').fill('Ngọc');await p.locator('.traveler-confirm').click();
  assert.equal(saved.type,'avatar');assert.equal(JSON.parse(saved.details).gender,'female');
  assert.ok(!calls.some(c=>['award_xp','consume_play','record_play'].includes(c.action)),'Cosmetics never spend or award resources');
  await p.evaluate(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('temporal.traveler.'))localStorage.removeItem(k);});
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForTimeout(900);await p.locator('#s-timeline.active').waitFor();assert.equal(await p.locator('#s-timeline .history-avatar').textContent(),'Ngọc','Account journal restores preference on another browser');
  await p.evaluate(()=>HistoryTimeline.period('founding'));await p.locator('.history-event[data-id=laclong] .event-state.done').waitFor();
  await p.screenshot({path:'_shots_timeline/chapter-account-mobile.png'});
  assert.deepEqual(errors,[]);
  await ctx.close();
  const fallback=await b.newContext();
  await fallback.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...rest){return kind==='webgl2'?null:original.call(this,kind,...rest);};localStorage.setItem('temporal_background_music','off');});
  const f=await fallback.newPage();await f.goto(base+'#/adventure/laclong');await f.locator('#guest-play-btn').click();
  await f.getByText('Thiết bị chưa hỗ trợ WebGL 2.',{exact:false}).waitFor();
  await f.locator('#adventure-root button').first().click();await f.locator('#s-event.active').waitFor();
  assert.match(f.url(),/event\/laclong/);
  console.log('PASS: existing GAS transport, account-backed avatar preference, unchanged XP, native mobile swipe and WebGL2 fallback.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
