// Run in a scratch directory with index.html and repair-direct-upload.js from this branch, their main originals named old and orig, Webhook_V84_performance.gs and its patched copy next.js. Node 24.
const fs=require('fs'),assert=require('node:assert/strict'),http=require('http');
const read=f=>fs.readFileSync(f,'utf8'),cut=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i);return s.slice(i,j)};
const html=read('index.html');
for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))new Function(m[1]);
const rows=Array.from({length:1000},(_,i)=>({no:'MR'+i*613%1000,status:i%3?'處理中':'已完成',dept:i%2?'E3':'W8'}));
function model(s){return new Function('const REPAIR_DONE_STATUSES=new Set(["已完成"]),REPAIR_EXCLUDED_STATUSES=new Set(),repairListPageSize=20;'+cut(s,'function repairListStatus_', 'function repairListOptions_')+';return repairListModel_')()}
for(const tab of ['done','open'])for(const dept of ['','E3']) {
 const view={tab,dept,page:1},a=model(read('old')),b=model(html);
 assert.deepEqual(a(rows,view),b(rows,view));
}
const s=read('next.js');
const fn=n=>cut(s,'function '+n+'(', '\n}')+'\n}';
const run=new Function('mobileSyncFindOrder_','SpreadsheetApp',fn('mobileSyncTimerAssertNotClosed_')+fn('mobileSyncSaveRepair_')+';return mobileSyncSaveRepair_');
let count=0,closed=false,writes=[];
const save=run(()=>{count++;return {row:7,sheet:{getRange:(r,c)=>({getDisplayValue:()=>closed?'已完成':'',setValues:v=>writes.push([c,v[0]]),setValue:v=>writes.push([c,[v]])})}}},{flush(){}});
assert(save({orderNo:'MR2026122901',content:'ok'}).ok);assert.equal(count,1);closed=true;assert.throws(()=>save({}),/已完成/);assert.equal(writes.length,3);
const slot=new Function('Utilities','MOBILE_SYNC_CONFIG','PropertiesService','mrGenerationReadyV2_',fn('mobileSyncGetCreateSlot_')+';return mobileSyncGetCreateSlot_')({formatDate:()=>'20261229'},{},{getScriptProperties:()=>({})},()=>true);
for(const ids of [[],['01'],['01','','03'],['02','01']]){
 let sh={getMaxRows:()=>10000,getLastRow:()=>ids.length+1,getParent:()=>({getSheetByName:()=>null}),getRange:(r,c,h)=>{assert.equal(h,ids.length);return {getDisplayValues:()=>ids.map(n=>[n?'MR20261229'+n:''])}}};
 assert.deepEqual(slot(sh),{row:ids.includes('')?3:ids.length+2,orderNo:'MR20261229'+['01','02','03'].find(n=>!ids.includes(n))})
}
function close(code,body){
 const grid={},sh={getRange:(r,c,h,w)=>({setValue:v=>grid[c]=v,setValues:([v])=>{assert.equal(w,v.length);v.forEach((x,i)=>grid[c+i]=x)}})};
 new Function('sh','body','const action="close",row=7,nextStatus="已完成",previousStatus="維修中",technician="T";'+cut(code,'sh.getRange(row,13).setNumberFormat("@").setValue(mobileSyncTimerWorkText_', '  mobileSyncAppendTrack_').split('\n').slice(1).join('\n'))(sh,body);return grid
}
for(let i=0;i<16;i++){let body={};['repairType','classification','content','note'].forEach((k,j)=>{if(i>>j&1)body[k]=k});assert.deepEqual(close(read('Webhook_V84_performance.gs'),body),close(s,body))}
console.log('list, save, guard, slots, 16 close cases PASS');
let active=0,peak=0,bytes=0;
const server=http.createServer(async(req,res)=>{peak=Math.max(peak,++active);for await(const buf of req)bytes+=buf.length;setTimeout(()=>{active--;const h=req.headers;res.end(JSON.stringify({ok:true,verified:true,draftId:h['x-mr-draft'],size:+h['x-mr-size'],mime:h['x-mr-mime'],sha256:h['x-mr-sha']}))},60)});
server.listen(0,'127.0.0.1',async()=>{try{
for(const [f,saveData] of [['orig',false],['repair-direct-upload.js',false],['repair-direct-upload.js',true]]){
 const win={navigator:{connection:{saveData}},repairFastIntakeV1:{hashFile:async()=> 'test'}};
 const take=new Function('window','FAST_API',`const MB=1048576,publicGuest=true,location={origin:'https://sianyu030.github.io'},qs=new URLSearchParams(),guestSecret='test',uuid=()=>crypto.randomUUID(),fastNewReady_=async()=>({ready:true,draft:true});`+cut(read(f),'const draftFilesV55=', 'window.repairDraftV55=')+'window.prepare=prepareDraftsV55;return takeDraftV55')(win,'http://127.0.0.1:'+server.address().port);
 peak=bytes=0;const files=Array.from({length:6},(_,i)=>new Blob([Buffer.alloc(1048576,i)],{type:i===2?'video/mp4':'image/jpeg'}));
 const t=performance.now();win.prepare(files);const receipts=await Promise.all(files.map(take));assert(receipts.every(Boolean));assert.equal(new Set(receipts).size,6);assert.equal(bytes,6291456);assert.equal(peak,saveData||f==='orig'?1:2);console.log(f,saveData,peak,bytes,Math.round(performance.now()-t))
}
}finally{server.close()}})
