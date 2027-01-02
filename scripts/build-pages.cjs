// Build the existing frontend for either user or project GitHub Pages.
// Run: node scripts/build-pages.cjs [output-directory]
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.resolve(root, process.argv[2] || 'dist');
if (out === root || !out.startsWith(root + path.sep) || out.startsWith(path.join(root, 'static') + path.sep)) throw Error('Output must be a dedicated directory inside the repository, outside static/.');
fs.mkdirSync(out, {recursive:true});
function copyTree(source, destination) {
  fs.mkdirSync(destination, {recursive:true});
  for (const entry of fs.readdirSync(source,{withFileTypes:true})) {
    const src=path.join(source,entry.name), dst=path.join(destination,entry.name);
    if(entry.isDirectory()) copyTree(src,dst);
    else if(entry.isFile()) fs.copyFileSync(src,dst);
  }
}
copyTree(path.join(root,'static'), path.join(out,'static'));
function walk(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file=path.join(dir,entry.name);
    if(entry.isDirectory()) { walk(file); continue; }
    if(!/\.(css|js|html|json)$/.test(file)) continue;
    let source=fs.readFileSync(file,'utf8');
    const prefix=entry.name.endsWith('.css') ? (path.relative(path.dirname(file),path.join(out,'static')).replace(/\\/g,'/') || '.')+'/' : './static/';
    source=source.replaceAll('/static/',prefix);
    fs.writeFileSync(file,source);
  }
}
walk(path.join(out,'static'));
let html=fs.readFileSync(path.join(out,'static/index.html'),'utf8').replace('<head>','<head>\n<script>window.TEMPORAL_STATIC_HOST = true;</script>');
// Optional bridge taken from the deployed gh-pages branch. Avoid mixing transports.
if (process.argv.includes('--gas')) {
  fs.copyFileSync(path.join(root,'gas/static-pages.js'),path.join(out,'static-pages.js'));
  if(process.env.TEMPORAL_GAS_WEBAPP){
    const url = new URL(process.env.TEMPORAL_GAS_WEBAPP);
    if(url.origin!=='https://script.google.com'|| !/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname))throw Error('Invalid Apps Script Web App URL');
    const adapter=path.join(out,'static-pages.js');
    fs.writeFileSync(adapter,fs.readFileSync(adapter,'utf8').replace("var DEFAULT_GAS_API_URL = '';", "var DEFAULT_GAS_API_URL = '"+url.href+"';"));
  }
  fs.mkdirSync(path.join(out,'data'),{recursive:true});
  fs.copyFileSync(path.join(root,'data/quiz_bank.json'),path.join(out,'data/quiz_bank.json'));
  html=html.replace('<script defer src="./static/js/adventure-entry.js','<script defer src="./static-pages.js?v=timeline-2"></script>\n<script defer src="./static/js/adventure-entry.js');
}
fs.writeFileSync(path.join(out,'index.html'),html);
// The canonical entry point is the root index; avoid a second broken relative entry.
fs.writeFileSync(path.join(out,'static/index.html'),'<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=../"><title>Temporal Odyssey</title><a href="../">Temporal Odyssey</a>');
fs.writeFileSync(path.join(out,'.nojekyll'),'');
console.log('GitHub Pages build: '+out);
