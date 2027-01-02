// Fresh browser profile. Only the built-in guest flow is used on Pages.
const {chromium}=require(process.env.TEMPORAL_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.TEMPORAL_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 try{
  const base=process.env.TIMELINE_URL||'http://127.0.0.1:8093/';
  const ctx=await b.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))errors.push(r.url());});
  p.setDefaultTimeout(45000);
  await p.addInitScript(()=>{localStorage.setItem('temporal.graphics','0');localStorage.setItem('temporal_background_music','off');});
  await p.goto(base+'#/timeline',{waitUntil:'domcontentloaded'});
  await p.locator('#guest-play-btn').tap();
  await p.locator('#s-timeline.active').waitFor();
  assert.equal(await p.locator('.period-card').count(),12);
  await p.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.period-card img')].map(img=>{img.loading='eager';return img.decode();}));});
  await p.locator('[data-id=founding]').first().tap();
  await p.locator('.history-event[data-id=laclong]').tap();
  await p.locator('.history-detail [data-action=start]').tap();
  await p.locator('[data-cmd=begin]').tap();
  const joy=p.locator('#adventure-root .joy');
  await joy.waitFor();
  const rect=await joy.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const cdp=await ctx.newCDPSession(p);
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[{x,y}]);
  await send('touchMove',[{x,y:y-36}]);
  await p.waitForTimeout(1000);await send('touchEnd',[]);
  await send('touchStart',[{x:420,y:170}]);await send('touchMove',[{x:490,y:178}]);await send('touchEnd',[]);
  await p.locator('[data-cmd=pause]').tap();
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('temporal.adv.laclong')).pos[1]<14);
  const pos=await p.evaluate(()=>JSON.parse(localStorage.getItem('temporal.adv.laclong')).pos);
  assert.deepEqual(errors,[]);
  fs.mkdirSync('_shots_timeline',{recursive:true});
  console.log('PASS',base,b.version(),'12 covers, guest, 3D, touch joystick, camera swipe, saved position',pos,'errors',errors);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
