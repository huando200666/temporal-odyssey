const {chromium}=require(process.env.TEMPORAL_PLAYWRIGHT||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base=process.env.TIMELINE_URL||'http://127.0.0.1:8093/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.TEMPORAL_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 fs.mkdirSync('_shots_timeline',{recursive:true});const errors=[];const report={devices:[],notes:['Headless Chromium allows software WebGL2, not a physical phone.']};
 try{
 const p=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message);});
 p.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===new URL(base).origin)errors.push(r.status()+' '+r.url());});
 await p.route('https://fonts.**',r=>r.abort());
 await p.addInitScript(()=>{localStorage.setItem('temporal.graphics','0');localStorage.setItem('temporal_background_music','off');});
 await p.goto(base+'#/timeline');await p.locator('#guest-play-btn').click();
 await p.locator('#s-timeline.active').waitFor();await p.waitForTimeout(2900);
 assert.equal(await p.locator('.period-card').count(),12);
 const four=await p.locator('.period-card').evaluateAll(ns=>{const r=document.querySelector('.timeline-track').getBoundingClientRect();return ns.filter(n=>{const b=n.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}).length;});
 assert.equal(four,4,'Four complete cards on desktop');
 assert.equal(await p.locator('.period-card img').evaluateAll(ns=>new Set(ns.map(n=>n.src)).size),12);
 await p.screenshot({path:'_shots_timeline/timeline-desktop.png'});
 await p.locator('.history-arrow.next').click();await p.waitForTimeout(150);
 assert.match(await p.locator('#timeline-counter').innerText(),/5–8/);
 await p.locator('.timeline-track').focus();await p.keyboard.press('End');await p.waitForTimeout(150);
 assert.match(await p.locator('#timeline-counter').innerText(),/12/);
 await p.locator('.timeline-track').focus();await p.keyboard.press('Home');
 await p.locator('[data-action=period][data-id=founding]').click();
 assert.equal(await p.locator('.history-event').count(),3,'Origins includes only Kinh Duong, Lac Long and origin tale');
 assert.equal(await p.locator('.history-event[data-id=m_hungvuong]').count(),0);
 assert.match(await p.locator('.history-detail').innerText(),/Chưa rõ niên đại/);
 await p.waitForTimeout(450);await p.screenshot({path:'_shots_timeline/chapter-desktop.png'});
 await p.locator('[data-action=group][data-id=van-lang]').click();
 assert.equal(await p.locator('.history-event[data-id=laclong]').count(),0);
 assert.equal(await p.locator('.history-event[data-id=m_hungvuong]').count(),1);
 await p.locator('[data-action=group][data-id=au-lac]').click();
 assert.equal(await p.locator('.history-event[data-id=m_hungvuong]').count(),0);
 assert.equal(await p.locator('.history-event[data-id=andvuong]').count(),1);
 await p.locator('#s-chapter [data-action=timeline]').first().click();
 const checked=await p.evaluate(()=>{
   const seen=[],{chapters,events}=HistoryTimeline.data;
   for(const c of chapters){
     document.querySelector('.period-card[data-period="'+c.id+'"] img').click();
     if(HistoryTimeline.current!==c.id)throw Error(c.id);
     for(const [group] of c.groups){
       document.getElementById('tab-'+group).click();
       const ids=events.filter(e=>e.periodId===c.id&&e.groupId===group).map(e=>e.id);
       const rendered=[...document.querySelectorAll('.history-event')].map(n=>n.dataset.id);
       if(ids.join()!=rendered.join())throw Error('Wrong group '+group);
       for(const id of ids){
         document.querySelector('.history-event[data-id="'+id+'"]').click();
         const item=events.find(e=>e.id===id);
         if(document.querySelector('.history-detail h2').textContent!==item.title ||
           document.querySelector('.history-detail [data-action=start]').disabled!==(item.status!=='available'))throw Error(id);
         seen.push(id);
       }
     }
     document.querySelector('#s-chapter .history-back').click();
   }
   return {seen:seen.length,total:events.filter(e=>e.periodId!=='culture').length,legacy:events.filter(e=>e.legacyId).length,myths:Object.values(EVS).filter(e=>e.cat==='myth').length};
 });
 assert.equal(checked.seen,checked.total);
 assert.equal(checked.legacy,61);assert.equal(checked.myths,33);
 report.events=checked;
 await p.evaluate(()=>HistoryTimeline.period('1954-1975'));
 assert.match(await p.locator('.history-empty').innerText(),/đang được chuẩn bị/);
 await p.reload();await p.locator('#s-chapter.active').waitFor();assert.match(p.url(),/1954-1975/);
 await p.evaluate(()=>HistoryTimeline.period('culture'));
 assert.equal(await p.locator('.history-event[data-id=m_tamcam]').count(),1);
 assert.equal(await p.locator('.history-event[data-id=laclong]').count(),0);
 await p.evaluate(()=>go('map','myth'));
 assert.match(p.url(),/culture/,'Return to the active folktale collection');
 await p.evaluate(()=>{HistoryTimeline.period('renewal');go('map','myth');});
 assert.match(p.url(),/chapter\/founding/,'Old myth route opens the founding chapter');
 await p.evaluate(()=>HistoryTimeline.timeline());
 await p.locator('#s-timeline .history-avatar').click();
 await p.locator('.traveler-load').filter({hasText:/17 xương/}).waitFor();
 await p.screenshot({path:'_shots_timeline/avatar-male.png'});
 await p.locator('[data-gender=female]').click();
 await p.locator('.traveler-load').filter({hasText:/17 xương/}).waitFor();
 await p.screenshot({path:'_shots_timeline/avatar-female.png'});
 await p.locator('#traveler-name').fill('Minh Anh');await p.locator('.traveler-confirm').click();
 assert.equal(await p.locator('.history-avatar').first().innerText(),'Minh Anh');
 await p.reload();await p.locator('#s-timeline.active').waitFor();assert.equal(await p.locator('.history-avatar').first().innerText(),'Minh Anh');
 // Guest progress updates the catalog without changing any event definitions.
 const definitions=await p.evaluate(()=>JSON.stringify(EVS));
 await p.evaluate(()=>{const p=getUserProfile(getCurrentUsername());p.event_progress.laclong={completed:true};HistoryTimeline.period('founding');});
 assert.match(await p.locator('.history-event[data-id=laclong]').textContent(),/Đã hoàn thành/);
 assert.equal(await p.evaluate(()=>JSON.stringify(EVS)),definitions);
 await p.evaluate(()=>{delete getUserProfile(getCurrentUsername()).event_progress.laclong;});
 // Tablet and narrow phone never overflow the viewport.
 for(const [width,height] of [[820,1180],[844,390],[390,844],[320,740]]){
   await p.setViewportSize({width,height});await p.evaluate(()=>HistoryTimeline.timeline());
   await p.waitForTimeout(200);assert.equal(await p.locator('#s-timeline').evaluate(n=>n.scrollWidth<=innerWidth+1),true);
   await p.screenshot({path:`_shots_timeline/timeline-${width}.png`});
   await p.evaluate(()=>HistoryTimeline.period('founding'));await p.waitForTimeout(150);
   assert.equal(await p.locator('#s-chapter').evaluate(n=>n.scrollWidth<=innerWidth+1),true);
   await p.screenshot({path:`_shots_timeline/chapter-${width}.png`});
 }
 await p.setViewportSize({width:1280,height:800});
 await p.evaluate(()=>AdventureEntry.enter('laclong'));await p.locator('#adventure-root .pick').waitFor({timeout:60000});
 assert.equal(await p.locator('[data-cmd=female]').getAttribute('aria-pressed'),'true','Preference feeds the actual 3D scene');
 await p.screenshot({path:'_shots_timeline/scene-selection.png'});
 await p.locator('[data-cmd=begin]').click();await p.locator('#adventure-root .hud').waitFor();
 await p.waitForTimeout(400);await p.screenshot({path:'_shots_timeline/scene-gameplay.png'});

 await p.keyboard.down('KeyW');await p.waitForTimeout(800);await p.keyboard.up('KeyW');
 await p.locator('[data-cmd=pause]').click();
 await p.evaluate(()=>go('catselect',''));assert.equal(await p.locator('#adventure-root').count(),0);
 assert.deepEqual(errors,[]);
 report.devices.push({browser:'Chromium headless',desktop:'1440×960;1280×800',tablet:'820×1180',phones:'844×390;390×844;320×740',checks:'12 distinct cards, page arrows and keyboard, grouped filters, culture, no fake progress, old routes, reload, 2 actual GLB renders, preference, 3D entry, WASD, disposal',errors});
 fs.writeFileSync('_shots_timeline/smoke-report.json',JSON.stringify(report,null,2));console.log('PASS: timeline, grouped events, avatar preview and integrated WebGL2 gameplay.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
