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
const state={month:monthNow(),dept:"全部",machineCategory:"all",machine:"",machinePeriod:"all",machinePage:0,orders:[],syncedAt:0,error:"",loaded:false,expanded:{done:false,open:false,special:false},page:{done:0,open:0,special:0},busy:false};
let root=null,initialised=false,loader=null;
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
function currentMachines(){
 const map=new Map();
 if(typeof DATA!=="undefined")for(const [dept,entry] of Object.entries(DATA))for(const [area,group] of Object.entries(entry.areas||{}))for(const name of group){
  if(!name||name===SPECIAL)continue;
  const key=machineKey(dept,name),master=deviceMasterMatch(dept,name);
  if(!map.has(key)){const label=master?.name||String(name).trim();map.set(key,{key,dept,name:label,area,category:machineCategory(label,area,dept),deviceId:master?.id||"",count:0,current:true});}
 }
 return map;
}
function reportMachine(o,catalog){
 const d=String(o.dept||"").trim(),key=machineKey(d,o.machine);
 return catalog.get(key)||{key:"review:"+d,dept:d,name:"待歸類歷史紀錄",category:"review",count:0,current:false};
}
function sameMachine(o){return !state.machine||(!isSpecial(o)&&reportMachine(o,currentMachines()).key===state.machine)}
function machineOptions(){
 const catalog=currentMachines(),map=new Map([...catalog].filter(([,x])=>sameDept({dept:x.dept})));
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
 const note=type==="open"?"<div class='mr-data-note'>跨月份、跨年度未結案件全數納入；上方月份不影響此清單。</div>":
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
 return [...map.values()].sort((a,b)=>b.count-a.count||compareReportDept(a.dept,b.dept)||a.machine.localeCompare(b.machine,"zh-Hant",{numeric:true})).slice(0,5);
}
function panelTop(items){
 const data=rankMachinesByDept(items);
 return data.length?data.map(({dept,machine,count},i)=>'<div class="mr-pair"><span><b>'+String(i+1)+'.</b> <b>'+esc(dept)+'</b> ｜ '+esc(machine)+'</span><strong>'+count+' 件</strong></div>').join(""):'<div class="mr-empty">本月沒有機台排名資料。</div>';
}
function monthAdd(key,delta){const [y,m]=key.split("-").map(Number);const d=new Date(Date.UTC(y,m-1+delta,1));return d.toISOString().slice(0,7)}
function panelTrend(items){
 const months=Array.from({length:6},(_,i)=>monthAdd(state.month,i-5));
 const value=months.map(k=>items.filter(o=>orderMonth(o)===k).length);
 const max=Math.max(1,...value),w=320,h=118,left=15,right=305,top=14,bot=100;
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
function pdfTable(title,headers,rows,note="",kind=""){
 const widths={done:[15,12,7,17,29,10,10],open:[15,12,8,18,27,10,10],special:[15,12,43,12,8,10],history:[15,14,11,35,25],machine:[15,14,12,16,18,15,10]}[kind];
 const tableClass=kind?' class="pdf-table '+kind+'"':' class="pdf-table"';
 const cols=widths?'<colgroup>'+widths.map(w=>'<col style="width:'+w+'%">').join("")+'</colgroup>':"";
 const body=rows.map(row=>'<tr>'+row.map((v,i)=>{const text=esc(v==null||v===""?"未登錄":v);return '<td>'+((kind==="open"&&i===5||kind==="special"&&i===5)?'<span class="pdf-flag '+(DONE.has(String(v||"").trim())?"completed":"pending")+'">'+text+'</span>':text)+'</td>'}).join("")+'</tr>').join("");
 return '<section class="pdf-section '+esc(kind)+'"><h2>'+esc(title)+' <small>共 '+rows.length+' 筆</small></h2>'+(rows.length?'<table'+tableClass+'>'+cols+'<thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table>':'<p class="empty">無符合條件的紀錄。</p>')+(note?'<p class="footnote">'+esc(note)+'</p>':"")+'</section>';
}
function pdfPreviewTable(title,type,items,limit=3){
 const cols=type==="special"?["工單編號","日期","工作內容","申請人","廠區","狀態"]:type==="open"?["工單編號","日期","廠區","設備","狀態","天數"]:["工單編號","日期","廠區","設備","維修內容","處理人","工時"];
 return '<article class="preview-list '+type+'"><h3>'+esc(title)+'<small>共 '+items.length+' 件'+(items.length>limit?"｜摘要前 "+limit+" 件":"")+'</small></h3>'+(type==="special"&&items.length?'<p class="special-dept-summary">廠別統計：'+esc(specialDeptSummary(items))+'</p>':"")+(items.length?'<table class="preview-table '+type+'"><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join("")+'</tr></thead><tbody>'+baseRows(items.slice(0,limit).map(o=>({...o,content:String(o.content||"").length>42?String(o.content).slice(0,42)+"…":o.content,issue:String(o.issue||"").length>42?String(o.issue).slice(0,42)+"…":o.issue})),type)+'</tbody></table>':'<p class="empty">目前沒有符合條件的紀錄。</p>')+'</article>';
}
function pdfHours(o){
 if(o._history&&o.historyHours==null||!o._history&&!String(o.work||"").trim())return "未登錄";
 return workHours(o).toFixed(1);
}
function buildPdfReport(){
 const {regular,monthly,special,open,done}=getScoped();
 const historyPending=monthly.filter(o=>o._history&&!isDone(o));
 const total=monthly.length,hours=monthly.reduce((n,o)=>n+workHours(o),0),rate=total?(done.length/total*100).toFixed(1):"0.0";
 const stop=monthly.filter(o=>String(o.stop||"").trim()==="是").length;
 const unknown=monthly.filter(o=>pdfHours(o)==="未登錄").length;
 const machine=state.machine?machineOptions().find(x=>x.key===state.machine):null;
 const month=state.month.slice(0,4)+"年"+Number(state.month.slice(5))+"月";
 const scope=state.dept==="全部"?"全部廠區":state.dept;
 const heading=month+" 設備維修月報";
 const fileName=(month+"_設備維修月報_"+scope+(machine?"_"+machine.name:"")).replace(/[\\/:*?"<>|]/g,"_");
 const stamp=new Date(state.syncedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"});
 const created=new Date().toLocaleString("zh-TW",{timeZone:"Asia/Taipei"});
 const kpis=[["報修總數",total+" 件","所選月份","blue"],["已完成",done.length+" 件","依報修月份","green"],["未結工單",open.length+" 件","跨月／跨年","orange"],["通報停機",stop+" 件","報修時勾選","red"],["登錄維修工時",hours.toFixed(1)+" 小時",unknown?"另有 "+unknown+" 筆未登錄":"非停機時數","purple"],["完成率",rate+"%","所選月份工單","teal"],["特殊作業",special.length+" 件","另列統計","special"]];
 const summary='<section class="summary"><header><div class="eyebrow">大成鋼 ｜ 正道系統櫥櫃部 ｜ 機修課</div><h1>'+esc(heading)+'</h1><p>統計範圍：'+esc(scope)+(machine?" ｜ 設備："+esc(machine.name):"")+'</p><p class="stamp">資料同步：'+esc(stamp)+' ｜ 匯出時間：'+esc(created)+'</p></header><div class="kpis">'+kpis.map(([name,value,note,cls])=>'<div class="kpi '+cls+'"><span>'+esc(name)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>').join("")+'</div><div class="charts"><article><h3>'+mrSvgIcon("bars")+' 各廠區報修件數</h3>'+panelBars(monthly)+'</article><article><h3>'+mrSvgIcon("pie")+' 維修類型占比</h3>'+panelDonut(monthly)+'</article><article><h3>'+mrSvgIcon("trophy")+' 廠別／設備維修排行 Top 5</h3>'+panelTop(monthly)+'</article><article><h3>'+mrSvgIcon("trend")+' 近六個月報修趨勢</h3>'+panelTrend(regular)+'</article></div><div class="overview-lists">'+pdfPreviewTable("已完成工單", "done", done,3)+pdfPreviewTable("未完成工單","open",open,3)+'</div>'+pdfPreviewTable("現場人員臨時需求以及特殊作業","special",special,3)+'<p class="footnote">統計口徑：設備報修與特殊作業分開計算；未結工單跨月、跨年；已完成依報修月份歸類；工時非停機時數。完整明細請見後續頁。'+(state.machineCategory!=="all"&&!machine?" 設備類別僅篩選機台選單，未選機台時仍為所選廠區全部設備。":"")+'</p><p class="footnote">資料來源：正式機修維修單及歷史維修資料。</p></section>';
 const details=pdfTable("已完成工單（所選月份）",["工單編號","報修日期","廠區","機台設備","維修內容","處理人","工時（小時）"],done.map(o=>[o.no,recordDate(o)||orderMonth(o),o.dept,displayMachine(o),o.content||o.issue,o.technician,pdfHours(o)]),"依報修月份歸類，非實際結案月份；未登錄工時不推定為零。","done")+
 pdfTable("未完成工單（全部未結）",["工單編號","報修日期","廠區","機台設備","異常描述","狀態","累計天數"],open.map(o=>[o.no,recordDate(o),o.dept,displayMachine(o),o.issue||o.content,o.status||"待處理",overdue(o)]),"跨月份、跨年度未結案件全數納入，不受報告月份限制。","open")+
 pdfTable("現場人員臨時需求以及特殊作業（所選月份）"+(special.length?"｜"+specialDeptSummary(special):""),["工單編號","報修日期","工作內容","申請人","廠區","處理狀態"],special.map(o=>[o.no,recordDate(o)||orderMonth(o),o.content||o.issue,o.person,reportDept(o),o.status||"待處理"]),"特殊作業不併入設備維修 KPI。","special")+
 (historyPending.length?pdfTable("歷史狀態待核對",["工單編號","報修日期","廠區","設備","原始狀態"],historyPending.map(o=>[o.no,recordDate(o)||orderMonth(o),o.dept,o.machine,o.status]),"封存狀態待核對，不計入目前未結工單。","history"):"")+
 (machine?pdfTable("設備維修履歷｜"+machine.name+"（"+(state.machinePeriod==="all"?"全部歷史月份":month)+"）",["工單／日期","原始設備","狀態／類型","故障描述","實際維修內容","零件／備註","處理人／工時"],machineHistory().map(o=>[o.no+"\n"+(recordDate(o)||orderMonth(o)),o.machine,(o.status||"未登錄")+"\n"+(o.type||"未分類"),o.issue,o.content,[...repairParts(o),o.note||""].filter(Boolean).join("\n"),(o.technician||"未登錄")+"\n"+(pdfHours(o)==="未登錄"?"工時未登錄":pdfHours(o)+" 小時")]),"零件欄為原始文字摘錄，含請購及待更換等情況，非確認更換清冊。","machine"):"");
 const style="@page{size:297mm 210mm;margin:5mm 5mm 7mm;@bottom-center{content:\"第 \" counter(page) \" 頁 / 共 \" counter(pages) \" 頁\";font-size:9pt;color:#526779}}\n*{box-sizing:border-box}html{color-scheme:light}body{margin:0;color:#193d5b;font-family:\"Noto Sans TC\",\"Microsoft JhengHei\",\"PingFang TC\",Arial,sans-serif;font-size:10pt;line-height:1.4;background:#e9eef2}\nmain{width:1080px;max-width:none;margin:16px auto;background:#fff;padding:24px;box-shadow:0 2px 12px #193d5b15}\nheader{border-bottom:2px solid #1a62ad;padding:0 0 8px;margin-bottom:9px}.eyebrow{font-size:9pt;color:#426680;font-weight:700}h1{font-size:22pt;margin:3px 0;color:#135396}header p{margin:2px 0}.stamp,.footnote{font-size:8pt;color:#526779}\n.kpis{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px;margin:10px 0}.kpi{border:1px solid var(--edge);border-radius:7px;padding:8px 4px;background:var(--bg);color:var(--ink);text-align:center}.kpi span,.kpi small{display:block;font-size:8pt}.kpi strong{display:block;font-size:17pt;font-weight:800;margin:4px 0;white-space:nowrap}.kpi.blue{--bg:#e5f1fd;--ink:#145da8;--edge:#c4dbf2}.kpi.green{--bg:#e2f5e8;--ink:#1b714c;--edge:#c7e8d4}.kpi.orange{--bg:#fff3df;--ink:#a3590d;--edge:#f0d9ae}.kpi.red{--bg:#ffeded;--ink:#bc3f3f;--edge:#f2cdcd}.kpi.purple{--bg:#f1ecfa;--ink:#6844a0;--edge:#dfd2f2}.kpi.teal{--bg:#e2f7f2;--ink:#13776e;--edge:#c4e8df}.kpi.special{--bg:#fff8e8;--ink:#986014;--edge:#efdfbd}\n.charts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0}.charts article,.preview-list{border:1px solid #d3e1ed;border-radius:7px;padding:8px;background:white;min-width:0;break-inside:avoid}.charts article{min-height:137px}h3{font-size:10pt;color:#15599d;margin:0 0 7px;display:flex;align-items:center;gap:3px}.mr-svg-icon{width:14px;height:14px;flex:none;color:#1768c4}.mr-pair{display:flex;justify-content:space-between;gap:4px;margin:4px 0;font-size:8pt}.mr-pair span,.mr-pair b{min-width:0;overflow-wrap:anywhere}.mr-pair strong{white-space:nowrap;font-weight:700}.mr-meter{height:6px;background:#e4edf7;border-radius:5px;margin-bottom:7px;overflow:hidden}.mr-meter i{display:block;background:linear-gradient(90deg,#1da7dd,#146bd2);height:100%;border-radius:5px}\n.mr-donut-row{display:flex;gap:7px;align-items:center;justify-content:center;flex-wrap:wrap;margin:6px 0}.mr-donut{height:70px;width:70px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0}.mr-donut-inner{height:47px;width:47px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:10pt;font-weight:800;white-space:nowrap}.mr-legend{font-size:7.8pt;min-width:0}.mr-legend div{margin:4px 0;overflow-wrap:anywhere}.mr-legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px}.mr-chart{width:100%;height:auto;max-height:105px}.mr-chart-labels{display:flex;justify-content:space-between;font-size:8pt;padding:0 2px}.mr-empty,.empty{font-size:9pt;color:#607785;margin:8px 0}\n.overview-lists{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}.preview-list{border-top:3px solid #2d986b}.preview-list.open{border-top-color:#ec922f}.preview-list.special{border-top-color:#d8a132}.preview-list h3{justify-content:space-between;flex-wrap:wrap;color:#25815b;font-size:10pt}.preview-list.open h3{color:#b36a19}.preview-list.special h3{color:#946111}.preview-list h3 small{font-size:8pt;color:#617587;font-weight:500}\ntable{border-collapse:collapse;width:100%;table-layout:fixed;font-size:10pt}th,td{border-bottom:1px solid #d5e3ef;padding:6px 5px;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}th{text-align:left;background:#e6eff8;color:#254b6a;font-weight:700}td:first-child{font-weight:700;color:#145ba4}tr:nth-child(even){background:#f7fafd}thead{display:table-header-group}tr{break-inside:avoid}\n.preview-table{font-size:7.4pt;line-height:1.25}.preview-table th,.preview-table td{padding:4px 3px}.preview-table td:nth-child(1),.preview-table td:nth-child(2){white-space:nowrap;overflow-wrap:normal}.preview-table.done th:nth-child(1){width:21%}.preview-table.done th:nth-child(2){width:10%}.preview-table.done th:nth-child(3){width:8%}.preview-table.done th:nth-child(4){width:18%}.preview-table.done th:nth-child(6){width:12%}.preview-table.done th:nth-child(7){width:9%}.preview-table.open th:nth-child(1){width:24%}.preview-table.open th:nth-child(2){width:11%}.preview-table.open th:nth-child(3){width:10%}.preview-table.open th:nth-child(5){width:15%}.preview-table.open th:nth-child(6){width:14%}.preview-table.special th:nth-child(1){width:16%}.preview-table.special th:nth-child(2){width:10%}.preview-table.special th:nth-child(4){width:12%}.preview-table.special th:nth-child(5){width:10%}.preview-table.special th:nth-child(6){width:13%}.preview-table.done td:nth-child(5),.preview-table.special td:nth-child(3){max-height:3em}\n.mr-flag,.pdf-flag{display:inline-block;padding:2px 5px;border-radius:4px;font-size:.9em;background:#fff2da;color:#a45f12}.mr-flag.completed,.pdf-flag.completed{background:#e3f5e9;color:#257d50}\n.details-head{border-bottom:2px solid #1a62ad;margin-bottom:12px}.details-head h1{font-size:20pt}.details-head p{margin:2px 0 8px}.pdf-section{margin:14px 0}.pdf-section h2{font-size:13pt;color:#15599d;border-bottom:2px solid #91acc3;margin:0 0 8px;padding-bottom:5px;break-after:avoid}.pdf-section.done h2{color:#25815b;border-color:#2d986b}.pdf-section.open h2{color:#b36a19;border-color:#ec922f}.pdf-section.special h2{color:#946111;border-color:#d8a132}.pdf-section h2 small{font-size:9pt;font-weight:400;color:#526779}.pdf-table td:first-child,.pdf-table:not(.machine) td:nth-child(2){white-space:nowrap;overflow-wrap:normal;font-size:9pt}.pdf-table.machine td:first-child{white-space:pre-wrap;overflow-wrap:anywhere}\n.toolbar{display:flex;gap:12px;align-items:center;justify-content:center;position:sticky;left:0;top:0;background:white;padding:12px;box-shadow:0 2px 6px #0002;z-index:2}.toolbar button{background:#214e72;color:white;border:0;padding:10px 18px;border-radius:6px;font:inherit;cursor:pointer;font-weight:700}.toolbar span{font-size:10pt}@media(max-width:700px){.toolbar{flex-wrap:wrap}.toolbar span{font-size:9pt}main{margin:8px 0}}\n@media print{html,body{background:#fff!important;margin:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.toolbar{display:none!important}main{width:auto;max-width:none;margin:0;padding:0;box-shadow:none}.summary{break-after:page}.details{break-inside:auto}.pdf-section{break-inside:auto}table{font-size:9.5pt}.preview-table{font-size:7.4pt}th,td{padding:6px 5px}.preview-table th,.preview-table td{padding:4px 3px}}\n/* A4 landscape sheet preview and print: keep data/filters untouched. */\n@media screen{main{width:297mm;max-width:none;padding:0;background:transparent;box-shadow:none;margin:14px auto 24px}.summary,.details{width:297mm;min-height:210mm;padding:5mm 5mm 7mm;margin:0 0 14px;background:#fff;box-shadow:0 2px 12px #193d5b22}.details{min-height:210mm}@media(max-width:1123px){main{margin:10px 0 20px}}}\n@media all{.summary header{padding-bottom:5px;margin-bottom:6px}.summary h1{font-size:20pt}.summary .kpis{margin:6px 0;gap:6px}.summary .kpi{padding:5px 3px}.summary .kpi strong{margin:3px 0}.summary .charts{gap:6px;margin:6px 0}.summary .charts article{padding:6px;min-height:137px}.summary .overview-lists{gap:7px;margin:6px 0}.summary .preview-list{padding:6px}.summary .preview-table th,.summary .preview-table td{padding:3px 3px}.summary .footnote{margin:4px 0;line-height:1.25}.special-dept-summary{font-size:8pt;font-weight:700;color:#946111;margin:3px 0 5px;overflow-wrap:anywhere}.summary .preview-table td:first-child{white-space:normal;overflow-wrap:anywhere}.summary .preview-table td:nth-child(2){white-space:normal;overflow-wrap:anywhere}.summary .charts article{break-inside:avoid}.summary .mr-pair{margin:3px 0}.summary .mr-meter{margin-bottom:5px}}\n@media print{html,body,main{width:auto!important;max-width:none!important;min-width:0!important;overflow:visible!important}.summary,.details{width:auto;min-height:0;margin:0;padding:0;box-shadow:none}.summary{break-after:page;page-break-after:always}.details{break-before:auto;page-break-before:auto}.pdf-table{width:100%;table-layout:fixed}.pdf-table td:first-child,.pdf-table:not(.machine) td:nth-child(2){white-space:normal;overflow-wrap:anywhere}.pdf-section h2{break-after:avoid;page-break-after:avoid}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}}";
 return {fileName,html:'<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(fileName)+'</title><style>'+style+'</style></head><body><div class="toolbar"><button id="printPdf" type="button">列印／儲存 PDF</button><span>A4 橫式（297 × 210 mm）｜列印時選擇「另存為 PDF」、橫向、縮放 100%、關閉頁首及頁尾。</span></div><main>'+summary+'<div class="details"><div class="details-head"><h1>完整維修明細</h1><p>'+esc(month+" ｜ "+scope)+(machine?" ｜ "+esc(machine.name):"")+'</p></div>'+details+'</div></main></body></html>'};
}
let pdfWindow=null;
function closePdfPreview(){if(pdfWindow&&!pdfWindow.closed)try{pdfWindow.close()}catch(_){}pdfWindow=null}
function exportPdf(){
 try{if(typeof v10AuthToken_!=="function"||!v10AuthToken_())throw Error("請先重新登入維修工作台");if(!state.loaded||state.busy||state.error)throw Error("請先完成最新月報資料同步，再匯出 PDF。");
 const report=buildPdfReport();
 closePdfPreview();const w=window.open("","_blank");if(!w)throw Error("瀏覽器封鎖預覽視窗，請允許彈出視窗後重試。");
 pdfWindow=w;w.document.open();w.document.write(report.html);w.document.close();w.opener=null;w.document.getElementById("printPdf").onclick=()=>w.print();w.focus();
 }catch(e){alert(e.message||"無法產生 PDF 預覽")}
}

function render(){
 if(!root)return;
 refreshReportDepartments();
 renderMachineHistory();
 if($("mrExportPdf"))$("mrExportPdf").disabled=!state.loaded||state.busy||!!state.error;
 const {regular,monthly,special,open,done}=getScoped();
 const historyPending=monthly.filter(o=>o._history&&!isDone(o));
 const unknownHours=monthly.filter(o=>o._history&&o.historyHours==null).length;
 const stop=monthly.filter(o=>String(o.stop||"").trim()==="是").length;
 const total=monthly.length,hours=monthly.reduce((n,o)=>n+workHours(o),0),rate=total?done.length/total*100:0;
 $("mrKpis").innerHTML=kpi("報修總數",total,"件","blue",state.month+" 報修")+
  kpi("已完成",done.length,"件","green","所選月份的工單")+
  kpi("未完成",open.length,"件","orange","全部未結，跨月")+
  kpi("通報停機",stop,"件","red","報修時勾選")+
  kpi("登錄維修工時",Number(hours.toFixed(1)),"小時","purple",unknownHours?"另有 "+unknownHours+" 筆未登錄":"不代表停機時數")+
  kpi("完成率",rate.toFixed(1),"%","teal","依所選月份工單")+
  kpi(SPECIAL,special.length,"件","special","本月合計");
 $("mrPanels").innerHTML='<div class="mr-panel"><h3>' + mrSvgIcon("bars") + '各廠區報修件數</h3>'+panelBars(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("pie") + '維修類型占比</h3>'+panelDonut(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("trophy") + '廠別／設備維修排行 Top 5</h3>'+panelTop(monthly)+'</div>'+
   '<div class="mr-panel"><h3>' + mrSvgIcon("trend") + '近六個月報修趨勢</h3>'+panelTrend(regular)+'</div>';
 $("mrLists").innerHTML=renderList("done",done,'✓ 已完成工單（所選月份：'+done.length+' 件）')+
  renderList("open",open,'◷ 未完成工單（所有未結：'+open.length+' 件）')+
  renderList("special",special,'▣ '+esc(SPECIAL)+'（本月共 '+special.length+' 件）')+(historyPending.length?renderHistoryPending(historyPending):"");
 const notice=$("mrFetchStatus");
 if(state.busy){notice.className="mr-notice";notice.textContent="正在從正式工單及歷史封存更新月報…";}
 else if(state.error){
  notice.className="mr-notice alert";
  notice.textContent="目前無法完整讀取月報："+state.error+"。下方如有資料，是先前快取，不代表即時統計。";
 }else if(state.loaded){
  notice.className="mr-notice";notice.textContent="正式工單及歷史封存已同步｜"+new Date(state.syncedAt).toLocaleString("zh-TW",{timeZone:"Asia/Taipei"})+"｜設備報修與「"+SPECIAL+"」分開計算。";
 }else{notice.className="mr-notice alert";notice.textContent="尚未確認最新正式工單，請按「更新資料」。";}
 $("mrMonth").value=state.month;
 $("mrDepts").querySelectorAll("button").forEach(b=>{const selected=b.dataset.dept===state.dept;b.classList.toggle("sel",selected);b.setAttribute("aria-pressed",selected)});
}
function make(){
 if(initialised)return;
 root=$("monthlyReportRoot");if(!root)return;
 root.innerHTML='<div class="mr-title"><div><h2>' + mrSvgIcon("wrench") + '維修月報</h2><p>設備維修統計與'+esc(SPECIAL)+'</p></div><span class="mr-last">資料來源：正式機修維修單及歷史維修資料</span></div>'+
 '<div class="mr-control"><label for="mrMonth">月份</label><div class="mr-month"><button type="button" id="mrMonthPrev" aria-label="上一個月" title="上一個月"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button><input id="mrMonth" type="month"><button type="button" id="mrMonthNext" aria-label="下一個月" title="下一個月"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button></div><label>廠區</label><div id="mrDepts" class="mr-dept">'+["全部","E3","E4","E5","W8","W8整修&組立","空壓機室"].map(n=>'<button type="button" data-dept="'+esc(n)+'">'+esc(n)+'</button>').join("")+'</div><button class="mr-reload" type="button" id="mrReload">↻ 更新資料</button><button class="mr-reload" type="button" id="mrExportPdf" disabled style="background:#214e72">匯出 PDF</button><div class="mr-machine-control"><label for="mrMachineCategory">類別</label><select id="mrMachineCategory"><option value="all">全部設備類別</option></select><label for="mrMachine">機台</label><select id="mrMachine"><option value="">全部機台</option></select><label for="mrMachinePeriod">履歷範圍</label><select id="mrMachinePeriod"><option value="all">全部歷史月份</option><option value="month">所選月份</option></select></div></div>'+
 '<div class="mr-notice" id="mrFetchStatus">正在準備月報資料…</div><div class="mr-kpis" id="mrKpis"></div><div class="mr-panels" id="mrPanels"></div><article class="mr-list mr-machine-history" id="mrMachineHistory" hidden></article><div class="mr-lists" id="mrLists"></div>';
 $("mrMonthPrev").onclick=()=>{state.month=monthAdd(state.month,-1);state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMonthNext").onclick=()=>{state.month=monthAdd(state.month,1);state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMonth").onchange=e=>{if(monthRx.test(e.target.value)){state.month=e.target.value;state.machinePage=0;state.page={done:0,open:0,special:0};render()}};
 $("mrDepts").onclick=e=>{const btn=e.target.closest("button[data-dept]");if(btn){state.dept=btn.dataset.dept;state.machineCategory="all";state.machine="";state.machinePage=0;state.page={done:0,open:0,special:0};render()}};
 $("mrMachineCategory").onchange=e=>{state.machineCategory=e.target.value;state.machine="";state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMachine").onchange=e=>{state.machine=e.target.value;state.machinePage=0;state.page={done:0,open:0,special:0};render()};
 $("mrMachinePeriod").onchange=e=>{state.machinePeriod=e.target.value==="month"?"month":"all";state.machinePage=0;render()};
 $("mrMachineHistory").addEventListener("click",e=>{const b=e.target.closest("button[data-machine-page]");if(!b)return;state.machinePage=Math.max(0,state.machinePage+Number(b.dataset.machinePage));render()});
 $("mrReload").onclick=()=>reload();
 $("mrExportPdf").onclick=exportPdf;
 $("mrLists").addEventListener("click",e=>{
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
async function loadHistory(token){
 if(!globalThis.crypto?.getRandomValues)throw Error("瀏覽器不支援安全查詢");
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const requestId=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
 await fetch(SYNC_API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"prepareMonthlyHistoryV1",requestId,sessionToken:token})});
 for(let i=0;i<20;i++){
  if(v10AuthToken_()!==token)throw Error("登入狀態已變更");
  const result=await jsonp_("monthlyHistoryResultV1",{requestId,part:"meta"},12000);
  if(result.pending){await new Promise(r=>setTimeout(r,500));continue;}
  if(result.spreadsheetId!==EXPECTED_SPREADSHEET_ID||!Number.isInteger(result.parts)||result.parts<0||result.parts>100)throw Error("歷史資料來源錯誤");
  const parts=await Promise.all(Array.from({length:result.parts},(_,part)=>jsonp_("monthlyHistoryResultV1",{requestId,part:String(part)},12000)));
  if(parts.some((p,i)=>p.pending||p.part!==i||!Array.isArray(p.orders)))throw Error("歷史資料讀取不完整");
  const rows=parts.flatMap(p=>p.orders);
  if(rows.length!==result.count)throw Error("歷史資料件數不符");
  return rows;
 }
 throw Error("歷史資料查詢逾時");
}
async function reload(){
 if(state.busy||!loader)return;
 state.busy=true;state.error="";render();
 try{
  await loader.load();
  const records=loader.get();
  if(!Array.isArray(records))throw Error("後端未回傳工單清單");
  const live=records.filter(o=>o&&typeof o==="object"&&/^MR20\d{8}$/.test(String(o.no||"")));
  const token=typeof v10AuthToken_==="function"?v10AuthToken_():"";
  if(!token)throw Error("請重新登入以查詢歷史維修資料");
  const history=await loadHistory(token);
  if(v10AuthToken_()!==token)throw Error("登入狀態已變更，請重新查詢");
  state.orders=mergeReportOrders(live,history);
  state.loaded=true;state.syncedAt=Date.now();state.error="";
 }catch(err){state.error=String(err?.message||err||"同步失敗");}
 finally{state.busy=false;render();}
}
window.maintenanceReport={
 clear(){closePdfPreview();state.orders=[];state.machineCategory="all";state.machine="";state.machinePage=0;state.loaded=false;state.error="";render();},
 open(options){
  loader=options;make();
  state.orders=[];state.loaded=false;state.error="";render();
  // Existing cache may appear only as a clearly marked fallback.
  const cache=loader?.get?.();
  if(Array.isArray(cache)&&cache.length&&!state.loaded){state.orders=cache.filter(o=>!o._history);render()}
  reload();
 },
 refreshMaster(){if(initialised&&root&&!state.busy)render();},
 inspect(){
  const {monthly,open,done,special}=getScoped();
  return {loaded:state.loaded,error:state.error,month:state.month,dept:state.dept,monthly:monthly.length,
    completed:done.length,allOpen:open.length,special:special.length,sourceCount:state.orders.length};
 }
};
})();
