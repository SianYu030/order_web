/* V58 shared interval calculations. No persistence, no guessed legacy times.
   All instants are epoch milliseconds or ISO 8601 with an explicit timezone.
   The authoritative server must supply verified event records. */
(function(root,factory){const v=factory();if(typeof module==='object'&&module.exports)module.exports=v;else root.RepairTimeV58=v;})(globalThis,function(){
 "use strict";
 const DAY=86400000,HOUR=3600000,OFFSET=8*HOUR;
 const must=(v,msg)=>{if(!v)throw Error(msg)};
 function instant(v){const n=typeof v==='number'?v:typeof v==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;must(Number.isSafeInteger(n),'INVALID_TIMESTAMP');return n}
 function range(a,b){a=instant(a);b=instant(b);must(b>=a,'INVALID_INTERVAL');return [a,b]}
 function merge(xs){const a=xs.map(x=>range(x[0],x[1])).filter(x=>x[1]>x[0]).sort((x,y)=>x[0]-y[0]||x[1]-y[1]),out=[];for(const x of a){const p=out[out.length-1];if(p&&x[0]<=p[1])p[1]=Math.max(p[1],x[1]);else out.push(x.slice())}return out}
 function clip(xs,a,b){[a,b]=range(a,b);return merge(xs).map(x=>[Math.max(x[0],a),Math.min(x[1],b)]).filter(x=>x[1]>x[0])}
 const sum=xs=>merge(xs).reduce((n,x)=>n+x[1]-x[0],0);
 function dayKey(t){return new Date(instant(t)+OFFSET).toISOString().slice(0,10)}
 function dayStart(t){return Math.floor((instant(t)+OFFSET)/DAY)*DAY-OFFSET}
 function monthBounds(month){must(/^\d{4}-(0[1-9]|1[0-2])$/.test(month),'INVALID_MONTH');const [y,m]=month.split('-').map(Number);return [Date.UTC(y,m-1,1)-OFFSET,Date.UTC(y,m,1)-OFFSET]}
 function scheduled(xs,schedule){must(typeof schedule==='function','SCHEDULE_REQUIRED');let total=0;for(const [a,b] of merge(xs)){for(let d=dayStart(a);d<b;d+=DAY){const slots=schedule(dayKey(d));must(Array.isArray(slots),'INVALID_SCHEDULE');const intervals=slots.map(x=>{must(Array.isArray(x)&&x.length===2&&Number.isFinite(x[0])&&Number.isFinite(x[1])&&x[0]>=0&&x[1]<=1440&&x[1]>=x[0],'INVALID_SHIFT');return [d+x[0]*60000,d+x[1]*60000]});total+=sum(clip(intervals,a,b))}}return total}
 const standardWork=()=>[[480,720],[780,1020]];
 function ledger(events,asOf){
   asOf=instant(asOf);must(Array.isArray(events)&&events.length,'EVENTS_REQUIRED');
   let last=-Infinity,created=false,status='待處理',work=null,down=null,wait=null,restored=false,closed=false;
   const workSegments=[],manualWork=[],downtime=[],waitSegments=[],seen=new Set();
   const endWork=t=>{if(work!==null){workSegments.push([work,t]);work=null}};
   const endWait=t=>{if(wait){waitSegments.push({kind:wait.kind,start:wait.at,end:t});wait=null}};
   const endDown=t=>{if(down){downtime.push({...down,end:t});down=null}};
   for(const e of events){must(e&&typeof e.id==='string'&&e.id.length&&!seen.has(e.id),'DUPLICATE_EVENT');seen.add(e.id);const t=instant(e.at);must(t>=last&&t<=asOf,'EVENT_TIME_ORDER');last=t;must(!closed,'ALREADY_CLOSED');
     if(e.kind==='report'){must(!created,'DUPLICATE_REPORT');created=true;must(['none','machine','line'].includes(e.impact),'INVALID_IMPACT');if(e.impact!=='none')down={start:t,impact:e.impact};continue}
     must(created,'REPORT_REQUIRED');
     switch(e.kind){
       case 'start':must(work===null,'ALREADY_RUNNING');endWait(t);work=t;status='處理中';restored=false;break;
       case 'pause':must(work!==null,'NOT_RUNNING');endWork(t);status='處理中';break;
       case 'manualDuration':must(work===null,'ALREADY_RUNNING');must(['待處理','處理中'].includes(status),'INVALID_MANUAL_STATUS');must(Number.isSafeInteger(e.minutes)&&e.minutes>=1&&e.minutes<=1440,'INVALID_MANUAL_DURATION');manualWork.push({at:t,ms:e.minutes*60000});if(status==='待處理')status='處理中';break;
       case 'waitParts':case 'outsource':case 'observe':
         must(status==='處理中'||(status==='外修'&&e.kind==='observe'),'INVALID_WAIT_TRANSITION');
         must(typeof e.detail==='string'&&e.detail.trim(),'FOLLOWUP_REQUIRED');endWork(t);endWait(t);wait={kind:e.kind,at:t};status={waitParts:'待料',outsource:'外修',observe:'待觀察'}[e.kind];restored=false;break;
       case 'stopMachine':must(!down&&['machine','line'].includes(e.impact),'INVALID_DOWNTIME_START');down={start:t,impact:e.impact};restored=false;if(status==='待結案')status='處理中';break;
       case 'restoreMachine':must(!!down,'NOT_STOPPED');endDown(t);break;
       case 'confirmRepair':must(['處理中','待觀察','外修'].includes(status)&&e.verified===true,'REPAIR_NOT_VERIFIED');must(status!=='外修'||e.outsourceCompleted===true,'OUTSOURCE_NOT_COMPLETE');endWork(t);endWait(t);endDown(t);status='待結案';restored=true;break;
       case 'close':must(status==='待結案'&&restored&&!down&&work===null&&e.fieldsVerified===true,'CLOSE_BLOCKED');closed=true;status='已完成';break;
       default:throw Error('UNKNOWN_EVENT');
     }
   }
   must(created,'REPORT_REQUIRED');
   const activeWork=work!==null,activeDown=!!down;
   if(work!==null)workSegments.push([work,asOf]);
   if(down)downtime.push({...down,end:asOf});
   if(wait)waitSegments.push({kind:wait.kind,start:wait.at,end:asOf});
   return {status,activeWork,activeDown,workSegments,manualWork,downtime,waitSegments};
 }
 function monthSummary(records,month,asOf,productionSchedule){
   const [start,end]=monthBounds(month),cut=Math.min(end,instant(asOf));must(cut>=start,'MONTH_IN_FUTURE');must(Array.isArray(records),'RECORDS_REQUIRED');
   const machines=new Map(),lines=new Map(),deptMap=new Map(),rows=[],unknown=[],recordIds=new Set();
   const add=(map,key,xs)=>map.set(key,[...(map.get(key)||[]),...xs]);
   const waitTotals={waitParts:0,outsource:0,observe:0};
   let workMs=0,deviceMs=0,productionMs=0,lineMs=0,unmappedLines=0;
   for(const r of records){must(typeof r.orderNo==='string'&&r.orderNo,'ORDER_REQUIRED');const identity=JSON.stringify([r.orderNo,r.epoch||'legacy']);must(!recordIds.has(identity),'DUPLICATE_ORDER_GENERATION');recordIds.add(identity);if(!r.verified||!r.events?.length){unknown.push(r.orderNo);continue}const events=r.events.filter(e=>instant(e.at)<=cut&&instant(e.at)<end);if(!events.length)continue;const l=ledger(events,cut);const works=clip(l.workSegments,start,cut),w=scheduled(works,standardWork)+l.manualWork.filter(x=>x.at>=start&&x.at<end&&x.at<=cut).reduce((n,x)=>n+x.ms,0);const d=clip(l.downtime.map(x=>[x.start,x.end]),start,cut),line=clip(l.downtime.filter(x=>x.impact==='line').map(x=>[x.start,x.end]),start,cut);
     const key=r.deviceId,lk=r.lineId;if(d.length)must(key,'DEVICE_ID_REQUIRED');if(line.length&&!lk)unmappedLines++;
     if(d.length)add(machines,key,d);if(line.length&&lk)add(lines,lk,line);
     const dep=String(r.dept||'未分類');if(!deptMap.has(dep))deptMap.set(dep,{workMs:0,devices:new Map(),lines:new Map(),unmappedLines:0});const de=deptMap.get(dep);de.workMs+=w;if(d.length)add(de.devices,key,d);if(line.length&&lk)add(de.lines,lk,line);if(line.length&&!lk)de.unmappedLines++;
     workMs+=w;const wt={waitParts:0,outsource:0,observe:0};for(const k of Object.keys(wt)){wt[k]=sum(clip(l.waitSegments.filter(x=>x.kind===k).map(x=>[x.start,x.end]),start,cut));waitTotals[k]+=wt[k]}
     if(w||d.length||line.length||Object.values(wt).some(Boolean)||(instant(events[0].at)>=start&&instant(events[0].at)<end)||l.activeWork||l.activeDown){const last=k=>events.filter(e=>e.kind===k).slice(-1)[0]?.at??null;rows.push({orderNo:r.orderNo,epoch:r.epoch||null,dept:dep,machineKey:r.machineKey||"",status:l.status,reportedAt:events[0].at,restoredAt:last("confirmRepair"),closedAt:last("close"),activeDown:l.activeDown,activeWork:l.activeWork,workMs:w,downtimeMs:sum(d),lineMs:sum(line),productionDowntimeMs:productionSchedule?scheduled(d,productionSchedule):null,productionLineMs:productionSchedule?scheduled(line,productionSchedule):null,waitMs:wt});}
   }
   for(const xs of machines.values()){deviceMs+=sum(xs);if(productionSchedule)productionMs+=scheduled(xs,productionSchedule)}
   let productionLineMs=0;for(const xs of lines.values()){lineMs+=sum(xs);if(productionSchedule)productionLineMs+=scheduled(xs,productionSchedule)}
   const departments=[...deptMap].map(([dept,x])=>({dept,workMs:x.workMs,downtimeMs:[...x.devices.values()].reduce((n,z)=>n+sum(z),0),productionDowntimeMs:productionSchedule?[...x.devices.values()].reduce((n,z)=>n+scheduled(z,productionSchedule),0):null,lineMs:x.unmappedLines?null:[...x.lines.values()].reduce((n,z)=>n+sum(z),0),productionLineMs:!productionSchedule||x.unmappedLines?null:[...x.lines.values()].reduce((n,z)=>n+scheduled(z,productionSchedule),0),unmappedLines:x.unmappedLines}));
   return {month,cutoff:cut,workMs,deviceMs,lineMs:unmappedLines?null:lineMs,unmappedLines,productionMs:productionSchedule?productionMs:null,productionLineMs:!productionSchedule||unmappedLines?null:productionLineMs,waitMs:waitTotals,departments,rows,unknown,complete:unknown.length===0};
 }
 return Object.freeze({instant,merge,clip,sum,dayKey,monthBounds,scheduled,standardWork,ledger,monthSummary});
});
