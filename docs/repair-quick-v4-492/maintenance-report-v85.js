/* 維修月報 1.0：使用既有 V9 正式工單讀取結果；不另開寫入 API、不新增假資料 */
(function(){
"use strict";
const SPECIAL="現場人員臨時需求以及特殊作業";
const DONE=new Set(["已完成","結案","已結案"]);
const CLOSED=new Set(["已刪除","已取消","作廢"]);
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Taipei"});
const monthNow=()=>today().slice(0,7);
const monthRx=/^20\d{2}-(?:0[1-9]|1[0-2])$/;
const colors=["#146bd2","#20a5df","#39a574","#f5a623","#9e72dd","#8d9aa9"];
const mrSvgIcon=(kind)=>{
 // Solid ascending bars, not a thin-stroke or text-glyph lookalike.
 if(kind==="bars")return '<svg class="mr-svg-icon mr-bars-solid" viewBox="0 0 24 24" fill="currentColor" stroke="none" focusable="false" aria-hidden="true"><rect x="1" y="13" width="6" height="9" rx="1.2"/><rect x="9" y="8" width="6" height="14" rx="1.2"/><rect x="17" y="2" width="6" height="20" rx="1.2"/></svg>';
 const shapes={
  wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.9 7.9l-7.4 7.4a2.1 2.1 0 0 1-3-3l7.4-7.4a6 6 0 0 1 7.9-7.9l-3.1 3.1z"/>',
  bars:'<path d="M4 20V13M10 20V8M16 20V4M22 20H2"/>',
  pie:'<path d="M12 3v9h9"/><path d="M20.5 15a9 9 0 1 1-11.5-11.5"/>',
  trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0V3Z"/><path d="M8 5H5v3a3 3 0 0 0 3 3m8-6h3v3a3 3 0 0 1-3 3M12 14v4m-4 3h8m-8-3h8"/>',
  trend:'<path d="m3 17 6-6 4 4 8-9M15 6h6v6"/>'
 };
 return '<svg class="mr-svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">'+(shapes[kind]||shapes.bars)+'</svg>';
};
const state={reportMode:"month",year:monthNow().slice(0,4),month:monthNow(),dept:"全部",machineCategory:"all",machine:"",machinePeriod:"all",machinePage:0,view:"auto",orderFilter:"all",orderPage:0,orders:[],syncedAt:0,error:"",loaded:false,expanded:{done:false,open:false,special:false},page:{done:0,open:0,special:0},busy:false,timeBusy:false,timeError:""};
let root=null,initialised=false,loader=null,timeSnapshotV58=null,timeRevisionV58=0,reportRevision=0,reportSession="";
function recordDate(order){
 const time=String(order.time||"");
 const m=time.match(/(20\d{2})[\/-](\d{1,2})[\/-](\d{1,2})/);
 if(m){const iso=m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");const d=new Date(iso+"T12:00:00Z");return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:"";}
 const no=String(order.no||"");
 if(/^MR20\d{8}$/.test(no)){
  const iso=no.slice(2,6)+"-"+no.slice(6,8)+"-"+no.slice(8,10);
  const d=new Date(iso+"T12:00:00Z");return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===iso?iso:"";
 }
 return "";
}
function orderMonth(o){return o._history&&monthRx.test(o.historyMonth||"")?o.historyMonth:recordDate(o).slice(0,7)}
function isDone(o){return DONE.has(String(o.status||"").trim())}
function isSpecial(o){return String(o.machine||"").trim()===SPECIAL}
function sameDept(o){return state.dept==="全部"||String(o.dept||"").trim()===state.dept}
function machineName(raw,dept){
 let n=String(raw||"").normalize("NFKC").trim().replace(/\s+/g,"");const d=String(dept||"").trim();
 if(d&&n.toUpperCase().startsWith(d.toUpperCase()))n=n.slice(d.length).replace(/^廠/,"");
 if(!n)return "";let m;
 if((m=n.match(/^(?:裁板機(330|380)|(330|380)裁板機)$/)))return (m[1]||m[2])+"裁板機";
 if((m=n.match(/^Nesting[_-]?(10|20)(?:號)?(?:機|X1&X2)?$/i)))return "Nesting"+m[1]+"號機";
 if(["E4","W8"].includes(d)){
  const numbered=n.replace(/\(聯機\)$/,"").replace(/\(聯機\)/,"").replace(/_0([1-4])$/,"$1號").replace(/(?:1號膠鍋)$/,"");
  m=numbered.match(/^(?:直線封邊機\(?([1-4])號(?:機)?\)?|封邊機([1-4])號機|([1-4])號(?:直邊|直線)?封邊機|南興直邊封邊機\(([1-4])號機\))$/);
  if(m)return "直線封邊機"+(m[1]||m[2]||m[3]||m[4])+"號";
 }
 if(d==="E3"){
  if(/^(?:南興)?(?:直邊|直線)封邊機$/.test(n))return "直線封邊機";
  if(/^(?:異型封邊機|異形封邊機(?:\(柯耐\))?)$/.test(n))return "異形封邊機(柯耐)";
  if(/^(?:門板鉸[鏈鍊]機|鉸[鏈鍊]孔加工機)$/.test(n))return "門板鉸鍊機";
  if(/^(?:鋁框門750鑽銑機|750[鑽銑][洗銑]機(?:\(鋁框區\))?|750數控鑽銑機)$/.test(n))return "750數控鑽銑機";
  if(/^(?:半自動手工封邊機2?\(洪業\))$/.test(n))return "半自動手工封邊機2(洪業)";
 }
 if((m=n.match(/^(?:六面鑽工作站|工作站|工作站單機|六面工作站)\(?([1-4])號(?:機)?\)?$/))&&["E4","W8"].includes(d))return "六面工作站"+m[1]+"號";
 if(/^(?:ABD側孔機|ABD鑽孔機)$/.test(n)&&["E4","W8"].includes(d))return "ABD鑽孔機";
 return n;
}
function deviceMasterMatch(dept,name){
 const d=String(dept||"").trim(),n=machineName(name,d);
 if(typeof MAINTENANCE_DEVICE_MASTER==="undefined"||!n)return null;
 const matches=MAINTENANCE_DEVICE_MASTER.filter(x=>x.dept===d&&[x.name,...(x.aliases||[])].some(v=>machineName(v,d)===n));
 const verified=matches.filter(x=>x.id);
 return verified.length===1?verified[0]:null;
}
function machineKey(dept,name){const d=String(dept||"").trim(),record=deviceMasterMatch(d,name);return record?"device:"+record.id:JSON.stringify([d,machineName(name,d)])}
const MACHINE_CATEGORIES=[["cut","裁板／開料"],["edge","封邊"],["drill","鑽孔／CNC"],["door","手工門板加工"],["aluminum","鋁框／五金加工"],["pack","組立／整修／包裝"],["handling","升降／搬運"],["utility","集塵／空壓／公用設備"],["other","其他設備"],["review","歷史待歸類"]];
function machineCategory(name,area,dept){
 const n=String(name||"").normalize("NFKC");
 if(/升降平台|拖板車|堆高機|機械手臂/.test(n))return "handling";
 if(/集塵|空壓|乾燥機|抽水機/.test(n))return "utility";
 if(dept==="空壓機室")return "utility";
 if(dept==="W8整修&組立")return "pack";
 if(area==="鋁框區"||dept==="E5")return "aluminum";
 if(area==="手工造型門板區")return "door";
 if(/裁板機|Nesting/i.test(n))return "cut";
 if(/封邊/.test(n))return "edge";
 if(/六面|工作站|ABD|CNC|鉸[鏈鍊]|鑽孔/i.test(n))return "drill";
 if(/打包|包膜|組立|整修/.test(n))return "pack";
 return "other";
}
function equipmentRank(x){
 const n=x.name;
 if(x.category==="cut"){if(/380裁板機/.test(n))return 1;if(/330裁板機/.test(n))return 2;if(/裁板機/.test(n))return 3;if(/Nesting/i.test(n))return 4;}
 if(x.category==="edge"){if(/^直線封邊機/.test(n))return 1;if(/軟成型/.test(n))return 2;if(/六面無縫/.test(n))return 3;if(/窄邊/.test(n))return 4;if(/斜背/.test(n))return 5;if(/異形/.test(n))return 6;if(/貝特/.test(n))return 7;if(/豪美/.test(n))return 8;if(/洪業/.test(n))return 9;}
 if(x.category==="drill"){if(/六面鑽單機/.test(n))return 1;if(/工作站/.test(n))return 2;if(/ABD/i.test(n))return 3;if(/CNC/i.test(n))return 4;if(/鉸[鏈鍊]/.test(n))return 5;}
 return 100;
}
let renderCatalogV924=null,renderScopeV924=false;
function currentMachines(){
 if(renderScopeV924&&renderCatalogV924)return renderCatalogV924;
 const map=new Map();
 if(typeof DATA!=="undefined")for(const [dept,entry] of Object.entries(DATA))for(const [area,group] of Object.entries(entry.areas||{}))for(const name of group){
  if(!name||name===SPECIAL)continue;
  const key=machineKey(dept,name),master=deviceMasterMatch(dept,name);
  if(!map.has(key)){const label=master?.name||String(name).trim();map.set(key,{key,dept,name:label,area,category:machineCategory(label,area,dept),deviceId:master?.id||"",count:0,current:true});}
 }
 if(renderScopeV924)renderCatalogV924=map;
 return map;
}
function reportMachine(o,catalog){
 const d=String(o.dept||"").trim(),key=machineKey(d,o.machine);
 return catalog.get(key)||{key:"review:"+d,dept:d,name:"待歸類歷史紀錄",category:"review",count:0,current:false};
}
function sameMachine(o){return !state.machine||(!isSpecial(o)&&reportMachine(o,currentMachines()).key===state.machine)}
function machineOptions(){
 const catalog=currentMachines(),map=new Map([...catalog].filter(([,x])=>sameDept({dept:x.dept})).map(([k,x])=>[k,{...x}]));
 for(const o of state.orders){
  if(!o||isSpecial(o)||CLOSED.has(String(o.status||"").trim())||!sameDept(o))continue;
  const entry=reportMachine(o,catalog),item=map.get(entry.key)||{...entry};item.count++;map.set(entry.key,item);
 }
 return [...map.values()].sort((a,b)=>a.dept.localeCompare(b.dept,"zh-Hant")||MACHINE_CATEGORIES.findIndex(x=>x[0]===a.category)-MACHINE_CATEGORIES.findIndex(x=>x[0]===b.category)||equipmentRank(a)-equipmentRank(b)||a.name.localeCompare(b.name,"zh-Hant",{numeric:true}));
}
function displayMachine(o){return currentMachines().get(machineKey(o.dept,o.machine))?.name||String(o.machine||"未明示").trim()||"未明示"}
function repairParts(o){const result=[],seen=new Set();
 for(const [label,raw] of [["維修內容",o.content],["備註",o.note]])for(const line of String(raw||"").split(/[\n\r；;。]+/).map(s=>s.trim()).filter(Boolean)){
 if(/更換|換新|換上|換掉|換下|換裝|替換|拆換|換料|備品|零件|料號|請購|待料|耗材/.test(line)&&!seen.has(line)){seen.add(line);result.push(label+"："+line);}}
 return result;
}
function machineHistory(){return state.machine?state.orders.filter(o=>!isSpecial(o)&&!CLOSED.has(String(o.status||"").trim())&&sameDept(o)&&sameMachine(o)&&(state.machinePeriod==="all"||orderMonth(o)===state.month)).sort((a,b)=>orderMonth(b).localeCompare(orderMonth(a))||recordDate(b).localeCompare(recordDate(a))||String(b.no).localeCompare(String(a.no))):[]}
function workHours(o){
 if(o._history)return typeof o.historyHours==="number"&&Number.isFinite(o.historyHours)&&o.historyHours>=0?o.historyHours:0;
 const s=String(o.work||"").trim();
 if(!s)return 0;
 let m=s.match(/(\d+)\s*時\s*(\d+)?\s*分?/);
 if(m)return Number(m[1])+Number(m[2]||0)/60;
 m=s.match(/^(\d+)\s*[:：]\s*(\d+)$/);
 if(m)return Number(m[1])+Number(m[2])/60;
 m=s.match(/(\d+(?:\.\d+)?)\s*(?:小時|hr|h)\b/i);
 if(m)return Number(m[1]);
 return 0;
}
function overdue(o){
 const d=recordDate(o);if(!d)return "—";
 const t=new Date(today()+"T12:00:00Z").getTime()-new Date(d+"T12:00:00Z").getTime();
 return Math.max(0,Math.floor(t/86400000))+" 天";
}
function dateShort(s){return s?s.slice(5).replace("-","/"):"—"}
function getScoped(){
 const active=state.orders.filter(o=>!CLOSED.has(String(o.status||"").trim())&&sameDept(o)&&sameMachine(o));
 const regular=active.filter(o=>!isSpecial(o));
 const monthly=regular.filter(o=>orderMonth(o)===state.month);
 const special=groupSpecialRows(active.filter(o=>isSpecial(o)&&orderMonth(o)===state.month));
 // Open orders are not limited by selected month, including prior years.
 const open=regular.filter(o=>!o._history&&!isDone(o)).sort((a,b)=>recordDate(a).localeCompare(recordDate(b))||String(a.no).localeCompare(String(b.no)));
 // Without a full dated completion timestamp, the completion group is by
 // report/ticket month, not an invented actual completion month.
 const done=monthly.filter(isDone).sort((a,b)=>recordDate(b).localeCompare(recordDate(a))||String(b.no).localeCompare(String(a.no)));
 return {regular,monthly,special,open,done};
}
function kpi(label,value,unit,cls,foot){
 return '<div class="mr-kpi '+cls+'"><span>'+esc(label)+'</span><strong>'+esc(value)+(unit?'<small> '+esc(unit)+'</small>':'')+'</strong>'+(foot?'<small>'+esc(foot)+'</small>':'')+'</div>';
}
function status(o){
 const s=String(o.status||"待處理").trim();
 const c=isDone(o)?"completed":/維修中|處理中|外修中/.test(s)?"active":/暫排|外包|待料|暫停/.test(s)?"paused":"pending";
 return '<span class="mr-flag '+c+'">'+esc(s)+'</span>';
}
function baseRows(items,type){
 return items.map((o,i)=>{
  const title=esc((type==="done"?o.content||o.issue:o.issue||o.content)||"未填寫");
  const date=dateShort(recordDate(o));
  if(type==="special"){
   return '<tr><td class="mr-cell">'+esc(o.no)+'</td><td>'+date+'</td><td>'+title+'</td><td>'+esc(o.person||"—")+'</td><td>'+esc(reportDept(o))+'</td><td>'+status(o)+'</td></tr>';
  }
  if(type==="open"){
   return '<tr><td class="mr-cell">'+esc(o.no)+'</td><td>'+date+'</td><td>'+esc(o.dept||"—")+'</td><td>'+esc(displayMachine(o))+'</td><td>'+status(o)+'</td><td>'+esc(overdue(o))+'</td></tr>';
  }
  return '<tr><td class="mr-cell">'+esc(o.no)+'</td><td>'+date+'</td><td>'+esc(o.dept||"—")+'</td><td>'+esc(displayMachine(o))+'</td><td>'+title+'</td><td>'+esc(o.technician||"—")+'</td><td>'+(o._history&&o.historyHours==null?'未登錄':workHours(o).toFixed(1))+'</td></tr>';
 }).join("");
}
function renderList(type,items,title){
 const cols=type==="special"?["MR 編號","報修日期","工作內容","申請人","廠區","處理狀態"]:
  type==="open"?["MR 編號","報修日期","廠區","機台設備","狀態","累計天數"]:
  ["MR 編號","報修日期","廠區","機台設備","維修內容","處理人","登錄工時"];
 const exp=state.expanded[type],total=items.length,perPage=20;
 const pages=Math.max(1,Math.ceil(total/perPage));state.page[type]=Math.min(state.page[type],pages-1);
 const start=exp?state.page[type]*perPage:0;
 const showing=items.slice(start,start+(exp?perPage:5));
 const note=type==="open"?"<div class='mr-data-note'>其他報修月份仍未結案的設備工單；本月工單請見上方明細。</div>":
   type==="done"?"<div class='mr-data-note'>依工單報修月份歸類；原始資料沒有完整結案日期時，不推定完成日期。</div>":"";
 const controls=total>5?'<button type="button" data-action="toggle" data-kind="'+type+'">'+(exp?"收合清單":"查看完整清單（共 "+total+" 筆）")+'</button>':"";
 const pager=exp&&pages>1?'<div class="mr-pager"><button type="button" data-action="prev" data-kind="'+type+'" '+(state.page[type]===0?"disabled":"")+'>上一頁</button><span>第 '+(state.page[type]+1)+'／'+pages+' 頁，共 '+total+' 筆</span><button type="button" data-action="next" data-kind="'+type+'" '+(state.page[type]+1===pages?"disabled":"")+'>下一頁</button></div>':"";
 return '<article class="mr-list '+type+'"><div class="mr-listhead"><h3>'+title+'</h3>'+controls+'</div>'+
   (type==="special"&&items.length?'<div class="mr-data-note" style="font-weight:700">廠別統計：'+esc(specialDeptSummary(items))+'</div>':"")+
   (items.length?'<div class="mr-tablescroll"><table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+baseRows(showing,type)+'</tbody></table></div>':'<div class="mr-empty">目前沒有符合條件的紀錄。</div>')+pager+note+'</article>';
}
function renderHistoryPending(items){
 return '<article class="mr-list open"><div class="mr-listhead"><h3>歷史狀態待核對（'+items.length+' 件）</h3></div><div class="mr-tablescroll"><table><thead><tr>'+["工單編號","報修日期","廠區","設備","原始狀態"].map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+items.map(o=>'<tr><td>'+esc(o.no)+'</td><td>'+esc(dateShort(recordDate(o)))+'</td><td>'+esc(o.dept||"未明示")+'</td><td>'+esc(o.machine||"未明示")+'</td><td>'+esc(o.status||"未登錄")+'</td></tr>').join("")+'</tbody></table></div><div class="mr-data-note">歷史封存狀態僅供查詢，不計入目前待修清單。</div></article>';
}
function countsBy(items,key){const x=new Map();items.forEach(o=>{const k=String(o[key]||"未分類").trim()||"未分類";x.set(k,(x.get(k)||0)+1)});return [...x].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"zh-Hant"))}
function panelBars(items){
 const map=new Map();["E3","E4","E5","W8","W8整修&組立","空壓機室"].forEach(d=>map.set(d,0));
 items.forEach(o=>{const d=String(o.dept||"").trim()||"未明示";map.set(d,(map.get(d)||0)+1)});
 const values=[...map].filter(([dept,n])=>n>0||["E3","E4","E5","W8"].includes(dept));
 const max=Math.max(1,...values.map(([,n])=>n));
 return values.map(([k,n])=>'<div class="mr-pair"><b>'+esc(k)+'</b><strong>'+n+' 件</strong></div><div class="mr-meter"><i style="width:'+(100*n/max).toFixed(1)+'%"></i></div>').join("")||'<div class="mr-empty">本月沒有設備報修。</div>';
}
function panelDonut(items){
 const all=countsBy(items,"type");
 const data=all.length>5?[...all.slice(0,5),["其他",all.slice(5).reduce((n,x)=>n+x[1],0)]]:all;
 const sum=items.length;
 if(!sum)return '<div class="mr-empty">本月沒有維修類型資料。</div>';
 let angle=0;
 const stops=data.map(([,n],i)=>{const start=angle;angle+=n/sum*100;return colors[i]+' '+start.toFixed(2)+'% '+angle.toFixed(2)+'%'}).join(",");
 const legend=data.map(([n,c],i)=>'<div><i style="background:'+colors[i]+'"></i>'+esc(n)+'　'+(c/sum*100).toFixed(1)+'%</div>').join("");
 return '<div class="mr-donut-row"><div class="mr-donut" style="background:conic-gradient('+stops+')"><div class="mr-donut-inner">'+sum+' 件</div></div><div class="mr-legend">'+legend+'</div></div>';
}
function reportDept(o){return String(o.dept||"").trim()||"未明示"}
function compareReportDept(a,b){return a.localeCompare(b,"zh-Hant",{numeric:true})}
function groupSpecialRows(items){return [...items].sort((a,b)=>compareReportDept(reportDept(a),reportDept(b)))}
function specialDeptCounts(items){const counts=new Map();items.forEach(o=>{const dept=reportDept(o);counts.set(dept,(counts.get(dept)||0)+1)});return [...counts].sort((a,b)=>compareReportDept(a[0],b[0]))}
function specialDeptSummary(items){return specialDeptCounts(items).map(([dept,count])=>dept+"："+count+" 件").join(" ｜ ")}
function rankMachinesByDept(items){
 const map=new Map();
 for(const o of items){const dept=reportDept(o),machine=displayMachine(o),key=JSON.stringify([dept,machine]);if(!map.has(key))map.set(key,{dept,machine,count:0});map.get(key).count++}
 return [...map.values()].sort((a,b)=>b.count-a.count||compareReportDept(a.dept,b.dept)||a.machine.localeCompare(b.machine,"zh-Hant",{numeric:true}));
}
function machineCountNote(data){
 if(!data.length)return "本月無設備報修";
 if(data.every(a=>a.count===data[0].count))return "共 "+data.length+" 台設備，每台 "+data[0].count+" 件";
 return "共 "+data.length+" 台設備，依報修件數排序";
}
function panelTop(items){
 const data=rankMachinesByDept(items);
 if(!data.length)return '<div class="mr-empty">本月沒有設備報修。</div>';
 const row=({dept,machine,count})=>'<div class="mr-pair"><span><b>'+esc(dept)+'</b> ｜ '+esc(machine)+'</span><strong>'+count+' 件</strong></div>';
 const remaining=data.slice(5);
 return '<div class="mr-muted" style="margin-bottom:6px">'+esc(machineCountNote(data))+'；同件數不分名次。</div>'+data.slice(0,5).map(row).join("")+(remaining.length?'<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:750;color:#145ca7">查看其餘 '+remaining.length+' 台設備</summary>'+remaining.map(row).join("")+'</details>':"");
}
function monthAdd(key,delta){const [y,m]=key.split("-").map(Number);const d=new Date(Date.UTC(y,m-1+delta,1));return d.toISOString().slice(0,7)}
function panelTrend(items){
 const months=Array.from({length:6},(_,i)=>monthAdd(state.month,i-5));
 const value=months.map(k=>items.filter(o=>orderMonth(o)===k).length);
 const max=Math.max(1,...value),w=320,h=118,left=23,right=297,top=28,bot=100;
 const pts=value.map((n,i)=>[left+(right-left)*i/5,bot-(bot-top)*n/max]);
 const grid=[0,.5,1].map(fr=>'<line x1="'+left+'" y1="'+(bot-(bot-top)*fr)+'" x2="'+right+'" y2="'+(bot-(bot-top)*fr)+'" stroke="#e3edf8"/>').join("");
 return '<svg class="mr-chart" viewBox="0 0 320 118" role="img" aria-label="最近六個月報修件數趨勢">'+grid+
  '<polyline fill="none" stroke="#1b77d3" stroke-width="3" stroke-linejoin="round" points="'+pts.map(p=>p.join(",")).join(" ")+'"/>'+
  pts.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="4" fill="#1475d8"/><text x="'+p[0]+'" y="'+(p[1]-9)+'" text-anchor="middle" font-size="12" fill="#1b4e89">'+value[i]+'</text>').join("")+'</svg>'+
  '<div class="mr-chart-labels">'+months.map(m=>'<span>'+Number(m.slice(5))+'月</span>').join("")+'</div>';
}
function renderMachineHistory(){
 const select=$("mrMachine"),category=$("mrMachineCategory"),period=$("mrMachinePeriod"),panel=$("mrMachineHistory"),choices=machineOptions();
 const categories=MACHINE_CATEGORIES.filter(([key])=>choices.some(x=>x.category===key));
 if(state.machineCategory!=="all"&&!categories.some(([key])=>key===state.machineCategory))state.machineCategory="all";
 const categoryOptions='<option value="all">全部設備類別</option>'+categories.map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join("");
 if(category.innerHTML!==categoryOptions)category.innerHTML=categoryOptions;category.value=state.machineCategory;
 const visible=choices.filter(x=>state.machineCategory==="all"?x.current:x.category===state.machineCategory);
 if(state.machine&&!visible.some(x=>x.key===state.machine)){state.machine="";state.machinePage=0;}
 const groups=new Map();
 for(const x of visible){const label=(state.dept==="全部"?(x.dept||"未明示")+"｜":"")+(MACHINE_CATEGORIES.find(c=>c[0]===x.category)?.[1]||"其他設備");if(!groups.has(label))groups.set(label,[]);groups.get(label).push(x);}
 const option=x=>'<option value="'+esc(x.key)+'">'+esc(x.name)+'</option>';
 const options='<option value="">全部機台</option>'+[...groups].map(([label,items])=>'<optgroup label="'+esc(label)+'">'+items.map(option).join("")+'</optgroup>').join("");
 if(select.innerHTML!==options)select.innerHTML=options;select.value=state.machine;period.value=state.machinePeriod;period.disabled=!state.machine;
 if(!state.machine){panel.hidden=true;panel.innerHTML="";return;}panel.hidden=false;
 const selected=choices.find(x=>x.key===state.machine),items=machineHistory(),done=items.filter(isDone).length,parts=items.filter(o=>repairParts(o).length).length,perPage=20,pages=Math.max(1,Math.ceil(items.length/perPage));
 state.machinePage=Math.min(state.machinePage,pages-1);
 const rows=items.slice(state.machinePage*perPage,(state.machinePage+1)*perPage).map(o=>{
  const related=repairParts(o),rawNote=String(o.note||"").trim(),hours=o._history?(o.historyHours==null?"未登錄":workHours(o).toFixed(2)+" 小時"):(String(o.work||"").trim()?workHours(o).toFixed(2)+" 小時":"未登錄");
  return '<tr><td class="mr-cell">'+esc(o.no)+'<small>'+esc(recordDate(o)||orderMonth(o))+'</small><small>'+esc(o.machine||"未明示")+'</small></td><td>'+status(o)+'<small>'+esc(o.type||"未分類")+'</small><small>'+esc(o.classification||"")+'</small></td><td class="mr-wrap">'+esc(o.issue||"未登錄")+'</td><td class="mr-wrap">'+esc(o.content||"未登錄")+'</td><td class="mr-wrap">'+(related.length?related.map(x=>'<div>'+esc(x)+'</div>').join(""):'<span class="mr-muted">未見明確零件文字</span>')+(rawNote?'<small class="mr-wrap">原始備註：'+esc(rawNote)+'</small>':'')+'</td><td>'+esc(o.technician||"未登錄")+'<small>'+esc(hours)+'</small></td></tr>';
 }).join("");
 panel.innerHTML='<div class="mr-listhead"><h3>'+esc((selected?.dept||"未明示")+"｜"+(selected?.name||"機台")+" 維修履歷")+'</h3><span class="mr-muted">'+esc(state.machinePeriod==="all"?"全部歷史月份":state.month)+'</span></div><div class="mr-machine-summary"><span>維修紀錄 <b>'+items.length+'</b> 件</span><span>已完成 <b>'+done+'</b> 件</span><span>含零件相關文字 <b>'+parts+'</b> 件</span></div>'+(items.length?'<div class="mr-tablescroll"><table class="mr-history-table"><thead><tr>'+["工單／日期","狀態／類型","故障描述","實際維修內容","更換零件／相關紀錄","處理人／工時"].map(x=>'<th>'+esc(x)+'</th>').join("")+'</tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="mr-empty">目前查詢範圍沒有該機台的維修紀錄。</div>')+(pages>1?'<div class="mr-pager"><button type="button" data-machine-page="-1" '+(state.machinePage===0?"disabled":"")+'>上一頁</button><span>第 '+(state.machinePage+1)+'／'+pages+' 頁，共 '+items.length+' 筆</span><button type="button" data-machine-page="1" '+(state.machinePage>=pages-1?"disabled":"")+'>下一頁</button></div>':'')+'<div class="mr-data-note">月報依上方月份統計，履歷預設顯示全部月份。零件欄摘錄維修內容與可取得的備註原文，可能包含請購、待更換或建議，非確認已更換清冊。同一廠區可確認的舊名稱已對應至現行設備；無法確認的資料集中在待歸類歷史紀錄，原始名稱保留於履歷明細。W8 舊 330 裁板機紀錄不自動併入 380；設備實體是否相同需另行確認。</div>';
}

const HIDDEN_REPORT_DEPTS=new Set(["W5","組立區"]);
function reportDepartments(){
 const result=new Set();
 if(typeof DATA!=="undefined")Object.keys(DATA).forEach(d=>result.add(d));
 for(const o of state.orders){const d=String(o.dept||"").trim();if(d)result.add(d)}
 return ["全部",...[...result].filter(d=>d!=="全部"&&!HIDDEN_REPORT_DEPTS.has(String(d).trim()))];
}
function refreshReportDepartments(){
 const box=$("mrDepts");if(!box)return;
 const depts=reportDepartments();
 if(HIDDEN_REPORT_DEPTS.has(String(state.dept).trim())){state.dept="全部";state.machineCategory="all";state.machine="";state.machinePage=0;state.page={done:0,open:0,special:0};}
 else if(state.dept!=="全部"&&!depts.includes(state.dept))depts.push(state.dept);
 const old=Array.from(box.querySelectorAll("button")).map(b=>b.dataset.dept);
 if(JSON.stringify(old)!==JSON.stringify(depts))box.innerHTML=depts.map(n=>'<button type="button" data-dept="'+esc(n)+'">'+esc(n)+'</button>').join("");
}
function reportHours(o){
 if(o._history&&o.historyHours==null||!o._history&&!String(o.work||"").trim())return "未登錄";
 return workHours(o).toFixed(1);
}

// V58: the same verified snapshot feeds web and export. The existing report
// remains untouched if the authoritative event store is not connected yet.
function timeModelV58(){
 const core=window.RepairTimeV58;
 if(!state.loaded||state.busy||state.error||!core||!timeSnapshotV58||timeSnapshotV58.month!==state.month)return {available:false,reason:state.timeBusy?"正在讀取本月正式計時資料，其他統計可先查看。":state.timeError?(state.timeError==="該月份尚無計時區段封存"?"該月份未建立正式停機區段封存；原工單登錄工時仍可查閱。":"本月計時資料未取得："+state.timeError+"。請按更新資料重試。"):"尚未取得正式停機／維修時間區段；不以報修到結案時間推算。"};
 try{
  const scope={month:state.month,dept:state.dept,machine:state.machine||""};
  const source=timeSnapshotV58;
  const matches=r=>(scope.dept==="全部"||r.dept===scope.dept)&&(!scope.machine||machineKey(r.dept,r.machineKey)===scope.machine);
  const specialKeys=new Set(state.orders.filter(isSpecial).map(o=>JSON.stringify([String(o.no),o.photoEpoch||null])));
  const isSpecialTime=r=>specialKeys.has(JSON.stringify([String(r.orderNo),r.epoch||null]))||String(r.machineKey||"").trim()===SPECIAL;
  const records=source.records.filter(r=>matches(r)&&!isSpecialTime(r)).map(r=>({...r,machineKey:machineKey(r.dept,r.machineKey)}));
  const tracked=new Set(records.map(r=>JSON.stringify([r.orderNo,r.epoch])));
  const missing=state.orders.filter(o=>!isSpecial(o)&&sameDept(o)&&sameMachine(o)&&!CLOSED.has(String(o.status||"").trim())&&(orderMonth(o)===scope.month||(!source.frozen&&!o._history&&!isDone(o)&&orderMonth(o)<scope.month))&&!tracked.has(JSON.stringify([o.no,o.photoEpoch||null])));
  for(const o of missing)records.push({orderNo:o.no,epoch:o.photoEpoch||null,dept:o.dept,machineKey:machineKey(o.dept,o.machine),verified:false});
  const snapshot={asOf:source.asOf,records,productionShifts:source.productionShifts};
  const asOf=core.instant(snapshot.asOf);
  const cutoff=core.monthBounds(scope.month)[1];
  if(asOf>Date.now()+60000)throw Error("統計截止時間無效");
  if(scope.month!==monthNow()&&asOf<cutoff)throw Error("歷史月份尚未取得完整封存截止時間");
  if(scope.dept!=="全部"&&snapshot.records.some(r=>r.dept!==scope.dept))throw Error("廠區範圍不符");
  if(scope.machine&&snapshot.records.some(r=>r.machineKey!==scope.machine))throw Error("設備範圍不符");
  // V70 fixed daily 08–12 / 13–17; no holiday or overtime calendar inferred.
  const schedule=core.standardWork;
  const x=core.monthSummary(snapshot.records,scope.month,asOf,schedule);
  return {available:true,summary:x,partial:!x.complete,frozen:source.frozen};
 }catch(e){return {available:false,reason:String(e?.message||"時間區段未確認")};}
}
function timeHoursV58(ms){if(!Number.isFinite(ms)||ms<0)return "未登錄";const n=Math.floor(ms/60000);return n<60?n+" 分":Math.floor(n/60)+" 時 "+String(n%60).padStart(2,"0")+" 分";}
function monthOrderTimesV58(m,monthly,special){
 const rows=m.available?m.summary.rows:[];
 const orderKey=o=>JSON.stringify([String(o.no),o.photoEpoch||null]);
 const rowKey=r=>JSON.stringify([r.orderNo,r.epoch||null]);
 const all=state.orders.filter(o=>sameDept(o)&&sameMachine(o)&&!CLOSED.has(String(o.status||"").trim()));
 const known=new Map(rows.map(r=>[rowKey(r),r]));
 const used=new Set();
 const date=v=>v==null?"未登錄":new Date(v).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
 const format=(o,r)=>{
  if(r)used.add(rowKey(r));
  const old=o&&reportHours(o)!=="未登錄"?timeHoursV58(Math.round(workHours(o)*60)*60000)+"（原登錄）":"未登錄";
  return {no:r?.orderNo||o.no,dept:r?.dept||reportDept(o),machine:o?displayMachine(o):r.machineKey||"未明示",status:o?.status||r?.status||"未登錄",content:o?.content||o?.issue||"未登錄",technician:o?.technician||"未登錄",currentMonth:!!o&&orderMonth(o)===state.month,work:r?timeHoursV58(r.workMs):old,down:r?timeHoursV58(r.productionDowntimeMs)+(r.activeDown&&!m.frozen?"（計時中）":""):"未登錄",report:r?date(r.reportedAt):String(o?.time||recordDate(o||{})||"未登錄"),restore:r?date(r.restoredAt):"未登錄",close:r?date(r.closedAt):String(o?.end||"未登錄"),verified:!!r};
 };
 const result=monthly.map(o=>{
  let r=known.get(orderKey(o));
  return format(o,r);
 });
 for(const r of rows)if(!used.has(rowKey(r))){
  const o=all.find(o=>orderKey(o)===rowKey(r));if(!o||!isSpecial(o))result.push(format(o,r));
 }
 return result.sort((a,b)=>b.no.localeCompare(a.no,"zh-Hant",{numeric:true}));
}
const MONTH_TIME_HEADERS_V58=["工單編號","廠區","機台／作業項目","狀態","維修工時","停機時間","報修時間","設備修復","維修結案"];
function monthOrderPanelV58(m,monthly,special){
 const rows=monthOrderTimesV58(m,monthly,special),inMonth=rows.filter(r=>r.currentMonth),cross=rows.filter(r=>!r.currentMonth);
 const done=inMonth.filter(r=>DONE.has(r.status)),pending=inMonth.filter(r=>!DONE.has(r.status));
 const tabs=[["all","全部",inMonth.length],["done","已完成",done.length],["pending","未完成",pending.length],["cross","跨月活動",cross.length]];
 const filtered=state.orderFilter==="done"?done:state.orderFilter==="pending"?pending:state.orderFilter==="cross"?cross:inMonth;
 const pages=Math.max(1,Math.ceil(filtered.length/20));state.orderPage=Math.max(0,Math.min(state.orderPage,pages-1));
 const headers=["工單編號","廠區","設備","狀態","維修內容／處理人","設備停機","維修工時","報修時間","設備修復","維修結案"];
 const td=(value,cls="")=>'<td class="'+cls+'">'+esc(value)+'</td>';
 const body=filtered.slice(state.orderPage*20,state.orderPage*20+20).map(r=>'<tr>'+td(r.no,"mr-cell")+td(r.dept)+td(r.machine)+'<td>'+status({status:r.status})+'</td><td>'+esc(r.content)+'<small class="mr-row-sub">'+esc(r.technician)+'</small></td>'+td(r.down,"mr-down-value")+td(r.work,"mr-work-value")+td(r.report)+td(r.restore)+td(r.close)+'</tr>').join("");
 return '<article class="mr-list mr-time-order-list"><div class="mr-listhead"><h3>設備維修工單明細</h3><div class="mr-order-tabs" role="group" aria-label="工單狀態">'+tabs.map(([key,label,count])=>'<button type="button" data-order-filter="'+key+'" aria-pressed="'+(state.orderFilter===key)+'" class="'+(state.orderFilter===key?"sel":"")+'">'+label+' '+count+'</button>').join("")+'</div></div>'+(filtered.length?'<div class="mr-tablescroll"><table class="mr-time-order-table mr-responsive-table"><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table></div>':'<div class="mr-empty">沒有符合條件的設備工單。</div>')+(pages>1?'<div class="mr-pager"><button type="button" data-order-page="-1" '+(state.orderPage===0?"disabled":"")+'>上一頁</button><span>第 '+(state.orderPage+1)+'／'+pages+' 頁</span><button type="button" data-order-page="1" '+(state.orderPage===pages-1?"disabled":"")+'>下一頁</button></div>':"")+'<div class="mr-data-note">依報修月份歸類；跨月活動獨立查看。原登錄為舊工單累計工時，非本月已核對區段。未登錄不視為 0。</div></article>';
}
// Original registered hours are distinct from interval-derived hours.
 // Never invent missing intervals or add registered hours to event totals.
 function originalWorkV72_(monthly){
  let minutes=0,known=0;
  for(const o of monthly){
   let n=null;
   if(o._history){if(typeof o.historyHours==="number"&&Number.isFinite(o.historyHours)&&o.historyHours>=0)n=o.historyHours*60;}
   else{
    const v=String(o.work||"").trim();
    let a=/^(\d+)\s*時\s*(\d+)\s*分(?:\s*(\d+)\s*秒)?$/.exec(v)||/^(\d+)\s*[:：]\s*(\d+)$/.exec(v);
    if(a&&+a[2]<60&&(!a[3]||+a[3]<60))n=+a[1]*60 + +a[2]+(+a[3]||0)/60;
    else {a=/^(\d+(?:\.\d+)?)\s*(?:小時|hr|h)$/i.exec(v);if(a)n=+a[1]*60;}
   }
   if(n!==null&&Number.isFinite(n)&&n>=0){minutes+=n;known++;}
  }
  return {known,missing:monthly.length-known,ms:known?Math.round(minutes*60000):null};
 }
 function reportTimeCardsV72_(m,monthly){
  const old=originalWorkV72_(monthly),verified=m.available&&!m.partial&&Number.isFinite(m.summary.workMs);
  const historicalMissing=state.timeError==="該月份尚無計時區段封存";
  const work=verified?["實際維修工時",timeValue(m,"workMs"),"所選月份已確認區段"]:
   old.known?["登錄維修工時",timeHoursV58(old.ms),"原工單｜"+old.known+" 筆有工時"+(old.missing?"，"+old.missing+" 筆未登錄":"")+"；依報修月份"] :
   ["實際維修工時",m.available?timeValue(m,"workMs"):state.timeBusy?"讀取中":historicalMissing?"未登錄":"未取得",m.available?"僅已確認時間區段":m.reason||"尚無原工單工時"];
  const down=["設備停機時間",m.available?timeValue(m,"productionMs"):state.timeBusy?"讀取中":historicalMissing?"未登錄":"未取得",
   m.available?(m.partial?"每日上班 8 小時｜部分合計，"+m.summary.unknown.length+" 筆不完整":"每日上班 8 小時｜已確認區段"):historicalMissing?"缺少停機區段，不推算為零":m.reason||"等待正式停機區段"];
  return {work,down};
 }
 function timeValue(m,key){
 if(!m.available)return state.timeBusy?"讀取中":"未取得";
 const s=m.summary;
 if(s.unknown.length>0&&!s.rows.length)return "未登錄";
 return timeHoursV58(key.startsWith("wait.")?s.waitMs[key.slice(5)]:s[key]);
}
function timePanelV58(m){
 if(!m.available)return '<div class="mr-panel mr-time-panel"><h3>停機與維修時間分析</h3><p class="mr-muted">'+esc(m.reason)+'</p></div>';
 const s=m.summary,foot="停機／停線依每日 08:00–12:00、13:00–17:00 計算；等待時間為連續經過時間。"+(m.frozen?"月底固定封存。":"")+ (m.partial?"僅統計已確認區段，另有 "+s.unknown.length+" 筆資料不完整。":"依正式時間紀錄，跨月拆分。")+(s.unmappedLines?" "+s.unmappedLines+" 筆停線缺少產線對照，合計暫不顯示。":"");
 const rows=[["生產時段產線停線","productionLineMs"],["故障至復機經過時間（設備去重）","deviceMs"],["待料時間","wait.waitParts"],["外修等待","wait.outsource"],["待觀察時間","wait.observe"]];
 return '<div class="mr-panel mr-time-panel"><h3>停機影響與等待時間</h3><p class="mr-muted">'+esc(foot)+'</p><div class="mr-kpis mr-secondary-kpis">'+rows.map(([k,v])=>kpi(k,timeValue(m,v),"",k.includes("停")?"red":"purple","")).join("")+'</div><details><summary>各廠區時間明細</summary><div style="overflow-x:auto"><table><thead><tr><th>廠區</th><th>停機時間</th><th>停線時間</th><th>維修工時</th></tr></thead><tbody>'+s.departments.map(r=>'<tr>'+[r.dept,timeHoursV58(r.productionDowntimeMs),timeHoursV58(r.productionLineMs),timeHoursV58(r.workMs)].map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details><details><summary>工單時間明細</summary><div style="overflow-x:auto"><table><thead><tr><th>工單</th><th>廠區</th><th>停機</th><th>停線</th><th>維修</th><th>待料</th><th>外修</th><th>待觀察</th></tr></thead><tbody>'+s.rows.map(r=>'<tr>'+[r.orderNo,r.dept,timeHoursV58(r.productionDowntimeMs),timeHoursV58(r.productionLineMs),timeHoursV58(r.workMs),timeHoursV58(r.waitMs.waitParts),timeHoursV58(r.waitMs.outsource),timeHoursV58(r.waitMs.observe)].map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div></details></div>';
}
function timeSectionsV58(m){
 if(!m.available)return [];
 const s=m.summary,desc="停機／停線：每日 08:00–12:00、13:00–17:00；等待時間為連續時間。"+(m.partial?"僅已確認區段；另有 "+s.unknown.length+" 筆資料不完整。":"按月切分；設備與產線各自去重。");
 return [{shortTitle:"停機及維修工時",headers:["廠區","設備停機","產線停線","實際維修"],rows:s.departments.map(r=>[r.dept,timeHoursV58(r.productionDowntimeMs),timeHoursV58(r.productionLineMs),timeHoursV58(r.workMs)]),ratios:[.28,.24,.24,.24],color:"#145ca7",note:desc+" 合計：停機 "+timeValue(m,"productionMs")+"；停線 "+timeValue(m,"productionLineMs")+"；故障至復機經過時間 "+timeValue(m,"deviceMs")+"；維修 "+timeValue(m,"workMs")},
 {shortTitle:"工單時間區段明細",headers:["工單","廠區","停機","停線","維修","待料","外修","觀察"],rows:s.rows.map(r=>[r.orderNo,r.dept,timeHoursV58(r.productionDowntimeMs),timeHoursV58(r.productionLineMs),timeHoursV58(r.workMs),timeHoursV58(r.waitMs.waitParts),timeHoursV58(r.waitMs.outsource),timeHoursV58(r.waitMs.observe)]),ratios:[.20,.10,.116,.116,.116,.116,.116,.12],color:"#145ca7",note:desc}];
}

function buildPptModel(){
 const {regular,monthly,special,open,done}=getScoped();
 const historyPending=monthly.filter(o=>o._history&&!isDone(o));
 const total=monthly.length,rate=total?(done.length/total*100).toFixed(1)+"%":"不適用";
 const stop=monthly.filter(o=>String(o.stop||"").trim()==="是").length,unknown=monthly.filter(o=>reportHours(o)==="未登錄").length;
 const machine=state.machine?machineOptions().find(x=>x.key===state.machine):null;
 const month=state.month.slice(0,4)+"年"+Number(state.month.slice(5))+"月",dept=state.dept==="全部"?"全部廠區":state.dept;
 const scope=dept+(machine?" ｜ "+machine.name:"");
 const fileName=(month+"_設備維修月報_"+dept+(machine?"_"+machine.name:"")).replace(/[\\/:*?"<>|]/g,"_");
 const selected=state.dept==="全部"?reportDepartments().filter(d=>d!=="全部"):[state.dept];
 const map=new Map(selected.map(d=>[d,0]));
 monthly.forEach(o=>{const d=reportDept(o);map.set(d,(map.get(d)||0)+1)});
 const depts=[...map].sort((a,b)=>compareReportDept(a[0],b[0]));
 const allTypes=countsBy(monthly,"type"),types=allTypes.length>5?[...allTypes.slice(0,5),["其他",allTypes.slice(5).reduce((n,x)=>n+x[1],0)]]:allTypes;
 const trend=Array.from({length:6},(_,i)=>monthAdd(state.month,i-5)).map(k=>[Number(k.slice(5))+"月",regular.filter(o=>orderMonth(o)===k).length]);
 const exportTime=timeModelV58(),cards=reportTimeCardsV72_(exportTime,monthly);
 const kpis=[["報修總數",total+" 件","所選月份"],["已完成",done.length+" 件","依報修月份"],["本月未完成",total-done.length+" 件","依報修月份"],["通報停機",stop+" 件","報修時勾選"],cards.work,["完成率",rate,"所選月份工單"],["特殊作業",special.length+" 件","另列統計"],cards.down];
 const section=(shortTitle,headers,rows,ratios,color,note)=>({shortTitle,headers,rows,ratios,color,note});
 const sections=[
 section("已完成工單",["工單編號","報修日期","廠區","機台設備","維修內容","處理人","工時(h)"],done.map(o=>[o.no,recordDate(o)||orderMonth(o),reportDept(o),displayMachine(o),o.content||o.issue,o.technician,reportHours(o)]),[.15,.12,.075,.16,.295,.10,.10],"#25815b","依工單報修月份歸類；未登錄工時不推定為零，維修工時非停機時數。"),
 section("未完成工單",["工單編號","報修日期","廠區","機台設備","異常描述","狀態","天數"],open.map(o=>[o.no,recordDate(o),reportDept(o),displayMachine(o),o.issue||o.content,o.status||"待處理",overdue(o)]),[.15,.12,.08,.18,.27,.11,.09],"#b36a19","跨月份、跨年度未結工單均納入。"),
 section("現場人員臨時需求以及特殊作業",["工單編號","報修日期","廠區","工作內容","申請人","處理狀態"],special.map(o=>[o.no,recordDate(o)||orderMonth(o),reportDept(o),o.content||o.issue,o.person,o.status||"待處理"]),[.15,.12,.08,.41,.12,.12],"#986014","特殊作業不併入設備維修 KPI。廠別統計："+specialDeptSummary(special))
 ];
 if(historyPending.length)sections.push(section("歷史狀態待核對",["工單編號","報修日期","廠區","設備","原始狀態"],historyPending.map(o=>[o.no,recordDate(o)||orderMonth(o),reportDept(o),o.machine,o.status]),[.17,.15,.12,.36,.20],"#b36a19","封存狀態待核對，不計入目前未結工單。"));
 if(machine)sections.push(section("設備維修履歷",["工單／日期","原始設備","狀態／類型","故障描述","實際維修內容","零件／備註","處理人／工時"],machineHistory().map(o=>[o.no+"\n"+(recordDate(o)||orderMonth(o)),o.machine,(o.status||"未登錄")+"\n"+(o.type||"未分類"),o.issue,o.content,[...repairParts(o),o.note||""].filter(Boolean).join("\n"),(o.technician||"未登錄")+"\n"+(reportHours(o)==="未登錄"?"工時未登錄":reportHours(o)+" 小時")]),[.15,.14,.12,.16,.18,.15,.10],"#145ca7","履歷範圍："+(state.machinePeriod==="all"?"全部歷史月份":month)+"；零件為原始文字摘錄，非確認更換清冊。"));
 if(depts.length>7)sections.push(section("各廠區報修件數完整統計",["廠別","報修件數"],depts,[.7,.3],"#145ca7","總覽圖表將較後面的廠別合併為其他廠區合計；本頁列出各廠別實際件數。"));
 const tm=timeModelV58();
 const timeRows=monthOrderTimesV58(tm,monthly,special);
 const timeDetail=(title,rows)=>section(title,["工單編號","廠區","機台設備","狀態","維修內容／處理人","停機時間","維修工時","報修時間","設備修復","維修結案"],rows.map(r=>[r.no,r.dept,r.machine,r.status,r.content+"\n"+r.technician,r.down,r.work,r.report,r.restore,r.close]),[.12,.05,.11,.07,.22,.08,.08,.09,.09,.09],"#145ca7","依報修月份歸類。原登錄為舊工單累計值；未登錄不視為零。");
 sections.push(timeDetail("本月設備維修工單完整明細",timeRows.filter(r=>r.currentMonth)));
 if(timeRows.some(r=>!r.currentMonth))sections.push(timeDetail("跨月活動工單明細",timeRows.filter(r=>!r.currentMonth)));
 sections.push(...timeSectionsV58(tm));
 const machineCounts=rankMachinesByDept(monthly);
 if(machineCounts.length>5)sections.push(section("各設備報修件數",["廠區","設備","報修件數"],machineCounts.map(a=>[a.dept,a.machine,a.count+" 件"]),[.18,.64,.18],"#145ca7",machineCountNote(machineCounts)+"；同件數不分名次。"));

 return {title:month+" 設備維修月報",scope,fileName,stamp:new Date(state.syncedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"}),kpis,depts,types,top:machineCounts.slice(0,5),topTotal:machineCounts.length,topNote:machineCountNote(machineCounts),trend,specialSummary:specialDeptSummary(special),sections};
}
let pptExporting=false;
async function exportPpt(format="pptx"){
 if(pptExporting)return;
 const button=$(format==="png"?"mrExportPng":"mrExportPpt"),buttons=[$("mrExportPpt"),$("mrExportPng")].filter(Boolean);
 pptExporting=true;
 buttons.forEach(b=>b.disabled=true);if(button)button.textContent="匯出中…";
 try{
  const token=typeof v10AuthToken_==="function"?v10AuthToken_():"";
  if(!token)throw Error("請先重新登入維修工作台");
  if(!state.loaded||state.busy||state.timeBusy||state.error)throw Error("請先完成最新月報資料同步，再匯出 PPT。");
  if(!window.maintenancePpt)throw Error("PPT 匯出模組未載入，請重新整理");
  await window.maintenancePpt.open(buildPptModel(),()=>typeof v10AuthToken_==="function"&&v10AuthToken_()===token,format);
 }catch(e){alert(e.message||"無法產生 PPT")}
 finally{
  pptExporting=false;
  if(button)button.textContent=format==="png"?"匯出 PNG（4K）":"匯出 PPT";buttons.forEach(b=>b.disabled=!state.loaded||state.busy||state.timeBusy||!!state.error);
 }
}
function render(){
 const outer=renderScopeV924;
 if(!outer){renderScopeV924=true;renderCatalogV924=null;}
 try{return renderBodyV924();}finally{if(!outer){renderScopeV924=false;renderCatalogV924=null;}}
}
function renderBodyV924(){
 if(!root||!$("mrAnnual")||!$("mrMonthlyBody"))return;
 $("mrAnnual").hidden=state.reportMode!=="year";$("mrMonthlyBody").hidden=state.reportMode==="year";root.querySelectorAll("[data-report-period]").forEach(b=>{b.classList.toggle("sel",b.dataset.reportPeriod===state.reportMode);b.setAttribute("aria-pressed",String(b.dataset.reportPeriod===state.reportMode))});
 if(state.reportMode==="year"){renderAnnualV85();return;}
 refreshReportDepartments();
 renderMachineHistory();
 ["mrExportPpt","mrExportPng"].forEach(id=>{if($(id))$(id).disabled=pptExporting||!state.loaded||state.busy||state.timeBusy||!!state.error;});
 $("mrReload").disabled=false; $("mrReload").textContent=state.busy?"取消同步":"↻ 更新資料";
 if(!state.loaded){
  const notice=$("mrFetchStatus");
  $("mrKpis").innerHTML='<div class="mr-panel" style="grid-column:1/-1"><h3>尚未取得正式統計</h3><p class="mr-muted">工單與歷史封存核對完成後先顯示件數與明細，計時資料獨立載入。未取得的資料不顯示為 0。</p></div>';
  $("mrPanels").innerHTML="";$("mrLists").innerHTML="";$("mrMachineHistory").hidden=true;
  notice.className=state.busy?"mr-notice":"mr-notice alert";
  notice.textContent=state.busy?(state.loadStage||"正在更新月報…"):state.error?"目前無法完整讀取月報："+state.error+"。未取得的統計不顯示為 0。":"尚未確認最新正式工單，請按「更新資料」。";
  $("mrMonth").value=state.month;
  $("mrDepts").querySelectorAll("button").forEach(b=>{const selected=b.dataset.dept===state.dept;b.classList.toggle("sel",selected);b.setAttribute("aria-pressed",selected)});
  return;
 }
 const {regular,monthly,special,open,done}=getScoped();
 const historyPending=monthly.filter(o=>o._history&&!isDone(o));
 const pending=monthly.length-done.length;
 const stop=monthly.filter(o=>String(o.stop||"").trim()==="是").length;
 const total=monthly.length,rate=total?(done.length/total*100).toFixed(1):null;
 const tm=timeModelV58(),cards=reportTimeCardsV72_(tm,monthly);
 $("mrKpis").innerHTML=kpi("設備報修",total,"件","blue","所選月份")+
  kpi("已完成",done.length,"件","green","所選月份")+
  kpi("本月未完成",pending,"件","orange","其他月份未結 "+open.filter(o=>orderMonth(o)!==state.month).length+" 件")+
  kpi("完成率",rate===null?"不適用":rate,rate===null?"":"%","teal","依所選月份報修")+
  kpi("通報停機",stop,"件","red","報修時勾選，非停機時數")+
  kpi(cards.work[0],cards.work[1],"","purple",cards.work[2])+
  kpi(cards.down[0],cards.down[1],"","red",cards.down[2])+
  kpi("特殊作業",special.length,"件","special","未完成 "+special.filter(o=>!isDone(o)).length+" 件");
 $("mrPanels").innerHTML='<div class="mr-panel"><h3>' + mrSvgIcon("bars") + '各廠區報修件數</h3>'+panelBars(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("pie") + '維修類型占比</h3>'+panelDonut(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("trophy") + '各設備報修件數</h3>'+panelTop(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("trend") + '近六個月報修趨勢</h3>'+panelTrend(regular)+'</div>'+timePanelV58(tm);
 const otherOpen=open.filter(o=>orderMonth(o)!==state.month);
 $("mrLists").innerHTML=monthOrderPanelV58(tm,monthly,special)+(otherOpen.length?renderList("open",otherOpen,'其他月份未結設備工單（'+otherOpen.length+' 件）'):"")+
  renderList("special",special,'▣ '+esc(SPECIAL)+'（本月共 '+special.length+' 件）')+(historyPending.length?renderHistoryPending(historyPending):"");
 const notice=$("mrFetchStatus");
 if(state.busy){notice.className="mr-notice";notice.textContent=(state.loadStage||"正在更新月報…")+" 下方為上次已核對資料。";}
 else if(state.error){
  notice.className="mr-notice alert";
  notice.textContent="目前無法完整讀取月報："+state.error+"。下方如有資料，是先前快取，不代表即時統計。";
 }else if(state.loaded){
  notice.className=state.timeError?"mr-notice alert":"mr-notice";notice.textContent="工單資料已更新｜"+new Date(state.syncedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"})+(state.timeBusy?"｜本月計時資料讀取中":state.timeError?"｜計時資料未取得，請按更新資料重試":"｜設備報修與特殊作業分開統計。");
 }else{notice.className="mr-notice alert";notice.textContent="尚未確認最新正式工單，請按「更新資料」。";}
 applyReportTableLabels();
 $("mrMonth").value=state.month;
 $("mrDepts").querySelectorAll("button").forEach(b=>{const selected=b.dataset.dept===state.dept;b.classList.toggle("sel",selected);b.setAttribute("aria-pressed",selected)});
}
function applyReportTableLabels(){
 root.querySelectorAll("table").forEach(t=>{const headers=[...t.querySelectorAll("thead th")].map(th=>th.textContent.trim());if(!headers.length)return;t.classList.add("mr-responsive-table");t.querySelectorAll("tbody tr").forEach(tr=>[...tr.cells].forEach((cell,i)=>{if(headers[i])cell.dataset.label=headers[i]}));});
}
function applyReportView(mode){state.view=["auto","desktop","mobile"].includes(mode)?mode:"auto";root.dataset.view=state.view;root.querySelectorAll("[data-report-view]").forEach(b=>{const selected=b.dataset.reportView===state.view;b.classList.toggle("sel",selected);b.setAttribute("aria-pressed",String(selected))});try{localStorage.setItem("maintenanceReportView",state.view)}catch(_){} }
function annualRecordMatchV86(r){
 if(state.machineCategory==="all"&&!state.machine)return true;
 const o=state.orders.find(o=>o.no===r.orderNo&&(o.photoEpoch||null)===(r.epoch||null));
 if(o)return annualMatchV86(o);
 const catalog=currentMachines(),key=catalog.has(r.machineKey)?r.machineKey:machineKey(r.dept,r.machineKey),entry=catalog.get(key);
 return (!state.machine||state.machine===key)&&(state.machineCategory==="all"||(entry?.category||machineCategory(r.machineKey,"",r.dept))===state.machineCategory);
}
function annualMatchV86(o){return (state.machineCategory==="all"&& !state.machine)||(!isSpecial(o)&&(state.machineCategory==="all"||machineCategory(o.machine,"",o.dept)===state.machineCategory)&&(!state.machine||machineKey(o.dept,o.machine)===state.machine));}
function annualModelV85(orders,year,dept,match){
 const rows=orders.filter(o=>!CLOSED.has(String(o.status||"").trim())&&orderMonth(o).slice(0,4)===year&&(dept==="全部"||String(o.dept||"").trim()===dept)&&match(o));
 const regular=rows.filter(o=>!isSpecial(o)),special=rows.filter(isSpecial),done=regular.filter(isDone);
 return {regular,special,done,trend:Array.from({length:12},(_,i)=>regular.filter(o=>orderMonth(o)===year+"-"+String(i+1).padStart(2,"0")).length)};
}

let annualRunV85=0,annualDataV85=null,annualPageV85=0,annualExportV85=false;
function annualTimeV85(){
 const a=annualDataV85;
 if(!a||a.year!==state.year||a.token!==reportToken()||a.revision!==reportRevision)return null;
 return a;
}
async function loadAnnualTimeV85(){
 const token=reportToken(),year=state.year,revision=reportRevision,run=++annualRunV85;
 if(!token||!state.loaded||state.error||state.busy)return;
 const valid=()=>run===annualRunV85&&revision===reportRevision&&year===state.year&&state.reportMode==="year"&&reportToken()===token;
 const previous=annualTimeV85();
 const a=annualDataV85={year,token,revision,busy:true,months:(previous?.months||[]).filter(x=>x.snap&&x.month<monthNow()&&x.snap.frozen)};
 const core=window.RepairTimeV58;
 const current=timeSnapshotV58;
 if(core&&current&&current.month===monthNow()&&current.month.slice(0,4)===year&&reportSession===token){
  const asOf=core.instant(current.asOf);
  if(Number.isFinite(asOf)&&asOf<=Date.now()+60000&&!a.months.some(x=>x.month===current.month))a.months.push({month:current.month,snap:current,asOf});
 }
 render();
 try{
 const pending=[];
 for(let i=1;i<=12;i++){
  const month=year+"-"+String(i).padStart(2,"0");if(month>monthNow())break;
  if(!a.months.some(x=>x.month===month))pending.push(month);
 }
 pending.reverse();
 async function worker(){
  while(valid()&&pending.length){
   const month=pending.shift();
   try{
    if(!core)throw Error("計時模組未載入");
    let snap;try{snap=await loadTimeSnapshotV58(token,month,valid)}catch(e){reportGuard(token,valid);if(!/無法連線|逾時|分段讀取不完整/.test(String(e?.message||e)))throw e;snap=await loadTimeSnapshotV58(token,month,valid)}
    reportGuard(token,valid);
    const asOf=core.instant(snap.asOf);
    if(!Number.isFinite(asOf)||asOf>Date.now()+60000||(month<monthNow()&&(!snap.frozen||asOf<core.monthBounds(month)[1])))throw Error("封存截止未確認");
    a.months.push({month,snap,asOf});
   }catch(e){if(!valid())return;a.months.push({month,error:String(e.message||e)});}
   a.months.sort((a,b)=>a.month.localeCompare(b.month));
   if(valid())render();
  }
 }
 await Promise.all([worker(),worker()]);
 }finally{a.busy=false;if(valid())render();}
}
function annualTimeModelV85(m){
 const a=annualTimeV85(),core=window.RepairTimeV58,months=[],byOrder=new Map();
 const special=new Set(state.orders.filter(isSpecial).map(o=>JSON.stringify([o.no,o.photoEpoch||null])));
 for(const x of a?.months||[]){
  if(x.error){months.push({month:x.month,error:x.error});continue;}
  try{
   const records=x.snap.records.filter(r=>(state.dept==="全部"||r.dept===state.dept)&&annualRecordMatchV86(r)&&!special.has(JSON.stringify([r.orderNo,r.epoch||null]))&&String(r.machineKey||"").trim()!==SPECIAL).map(r=>({...r,machineKey:machineKey(r.dept,r.machineKey)}));
   const keys=new Set(records.map(r=>JSON.stringify([r.orderNo,r.epoch||null])));
   for(const o of state.orders.filter(o=>annualMatchV86(o)&&!isSpecial(o)&&(state.dept==="全部"||o.dept===state.dept)&&!CLOSED.has(String(o.status||"").trim())&&(orderMonth(o)===x.month||(!x.snap.frozen&&!o._history&&!isDone(o)&&orderMonth(o)<x.month))))if(!keys.has(JSON.stringify([o.no,o.photoEpoch||null])))records.push({orderNo:o.no,epoch:o.photoEpoch||null,dept:o.dept,machineKey:machineKey(o.dept,o.machine),verified:false});
   const summary=core.monthSummary(records,x.month,x.asOf,core.standardWork);
   months.push({month:x.month,summary});
   for(const row of summary.rows){const key=JSON.stringify([row.orderNo,row.epoch||null]);const v=byOrder.get(key)||{work:0,down:0,workKnown:0,downKnown:0};if(Number.isFinite(row.workMs)){v.work+=row.workMs;v.workKnown++;}if(Number.isFinite(row.productionDowntimeMs)){v.down+=row.productionDowntimeMs;v.downKnown++;}byOrder.set(key,v);}
  }catch(e){months.push({month:x.month,error:String(e.message||e)});}
 }
 const hasKnown=x=>!!x.summary&&(x.summary.complete||x.summary.rows.length>0);
 const sum=key=>{const known=months.filter(x=>hasKnown(x)&&Number.isFinite(x.summary[key]));return known.length?timeHoursV58(known.reduce((n,x)=>n+x.summary[key],0)):"未取得";};
 const old=originalWorkV72_(m.regular);
 const expected=state.year===monthNow().slice(0,4)?Number(monthNow().slice(5)):12;
 const complete=months.length===expected&&months.every(x=>x.summary?.complete);
 const received=months.filter(x=>x.summary).length,failed=months.filter(x=>x.error).length; const note=a?.busy?"同步中："+months.length+"/"+expected+" 月已處理":!a?"等待同步":complete?"完整區段":received?"部分資料："+received+"/"+expected+" 月取得，非全年合計":"計時資料未取得；"+failed+" 月讀取失敗";
 const unified=originalWorkV72_(m.regular);const annualWork=unified.known?timeHoursV58(unified.ms):"未登錄";const annualAverage=unified.known?timeHoursV58(Math.round(unified.ms/unified.known)):"未登錄";const annualWorkNote="依報修年度原工單登錄："+unified.known+"/"+m.regular.length+" 筆；未與部分計時相加";
 const rows=[...m.regular,...m.special].sort((a,b)=>orderMonth(b).localeCompare(orderMonth(a))||String(b.no).localeCompare(String(a.no))).map(o=>{const v=byOrder.get(JSON.stringify([o.no,o.photoEpoch||null]));return [o.no,orderMonth(o),reportDept(o),displayMachine(o),o.status||"未登錄",o.content||o.issue||"",o.technician||"未登錄",v?.downKnown?timeHoursV58(v.down):"未取得",v?.workKnown?timeHoursV58(v.work):"未取得",reportHours(o)];});
 return {annualWork,annualAverage,annualWorkNote,a,months,rows,note,received,expected,failed,complete,work:sum("workMs"),down:sum("productionMs"),old:old.known?timeHoursV58(old.ms):"未登錄",line:sum("productionLineMs"),device:sum("deviceMs"),wait:Object.fromEntries(["waitParts","outsource","observe"].map(k=>{const known=months.filter(x=>hasKnown(x)&&Number.isFinite(x.summary.waitMs?.[k]));return [k,known.length?timeHoursV58(known.reduce((n,x)=>n+x.summary.waitMs[k],0)):"未取得"]})),oldNote:old.known+" 筆已登錄，"+old.missing+" 筆未登錄；特殊作業 "+m.special.length+" 件另列"};
}
const annualHeadersV85=["工單","報修月份","廠區","設備","狀態","維修內容","處理人","已取得停機","已取得維修","原登錄工時(h)"];
let annualExpandedV87=false;
function annualDetailsV85(m,t){
 const pages=Math.max(1,Math.ceil(t.rows.length/20));annualPageV85=Math.max(0,Math.min(annualPageV85,pages-1));
 const table=(headers,rows)=>'<div class="mr-tablescroll"><table><thead><tr>'+headers.map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 const pending=!t.a||t.a.busy;const show=v=>v==="未取得"&&pending?"讀取中…":v;const hint=pending?"同步中，尚非全年合計":t.complete?"已取得完整區段":"依已取得資料統計";return '<div class="mr-panel"><h3>② 生產影響與維修效率</h3><div class="mr-notice" role="status">'+esc(t.note)+'</div><div class="mr-kpis">'+kpi("設備停機時間",show(t.down),"","red",hint)+kpi("產線停線時間",show(t.line),"","red",hint)+kpi("年度維修工時",t.annualWork,"","purple",t.annualWorkNote)+kpi("平均每件維修工時",t.annualAverage,"","purple","依有效登錄工單計算")+'</div><details><summary style="cursor:pointer;padding:8px">復機與等待時間明細</summary><p>已驗證區段維修工時：'+esc(show(t.work))+'｜故障至復機：'+esc(show(t.device))+'｜待料：'+esc(show(t.wait.waitParts))+'｜外修：'+esc(show(t.wait.outsource))+'｜待觀察：'+esc(show(t.wait.observe))+'</p></details><p>原登錄工時與實際計時不可相加；MTTR 尚未具備完整故障修復紀錄。</p></div><details class="mr-panel"><summary style="cursor:pointer;font-weight:700">年度計時資料與完整性</summary><button class="mr-reload" style="margin-left:0" type="button" id="mrAnnualTime" '+(t.a?.busy?"disabled":"")+'>'+(t.a?.busy?"讀取中…":"讀取年度計時")+'</button>'+table(["月份","設備停機","實際維修","資料狀態"],Array.from({length:12},(_,i)=>{const month=state.year+"-"+String(i+1).padStart(2,"0");return t.months.find(x=>x.month===month)||{month,error:month>monthNow()?"尚未到期":t.a?.busy?"讀取中":"未取得"};}).map(x=>[x.month,x.summary&&(x.summary.complete||x.summary.rows.length)?timeHoursV58(x.summary.productionMs):"未取得",x.summary&&(x.summary.complete||x.summary.rows.length)?timeHoursV58(x.summary.workMs):"未取得",x.error||(x.summary.complete?"完整":"部分區段") ]))+'</details><details class="mr-list" id="mrAnnualAppendix" '+(annualExpandedV87?"open":"")+'><summary style="cursor:pointer;font-weight:700;padding:12px">年度完整工單明細（'+t.rows.length+' 件）</summary>'+table(annualHeadersV85,t.rows.slice(annualPageV85*20,annualPageV85*20+20))+'<div class="mr-pager"><button id="mrAnnualPrev" '+(annualPageV85===0?"disabled":"")+'>上一頁</button><span>'+ (annualPageV85+1)+' / '+pages+'</span><button id="mrAnnualNext" '+(annualPageV85>=pages-1?"disabled":"")+'>下一頁</button></div><p>計時按年度內已取得區段統計，原登錄工時另列，不重複加總。</p></details>';
}
async function exportAnnualV85(format){
 if(annualExportV85){alert("正在產生報告，請稍候");return;}
 if(!state.loaded||state.error||state.busy){alert("工單資料尚未完成同步");return;}
 const token=reportToken(),revision=reportRevision;if(!token){alert("請重新登入維修工作台");return;}
 annualExportV85=true;const buttons=[$("mrAnnualPpt"),$("mrAnnualPng")].filter(Boolean);const labels=buttons.map(b=>b.textContent);buttons.forEach(b=>{b.disabled=true;b.textContent="產生報告中…"});
 try{
 const m=annualModelV85(state.orders,state.year,state.dept,annualMatchV86),t=annualTimeModelV85(m),n=m.regular.length;
 const sections=[{shortTitle:"年度完整工單明細",headers:annualHeadersV85,rows:t.rows,ratios:[.12,.09,.06,.12,.07,.19,.08,.09,.09,.09],color:"#145ca7",note:t.note+"；原登錄工時另列。"}, {shortTitle:"年度計時資料",headers:["月份","停機","維修","狀態"],rows:Array.from({length:12},(_,i)=>{const month=state.year+"-"+String(i+1).padStart(2,"0");return t.months.find(x=>x.month===month)||{month,error:month>monthNow()?"尚未到期":t.a?.busy?"讀取中":"未取得"};}).map(x=>[x.month,x.summary&&(x.summary.complete||x.summary.rows.length)?timeHoursV58(x.summary.productionMs):"未取得",x.summary&&(x.summary.complete||x.summary.rows.length)?timeHoursV58(x.summary.workMs):"未取得",x.error||(x.summary.complete?"完整":"部分區段")]),ratios:[.2,.2,.2,.4],color:"#145ca7",note:t.note}];
 const appendixSections=sections.splice(0);for(const [shortTitle,headers,rows] of annualAnalysisV86(m,t).sections)sections.push({shortTitle,headers,rows,ratios:headers.map(()=>1/headers.length),color:"#145ca7",note:"依報修年度及目前工單狀態；原登錄工時非實際計時。"});
 if(format==="pptx"){
 const all=sections.slice();sections.length=0;
 const pick=(prefix)=>all.find(x=>x.shortTitle.startsWith(prefix));
 const dept=pick("廠區年度比較");if(dept)sections.push({...dept,rows:dept.rows.slice(0,12),note:dept.note+"；完整資料請至網站查詢。"});
 const ranks=["設備停機時間排行","設備維修工時排行"].flatMap((p,i)=>(pick(p)?.rows||[]).slice(0,5).map(r=>[i?"維修工時":"設備停機",...r]));
 sections.push({shortTitle:"重點設備時間排行",headers:["指標","廠區","設備","時間","有效區段"],rows:ranks.length?ranks:[["計時資料未取得","","","",""]],ratios:[.18,.12,.36,.19,.15],color:"#145ca7",note:t.note+"；各指標前五名。"});
 const pending=pick("目前未完成工單");sections.push({...pending,shortTitle:"年度改善追蹤",rows:pending?.rows.length?pending.rows.slice(0,5):[["無未完成工單","","",""]],note:"目前未完成 "+(n-m.done.length)+" 件；最多列五件，完整清單請至網站查詢。"});
 }else sections.push(...appendixSections);
 const top=rankMachinesByDept(m.regular);
 const model={paper:"A4",title:state.year+"年 設備維修年報",scope:state.dept,fileName:state.year+"_設備維修年報_"+state.dept,stamp:new Date(state.syncedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"}),kpis:[["報修總數",n+" 件","依報修年度"],["已完成",m.done.length+" 件","目前狀態"],["未完成",(n-m.done.length)+" 件","目前狀態"],["完成率",n?(100*m.done.length/n).toFixed(1)+"%":"不適用","依報修年度"],["已取得停機",t.down,t.note],["年度維修工時",t.annualWork,t.annualWorkNote],["產線停線",t.line,t.note],["平均每件維修工時",t.annualAverage,"依有效登錄工單"]],depts:countsBy(m.regular,"dept"),types:countsBy(m.regular,"type"),top:top.slice(0,5),topTotal:top.length,topNote:machineCountNote(top).replace("本月","本年度"),trend:m.trend.map((v,i)=>[(i+1)+"月",v]),specialSummary:specialDeptSummary(m.special),sections};
 if(!window.maintenancePpt)throw Error("匯出模組未載入");await window.maintenancePpt.open(model,()=>reportToken()===token&&reportRevision===revision,format);}catch(e){alert(e.message||"匯出失敗");}finally{annualExportV85=false;buttons.forEach((b,i)=>{b.disabled=false;b.textContent=labels[i]});}
}

function annualAnalysisV86(m,t){
 const table=(headers,rows)=>'<div class="mr-tablescroll"><table><thead><tr>'+headers.map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 const prior=annualModelV85(state.orders,String(Number(state.year)-1),state.dept,annualMatchV86), cutoff=state.year===monthNow().slice(0,4)?Number(monthNow().slice(5))-1:12;
 const ranks=new Map();for(const x of t.months)for(const row of x.summary?.rows||[]){const key=JSON.stringify([row.dept,row.machineKey]);const v=ranks.get(key)||{dept:row.dept||"未登錄",machine:row.machineKey||"未登錄",down:0,work:0,dn:0,wn:0};if(Number.isFinite(row.productionDowntimeMs)){v.down+=row.productionDowntimeMs;v.dn++}if(Number.isFinite(row.workMs)){v.work+=row.workMs;v.wn++}ranks.set(key,v)}
 const ranking=(key,known)=>[...ranks.values()].filter(v=>v[known]).sort((a,b)=>b[key]-a[key]).slice(0,10).map(v=>[v.dept,v.machine,timeHoursV58(v[key]),v[known]]);
 const sections=[
 ["去年同期比較（已結束月份；歷史涵蓋未確認）",["期間","今年報修","去年報修"],[[ "1至"+cutoff+"月",m.trend.slice(0,cutoff).reduce((a,b)=>a+b,0),prior.regular.length?prior.trend.slice(0,cutoff).reduce((a,b)=>a+b,0):"未取得或無工單"]]],
 ["設備停機時間排行（已取得區段）",["廠區","設備識別","停機","有效區段"],ranking("down","dn")],
 ["設備維修工時排行（已取得區段）",["廠區","設備識別","工時","有效區段"],ranking("work","wn")],
 ["全年月份統計",["月份","報修件數","目前已完成","目前未完成","計時狀態"],m.trend.map((n,i)=>{const month=state.year+"-"+String(i+1).padStart(2,"0"),d=m.done.filter(o=>orderMonth(o)===month).length,x=t.months.find(x=>x.month===month);return [month,month>monthNow()?"尚未到期":n,month>monthNow()?"—":d,month>monthNow()?"—":n-d,x?.summary?(x.summary.complete?"完整":"部分"):month>monthNow()?"尚未到期":"未取得"]})],
 ["廠區年度比較",["廠區","報修","目前已完成","原登錄工時"],countsBy(m.regular,"dept").map(([d,n])=>{const rows=m.regular.filter(o=>reportDept(o)===d),w=originalWorkV72_(rows);return [d,n,rows.filter(isDone).length,w.known?timeHoursV58(w.ms)+"（"+w.known+"/"+n+"筆）":"未登錄"]})],
 ["維修分類統計",["分類","件數"],countsBy(m.regular,"classification")],
 ["設備維修次數排行",["廠區","設備","維修件數"],rankMachinesByDept(m.regular).map(x=>[x.dept,x.machine,x.count])],
 ["機修人員工單統計",["處理人","件數"],countsBy(m.regular,"technician")],
 ["目前未完成工單",["工單","廠區","設備","狀態"],m.regular.filter(o=>!isDone(o)).map(o=>[o.no,reportDept(o),displayMachine(o),o.status||"未登錄"])]
 ];
 const groups=[["③ 年度趨勢與同期比較",[0,3]],["④ 各廠區績效",[4,7]],["⑤ 重點設備與異常分析",[1,2,6,5]],["⑥ 年度改善與未完成追蹤",[8]]];return {sections,html:groups.map(([title,ids])=>'<div class="mr-panel"><h3>'+esc(title)+'</h3>'+ids.map(i=>{const [name,h,r]=sections[i];return '<details '+([0,4,1,8].includes(i)?"open":"")+' style="margin:8px 0"><summary style="cursor:pointer;font-weight:700;padding:8px">'+esc(name)+'</summary>'+table(h,r.slice(0,i===6?10:r.length))+'</details>'}).join("")+(ids.includes(8)?'<p>改善優先：核對停機排行、追蹤未完成工單、確認重複異常原因後安排保養及備品。此為管理建議，非已確認根因。</p>':"")+'</div>').join("")};
}
function renderAnnualV85(){
 const el=$("mrAnnual"),years=Array.from(new Set([monthNow().slice(0,4),state.year,...state.orders.map(o=>orderMonth(o).slice(0,4)).filter(y=>/^20\d{2}$/.test(y))])).sort().reverse();
 const m=annualModelV85(state.orders,state.year,state.dept,annualMatchV86);
 el.innerHTML='<div class="mr-control"><label>年度</label><select id="mrYear" style="font:inherit;padding:10px;border:1px solid #ccd9e5;border-radius:8px;background:white;color:#203d50">'+years.map(y=>'<option '+(y===state.year?'selected':'')+'>'+esc(y)+'</option>').join("")+'</select><label>廠區</label><div class="mr-dept">'+reportDepartments().map(d=>'<button type="button" data-year-dept="'+esc(d)+'" class="'+(d===state.dept?'sel':'')+'">'+esc(d)+'</button>').join("")+'</div><button type="button" class="mr-reload" id="mrYearReload">'+(state.busy?'取消同步':'↻ 更新資料')+'</button></div><div class="mr-notice">'+esc(state.busy?'正在同步資料…':state.error?'資料未確認：'+state.error:!state.loaded?'尚未取得正式資料':'依報修月份歸類；年度計時按已取得區段統計。')+'</div>';
 if(state.loaded&&!state.error&&!state.busy){
 const n=m.regular.length;
 el.insertAdjacentHTML("beforeend",'<div class="mr-kpis">'+kpi("年度設備維修",n,"件","blue","依報修年度")+kpi("已完成",m.done.length,"件","green","目前狀態")+kpi("未完成",n-m.done.length,"件","orange","目前狀態")+kpi("完成率",n?(100*m.done.length/n).toFixed(1):"不適用",n?"%":"","teal","依報修年度")+kpi("通報停機",m.regular.filter(o=>String(o.stop||"").trim()==="是").length,"件","red","非停機時數")+kpi("特殊作業",m.special.length,"件","special","另列統計")+'</div><div class="mr-panel"><h3>③ 年度報修趨勢</h3><div style="display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:4px;align-items:end;height:160px">'+m.trend.map((v,i)=>'<div style="text-align:center;font-size:11px"><strong>'+v+'</strong><div style="background:#1763a6;border-radius:4px 4px 0 0;height:'+Math.round(110*v/Math.max(1,...m.trend))+'px"></div>'+(i+1)+'月</div>').join("")+'</div><p>零件數僅代表已取得工單；歷史涵蓋尚待確認。</p></div><style>#mrAnnual .mr-annual-grid{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,3fr) minmax(0,4fr);gap:10px;width:100%;align-items:stretch}#mrAnnual .mr-annual-grid>.mr-panel{min-width:0;overflow-wrap:anywhere} @media(max-width:900px){#mrAnnual .mr-annual-grid{grid-template-columns:minmax(0,1fr)}} </style><div class="mr-panels mr-annual-grid"><div class="mr-panel"><h3>各廠區維修件數</h3>'+panelBars(m.regular)+'</div><div class="mr-panel"><h3>維修類型</h3>'+panelDonut(m.regular)+'</div><div class="mr-panel"><h3>設備維修件數</h3>'+panelTop(m.regular).replaceAll("本月","本年度")+'</div></div>');
 }
 if(state.loaded&&!state.error&&!state.busy){const t=annualTimeModelV85(m);el.querySelector(".mr-control").insertAdjacentHTML("beforeend",'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="mr-reload" style="background:#214e72;margin-left:0" id="mrAnnualPpt" '+(annualExportV85?"disabled":"")+'>匯出 PPT</button><button class="mr-reload" style="background:#21684e;margin-left:0" id="mrAnnualPng" '+(annualExportV85?"disabled":"")+'>匯出 PNG（4K）</button></div>');el.insertAdjacentHTML("beforeend",annualDetailsV85(m,t));const appendix=$("mrAnnualAppendix");appendix.insertAdjacentHTML("beforebegin",annualAnalysisV86(m,t).html);appendix.ontoggle=()=>{annualExpandedV87=appendix.open};$("mrAnnualTime").onclick=loadAnnualTimeV85;$("mrAnnualPrev").onclick=()=>{annualPageV85--;render()};$("mrAnnualNext").onclick=()=>{annualPageV85++;render()};$("mrAnnualPpt").onclick=()=>exportAnnualV85("pptx");$("mrAnnualPng").onclick=()=>exportAnnualV85("png");}
 const choices=new Map();for(const o of state.orders){if(isSpecial(o)||orderMonth(o).slice(0,4)!==state.year||(state.dept!=="全部"&&o.dept!==state.dept))continue;if(state.machineCategory!=="all"&&machineCategory(o.machine,"",o.dept)!==state.machineCategory)continue;choices.set(machineKey(o.dept,o.machine),reportDept(o)+"｜"+displayMachine(o));}
 el.querySelector(".mr-control").insertAdjacentHTML("beforeend",'<div class="mr-machine-control"><label>類別</label><select id="mrAnnualCategory"><option value="all">全部設備類別</option>'+MACHINE_CATEGORIES.map(([k,v])=>'<option value="'+esc(k)+'" '+(state.machineCategory===k?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select><label>機台</label><select id="mrAnnualMachine"><option value="">全部機台</option>'+[...choices].map(([k,v])=>'<option value="'+esc(k)+'" '+(state.machine===k?"selected":"")+'>'+esc(v)+'</option>').join("")+'</select></div>');
 $("mrAnnualCategory").onchange=e=>{state.machineCategory=e.target.value;state.machine="";annualPageV85=0;render()};$("mrAnnualMachine").onchange=e=>{state.machine=e.target.value;annualPageV85=0;render()};
 $("mrYear").onchange=e=>{annualRunV85++;annualDataV85=null;annualPageV85=0;state.year=e.target.value;state.machine="";state.machineCategory="all";render()};el.querySelectorAll("[data-year-dept]").forEach(b=>b.onclick=()=>{annualPageV85=0;state.dept=b.dataset.yearDept;state.machine="";state.machineCategory="all";render()});$("mrYearReload").onclick=()=>state.busy?cancelReportReloadV71_():reload();
 if(state.loaded&&!state.error&&!state.busy&&!annualTimeV85()){const year=state.year,rev=reportRevision;Promise.resolve().then(()=>{if(state.reportMode==="year"&&state.year===year&&reportRevision===rev&&!annualTimeV85()&&state.loaded&&!state.error&&!state.busy&&reportToken())loadAnnualTimeV85();});}
}
function make(){
 if(initialised)return;
 root=$("monthlyReportRoot");if(!root)return;
 root.innerHTML='<div class="mr-title"><div><h2>' + mrSvgIcon("wrench") + '維修報告</h2><p>設備維修統計與'+esc(SPECIAL)+'</p></div><div class="mr-view-switch" role="group" aria-label="顯示模式"><button type="button" data-report-view="auto">自動</button><button type="button" data-report-view="desktop">電腦版</button><button type="button" data-report-view="mobile">手機版</button></div></div>'+
 '<div class="mr-dept" style="margin:8px 0" role="group" aria-label="報告期間"><button type="button" data-report-period="month">維修月報</button><button type="button" data-report-period="year">維修年報</button></div><div id="mrAnnual" hidden></div><div id="mrMonthlyBody">'+
 '<div class="mr-control"><label for="mrMonth">月份</label><div class="mr-month"><button type="button" id="mrMonthPrev" aria-label="上一個月" title="上一個月"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button><input id="mrMonth" type="month"><button type="button" id="mrMonthNext" aria-label="下一個月" title="下一個月"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button></div><label>廠區</label><div id="mrDepts" class="mr-dept">'+["全部","E3","E4","E5","W8","W8整修&組立","空壓機室"].map(n=>'<button type="button" data-dept="'+esc(n)+'">'+esc(n)+'</button>').join("")+'</div><button class="mr-reload" type="button" id="mrReload">↻ 更新資料</button><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="mr-reload" type="button" id="mrExportPpt" disabled style="background:#214e72;margin-left:0">匯出 PPT</button><button class="mr-reload" type="button" id="mrExportPng" disabled style="background:#21684e;border-color:#21684e;margin-left:0">匯出 PNG（4K）</button></div><div class="mr-machine-control"><label for="mrMachineCategory">類別</label><select id="mrMachineCategory"><option value="all">全部設備類別</option></select><label for="mrMachine">機台</label><select id="mrMachine"><option value="">全部機台</option></select><label for="mrMachinePeriod">履歷範圍</label><select id="mrMachinePeriod"><option value="all">全部歷史月份</option><option value="month">所選月份</option></select></div></div>'+
 '<div class="mr-notice" id="mrFetchStatus">正在準備月報資料…</div><div class="mr-kpis" id="mrKpis"></div><div class="mr-panels" id="mrPanels"></div><article class="mr-list mr-machine-history" id="mrMachineHistory" hidden></article><div class="mr-lists" id="mrLists"></div></div>';
 root.querySelectorAll("[data-report-period]").forEach(b=>b.onclick=()=>{if(state.reportMode!==b.dataset.reportPeriod){annualRunV85++;if(annualDataV85?.busy)annualDataV85=null;}state.reportMode=b.dataset.reportPeriod;render()});
 let savedView="auto";try{savedView=localStorage.getItem("maintenanceReportView")||"auto"}catch(_){};applyReportView(savedView);root.querySelectorAll("[data-report-view]").forEach(b=>b.onclick=()=>applyReportView(b.dataset.reportView));
 $("mrMonthPrev").onclick=()=>{state.month=monthAdd(state.month,-1);state.machinePage=0;state.page={done:0,open:0,special:0};void refreshTimeV58()};
 $("mrMonthNext").onclick=()=>{state.month=monthAdd(state.month,1);state.machinePage=0;state.page={done:0,open:0,special:0};void refreshTimeV58()};
 $("mrMonth").onchange=e=>{if(monthRx.test(e.target.value)){state.month=e.target.value;state.machinePage=0;state.page={done:0,open:0,special:0};void refreshTimeV58()}};
 $("mrDepts").onclick=e=>{const btn=e.target.closest("button[data-dept]");if(btn){state.dept=btn.dataset.dept;state.machineCategory="all";state.machine="";state.machinePage=0;state.page={done:0,open:0,special:0};render()}};
 $("mrMachineCategory").onchange=e=>{state.machineCategory=e.target.value;state.machine="";state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMachine").onchange=e=>{state.machine=e.target.value;state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMachinePeriod").onchange=e=>{state.machinePeriod=e.target.value==="month"?"month":"all";state.machinePage=0;render()};
 $("mrMachineHistory").addEventListener("click",e=>{const b=e.target.closest("button[data-machine-page]");if(!b)return;state.machinePage=Math.max(0,state.machinePage+Number(b.dataset.machinePage));render()});
 $("mrReload").onclick=()=>state.busy?cancelReportReloadV71_():reload();
 $("mrExportPpt").onclick=()=>exportPpt("pptx");
 $("mrExportPng").onclick=()=>exportPpt("png");
 $("mrLists").addEventListener("click",e=>{
  const filter=e.target.closest("button[data-order-filter]");if(filter){state.orderFilter=filter.dataset.orderFilter;state.orderPage=0;render();return;}
  const page=e.target.closest("button[data-order-page]");if(page){state.orderPage+=Number(page.dataset.orderPage);render();return;}
  const btn=e.target.closest("button[data-action]");if(!btn)return;
  const kind=btn.dataset.kind,action=btn.dataset.action;
  if(!["done","open","special"].includes(kind))return;
  if(action==="toggle"){state.expanded[kind]=!state.expanded[kind];state.page[kind]=0}
  else if(action==="next")state.page[kind]++;
  else if(action==="prev")state.page[kind]=Math.max(0,state.page[kind]-1);
  render();
 });
 initialised=true;render();
}
function mergeReportOrders(live,history){
 const map=new Map();
 for(const o of history)if(o&&/^(?:MR20\d{8}|[A-Za-z]\d{6,14})$/.test(String(o.no||""))&&monthRx.test(o.historyMonth||""))map.set(o.no,{...o,_history:true});
 for(const o of live)map.set(o.no,{...o,_history:false});
 return [...map.values()];
}
// Independent, bounded report reads; no writes to work orders.
function reportToken(){return typeof v10AuthToken_==="function"?v10AuthToken_():"";}
function reportGuard(token,valid){if(!valid()||reportToken()!==token)throw Error("查詢已取消或登入已變更");}
function reportDeadline(p,ms,message){
 let timer;return Promise.race([Promise.resolve(p),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer));
}
async function prepareReportRequest(action,requestId,token,extra,valid,deadline){
 reportGuard(token,valid);
 const ac=new AbortController(),ms=Math.min(8000,Math.max(1,deadline-Date.now()));
 try{await reportDeadline(fetch(SYNC_API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},signal:ac.signal,body:JSON.stringify({action,requestId,sessionToken:token,...extra})}),ms,"資料準備請求逾時");}finally{ac.abort()}
 reportGuard(token,valid);
}
async function readReportPart(action,params,token,valid,deadline){
 reportGuard(token,valid);const left=deadline-Date.now();if(left<=0)throw Error("資料查詢逾時");
 // History receipts are consumed on first successful server read. Use the existing
 // supported single-response reader rather than automatically requesting the
 // same part through a second transport after a failed response.
 const read=jsonp_;
 const result=await reportDeadline(read(action,params,Math.min(12000,left)),left,"資料查詢逾時");
 reportGuard(token,valid);return result;
}
async function readReportSnapshot(action,requestId,token,valid,deadline,validateMeta,field){
 while(Date.now()<deadline){
  const result=await readReportPart(action,{requestId,part:"meta"},token,valid,deadline);
  if(result.pending){await new Promise(r=>setTimeout(r,Math.min(500,Math.max(1,deadline-Date.now()))));continue}
  if(result.ok===false)throw Error(String(result.error||"後端查詢失敗"));
  validateMeta(result);
  if(!Number.isInteger(result.parts)||result.parts<0||result.parts>100||!Number.isInteger(result.count)||result.count<0)throw Error("資料索引不完整");
  const parts=[];
  for(let start=0;start<result.parts;start+=4){
   const batch=await Promise.all(Array.from({length:Math.min(4,result.parts-start)},(_,i)=>readReportPart(action,{requestId,part:String(start+i)},token,valid,deadline)));
   if(batch.some((p,i)=>p.pending||p.part!==start+i||!Array.isArray(p[field])))throw Error("資料分段讀取不完整");
   parts.push(...batch);
  }
  const rows=parts.flatMap(p=>p[field]);if(rows.length!==result.count)throw Error("資料件數不符");
  reportGuard(token,valid);return {meta:result,rows};
 }
 throw Error("資料查詢逾時");
}
function reportRequestId(){if(!globalThis.crypto?.getRandomValues)throw Error("瀏覽器不支援安全查詢");return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");}
async function loadHistoryOnceV84_(token,valid){
 const requestId=reportRequestId(),deadline=Date.now()+35000;
 await prepareReportRequest("prepareMonthlyHistoryV1",requestId,token,{},valid,deadline);
 const result=await readReportSnapshot("monthlyHistoryResultV1",requestId,token,valid,deadline,m=>{if(m.spreadsheetId!==EXPECTED_SPREADSHEET_ID)throw Error("歷史資料來源錯誤")},"orders");
 return result.rows;
}
async function loadHistory(token,valid){
 try{return await loadHistoryOnceV84_(token,valid);}
 catch(e){
  reportGuard(token,valid);
  if(!/無法連線同步 API|同步逾時|資料查詢逾時/.test(String(e?.message||e)))throw e;
  return await loadHistoryOnceV84_(token,valid);
 }
}
async function loadTimeSnapshotV58(token,month,valid){
 const requestId=reportRequestId(),deadline=Date.now()+25000;
 await prepareReportRequest("prepareTimeV58",requestId,token,{month},valid,deadline);
 const {meta,rows}=await readReportSnapshot("timeResultV58",requestId,token,valid,deadline,m=>{if(m.month!==month)throw Error("計時月份或主檔尚未取得");if(!m.verified)throw Error(month<monthNow()?"該月份尚無計時區段封存":"計時主檔尚未取得")},"records");
 return {month,asOf:meta.asOf,records:rows,frozen:meta.frozen===true,productionShifts:meta.productionShifts};
}
async function refreshTimeV58(){
 const revision=++timeRevisionV58,month=state.month,session=reportRevision;
 timeSnapshotV58=null;state.timeError="";state.timeBusy=false;
 if(!window.__mrTimeV58Ready||!state.loaded||state.busy||state.error){render();return}
 const valid=()=>revision===timeRevisionV58&&session===reportRevision&&month===state.month;
 state.timeBusy=true;render();
 try{
  const token=reportToken();if(!token)throw Error("請重新登入");
  const snapshot=await loadTimeSnapshotV58(token,month,valid);
  reportGuard(token,valid);timeSnapshotV58=snapshot;
 }catch(e){if(valid())state.timeError=String(e?.message||"計時資料讀取失敗")}
 finally{if(valid()){state.timeBusy=false;render()}}
}
function cancelReportReloadV71_(){
 if(!state.busy)return;
 ++reportRevision;++timeRevisionV58;
 state.busy=false;state.timeBusy=false;state.loadStage="";
 state.error="已取消同步，可按更新資料重新讀取";
 render();
}
async function reload(){
 if(state.busy||!loader)return;
 const revision=++reportRevision,activeLoader=loader,valid=()=>revision===reportRevision;
 ++timeRevisionV58;timeSnapshotV58=null;state.timeBusy=false;state.timeError="";state.busy=true;state.error="";state.loadStage="正在讀取正式工單及歷史封存…";
 let success=false;
 try{
  render();
  const token=reportToken();if(!token||token!==reportSession)throw Error("請重新登入以查詢歷史維修資料");
  const livePromise=reportDeadline(activeLoader.load(),32000,"正式工單讀取逾時").then(()=>{
   reportGuard(token,valid);const records=activeLoader.get();
   if(!Array.isArray(records))throw Error("後端未回傳工單清單");
   return records.filter(o=>o&&typeof o==="object"&&/^MR20\d{8}$/.test(String(o.no||"")));
  });
  let liveDone=false,historyDone=false;
  const progress=()=>{if(!valid())return;state.loadStage=liveDone?"正式工單已取得，正在核對歷史封存…":historyDone?"歷史封存已取得，正在讀取正式工單…":"正在讀取正式工單及歷史封存…";render()};
  const [live,history]=await reportDeadline(Promise.all([
   livePromise.then(rows=>{liveDone=true;progress();return rows}).catch(e=>{throw Error("正式工單："+String(e?.message||e))}),
   loadHistory(token,valid).then(rows=>{historyDone=true;progress();return rows}).catch(e=>{throw Error("歷史封存："+String(e?.message||e))})
   ]),73000,"月報同步逾時，請按更新資料重試");
  reportGuard(token,valid);
  state.orders=mergeReportOrders(live,history);state.loaded=true;state.syncedAt=Date.now();state.error="";success=true;
 }catch(err){if(valid())state.error=String(err?.message||err||"同步失敗");}
 finally{if(valid()){state.busy=false;state.loadStage="";if(success){void refreshTimeV58()}else{++reportRevision;render()}}}
}
window.maintenanceReport={
 async readProductionDownV70(orderNo,epoch,d,valid){
  const token=reportToken(),core=window.RepairTimeV58;if(!token||!core||!d?.verified||!Number.isSafeInteger(d.asOf))throw Error("計時資料未確認");
  const month=core.dayKey(Date.now()).slice(0,7),snap=await loadTimeSnapshotV58(token,month,valid);
  reportGuard(token,valid);if(core.instant(snap.asOf)<d.asOf)throw Error("計時快照較舊");
  const rows=snap.records.filter(x=>x.orderNo===orderNo&&x.epoch===epoch&&x.verified===true);
  if(rows.length!==1)throw Error("工單世代區段未確認");
  const events=rows[0].events.filter(e=>core.instant(e.at)<=d.asOf),l=core.ledger(events,d.asOf),intervals=l.downtime.map(x=>[x.start,x.end]);
  if(l.status!==d.status||l.activeDown!==d.activeDown||core.sum(intervals)!==d.downtimeMs)throw Error("停機區段與回執不符");
  return core.scheduled(intervals,core.standardWork);
 },
 clear(){state.reportMode="month";annualRunV85++;annualDataV85=null;annualPageV85=0;window.maintenancePpt?.close();reportRevision++;timeRevisionV58++;timeSnapshotV58=null;reportSession="";loader=null;state.orders=[];state.machineCategory="all";state.machine="";state.machinePage=0;state.loaded=false;state.error="";state.busy=false;state.timeBusy=false;state.timeError="";render();},
 open(options){
  let token="";try{token=reportToken()}catch(_){}
  if(!token){this.clear();make();state.error="請重新登入維修工作台";render();return}
  if(token!==reportSession){this.clear();reportSession=token}
  loader=options;make();render();
  // Reuse only the same authenticated session, briefly; explicit refresh always reloads.
  if(state.loaded&&!state.error&&!state.busy&&Date.now()-state.syncedAt<15000)return;
  void reload();
 },
 refreshMaster(){if(initialised&&root&&!state.busy)render();},
 inspect(){
  const {monthly,open,done,special}=getScoped();
  return {loaded:state.loaded,error:state.error,month:state.month,dept:state.dept,monthly:monthly.length,
    completed:done.length,allOpen:open.length,special:special.length,sourceCount:state.orders.length};
 }
};
})();
