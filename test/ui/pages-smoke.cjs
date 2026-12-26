// Static hosting under a project subpath, using a separate existing API origin.
const {chromium}=require(process.env.TEMPORAL_PLAYWRIGHT || 'playwright');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
execFileSync(process.execPath,[path.join(root,'scripts/build-pages.cjs')],{stdio:'inherit'});
const profile={username:'static-ui-test',xp:413,free_left:2,is_admin:false,played:{myth:5},journal:[],event_progress:{m_hungvuong:{completed:false,lastType:'open',time:'2026-01-01'}}};
const seen=[];
const backend=http.createServer((req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  if(req.method==='OPTIONS') {res.writeHead(204);return res.end();}
  seen.push(req.url);
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(req.url==='/api/config'?{}:req.url==='/api/profile'?profile:{ok:true}));
});
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'};
const server=http.createServer((req,res)=>{
  const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(!url.startsWith('/project/')) {res.writeHead(404);return res.end();}
  if(url==='/project/static/runtime-config.js') {res.setHeader('Content-Type','text/javascript');return res.end('window.TEMPORAL_API_BASE="http://127.0.0.1:'+backend.address().port+'";');}
  const file=path.resolve(root,'dist',url.slice('/project/'.length)||'index.html');
  if(!file.startsWith(path.join(root,'dist')+path.sep)||!fs.existsSync(file)) {res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(r=>backend.listen(0,'127.0.0.1',r));await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.TEMPORAL_CHROMIUM?{executablePath:process.env.TEMPORAL_CHROMIUM}:{})});
  try {
    const context=await browser.newContext({viewport:{width:1280,height:800}});
    await context.addInitScript(()=>{localStorage.setItem('token','isolated-pages-test');localStorage.setItem('temporal_currentUser','static-ui-test');});
    const page=await context.newPage();const errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.goto(base+'/project/#/map/myth');await page.waitForSelector('#s-map.active .legend-node');await page.waitForTimeout(500);
    assert.equal(await page.locator('#xp-disp').textContent(),'413');
    assert.equal(await page.locator('#legend-m_hungvuong').getAttribute('data-state'),'current');
    await page.locator('#s-map .back-btn').click();await page.waitForSelector('#s-catselect.active');
    assert.match(page.url(),/\/project\/#\/catselect$/);
    await page.reload();await page.waitForSelector('#s-catselect.active');
    await page.locator('#cs-myth-status').click();await page.waitForSelector('#s-map.active .legend-node');
    assert.match(page.url(),/\/project\/#\/map\/myth$/);
    await page.locator('#legend-m_hungvuong').click();await page.locator('#legend-start').click();
    assert.match(page.url(),/\/project\/#\/event\/m_hungvuong$/);
    await page.reload();await page.waitForSelector('#s-event.active');
    await page.locator('#ev-back').click();await page.waitForSelector('#s-map.active .legend-node');
    await page.goBack();await page.waitForSelector('#s-event.active');
    assert.ok(seen.includes('/api/profile')&&seen.includes('/api/config'),'Transport uses configured backend');
    assert.deepEqual(errors,[],'All scripts, images and CSS work at a project subpath');
    console.log('PASS: GitHub Pages project subpath, external backend, deep link, refresh, navigation and history.');
  } finally {await browser.close();server.close();backend.close();}
})().catch(e=>{console.error(e);server.close();backend.close();process.exitCode=1;});
