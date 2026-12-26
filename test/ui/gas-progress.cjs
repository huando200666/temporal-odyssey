const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const assert=require('node:assert/strict');
const context={};vm.createContext(context);
vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../gas/Code.gs'),'utf8'),context);
const rows=[['id','username','time','type','title','details','category','year','event_id','xp_delta'],
  ['1','alice','2026-01-01','complete','','','myth','','laclong',10],
  ['2','bob','2026-01-02','complete','','','myth','','autien',10],
  ['3','alice','2026-01-03','open','','','myth','','laclong',0]];
const db={getSheetByName:()=>({getDataRange:()=>({getValues:()=>rows})})};
const result=context.getEventProgress_(db,'alice');
assert.equal(result.laclong.completed,true);
assert.equal(result.laclong.lastType,'open');
assert.equal(result.autien,undefined);
console.log('PASS: Apps Script progress preserves completed replays and isolates users.');
