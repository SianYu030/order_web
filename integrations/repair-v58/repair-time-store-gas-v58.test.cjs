const assert=require('node:assert/strict');
const writeCore=require('./repair-time-write-v58.js');
const store=require('./repair-time-store-gas-v58.js');
const {monthSummary}=require('../../docs/repair-quick-v4-492/repair-time-v58.js');
const rows=[['key','version','eventJson','status']];
const now=Date.parse('2026-12-01T00:00:00+08:00');
let t=Date.parse('2026-11-30T16:00:00+08:00');
let locked=false,allow=true,failFlush=false;
const sheet={
  getLastRow:()=>rows.length,
  getRange(start,col,count,width){return {
    getValues:()=>rows.slice(start-1,start-1+count).map(r=>r.slice(col-1,col-1+width)),
    createTextFinder(key){return {
      ...Object.fromEntries(['matchCase','matchEntireCell','useRegularExpression'].map(n=>[n,function(){return this}])),
      findAll:()=>rows.slice(start-1,start-1+count).flatMap((r,i)=>r[col-1]===key?[{getRow:()=>start+i}]:[])
    };},
  };},
  appendRow(r){assert(locked);rows.push(r);}
};
const lock={tryLock(){if(locked)return false;locked=true;return true;},releaseLock(){locked=false;}};
let canonical={canWrite:true,epoch:'2026-a',repairVerified:true,fieldsVerified:true,
 reportEvent:{id:'report-001',kind:'report',at:'2026-11-30T15:30:00+08:00',impact:'machine'}};
const makeStore=()=>store.make({sheet,lockService:{getScriptLock:()=>lock},spreadsheetApp:{flush(){assert(locked);if(failFlush)throw Error('RESPONSE_LOST');}},
 resolveOrder(){assert(locked);return {...canonical,canWrite:allow};}});
const command=(kind,eventId,version,more={})=>({actor:{id:'tech-A'},command:{orderNo:'MR2026113001',epoch:'2026-a',kind,eventId,version,...more}});
const makeWriter=()=>writeCore.make({withLockedOrder:makeStore(),clock:()=>t});
allow=false;assert.throws(()=>makeWriter()(command('start','event-001',0)),/FORBIDDEN/);assert.equal(rows.length,1);
allow=true;
assert.equal(makeWriter()(command('start','event-001',0)).activeWork,true);
t+=30*60000;
failFlush=true;
assert.throws(()=>makeWriter()(command('waitParts','event-002',1,{detail:'=1+1'})),/RESPONSE_LOST/);
failFlush=false;
assert.equal(makeWriter()(command('waitParts','event-002',1,{detail:'=1+1'})).duplicate,true);
assert.equal(rows.length,3);assert.equal(rows[2][2][0],'{');
const persisted=rows.slice(1).map(x=>JSON.parse(x[2]));
const month=monthSummary([{orderNo:'MR2026113001',epoch:'2026-a',verified:true,dept:'E3',deviceId:'A',events:[canonical.reportEvent,...persisted]}],'2026-11',now);
assert.equal(month.workMs,30*60000);assert.equal(month.deviceMs,8.5*3600000);
canonical={...canonical,epoch:'2026-b'};
assert.throws(()=>makeWriter()(command('start','event-003',2)),/STALE_ORDER_GENERATION/);
assert.equal(rows.length,3);assert.equal(locked,false);
console.log('V58 Sheets adapter PASS (fake services only): lock, persistent reload, lost-response retry, safe text, month reconciliation and stale MR generation');
