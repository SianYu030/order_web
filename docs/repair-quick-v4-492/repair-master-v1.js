/* V4.493 master data: activates only when the matching backend is available. */
(function(){
"use strict";
const schema={
dept:{label:"部門",fields:["部門代碼","部門名稱","啟用","排序"],active:2,sort:3},
person:{label:"報修人員",fields:["部門代碼","工號（選填）","姓名","啟用","特殊作業","排序"],active:3,sort:5},
area:{label:"區域",fields:["部門代碼","區域名稱","啟用","排序"],active:2,sort:3},
device:{label:"機台",fields:["部門代碼","區域名稱","機台名稱","設備編號","舊名稱","啟用","排序"],active:5,sort:6}};
let live=null,pending=null,publicError="",loading=false,adminRows=null,kind="dept",editing=undefined,inputs=[],busy=false,opened=false,sessionAtOpen="";
const $=id=>document.getElementById(id),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function node(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
function btn(text,fn){const e=node("button",text,"mr-master-btn");e.type="button";e.onclick=fn;return e}
function authorized(){try{return repairAuth&&currentRepairUser==="3109"&&window.__v10RepairAuthReady===true&&typeof window.v10AuthToken_==="function"&&!!window.v10AuthToken_()}catch(_){return false}}
function valid(r){return r&&r.ok===true&&r.version===1&&r.data&&typeof r.data==="object"&&r.specialByDept&&r.labels&&Object.entries(r.data).every(([k,x])=>!["__proto__","constructor","prototype"].includes(k)&&Array.isArray(x.people)&&x.people.every(p=>typeof p==="string")&&x.areas&&Object.values(x.areas).every(a=>Array.isArray(a)&&a.every(m=>typeof m==="string")))}
const oldSpecial=canUseSpecialMachine_;
canUseSpecialMachine_=function(){return live?(live.specialByDept[state.dept]||[]).includes(state.person):oldSpecial()};
let pendingRendered=null;
function masterDeptGrid(r){
 const g=$("deptGrid");g.replaceChildren();
 const selected=state.dept;
 Object.keys(r.data).forEach(d=>{
  const b=button(r.labels[d]||d,"choice dept",()=>{
   if(reportProcessing)return;
   const switching=!!pending;
   if(switching)apply(pending,true);
   if(!Object.prototype.hasOwnProperty.call(DATA,d))return;
   chooseDept(d);
   if(switching&&live)masterDeptGrid(live);
   g.querySelectorAll("button").forEach(x=>x.classList.toggle("sel",x.dataset.masterDept===d));
  });
  b.dataset.masterDept=d;
  b.classList.toggle("sel",d===selected);
  g.appendChild(b);
 });
 if(selected&&!Object.prototype.hasOwnProperty.call(r.data,selected)){
  const b=button((live?.labels?.[selected]||selected)+"（已停用）","choice dept",()=>{});
  b.dataset.masterDept=selected;b.disabled=true;b.classList.add("sel");g.appendChild(b);
 }
}
function masterStatusApplied(){
 $("mrMasterStatus").textContent=pending?"部門已更新；目前填寫中的資料保留，重選部門即可使用最新清單":"主檔已同步";
}
function apply(r,force=false){
 if(reportProcessing){pending=r;pendingRendered=null;return}
 const same=live&&JSON.stringify(live)===JSON.stringify(r);
 if(same){const hadPending=!!pending;pending=null;pendingRendered=null;if(hadPending)masterDeptGrid(r);masterStatusApplied();return}
 const d=state.dept;
 const currentSpecial=live?(live.specialByDept[d]||[]):null;
 const incomingSpecial=r.specialByDept[d]||[];
 const currentCompatible=!d||(
  Object.prototype.hasOwnProperty.call(r.data,d)&&
  JSON.stringify(DATA[d])===JSON.stringify(r.data[d])&&
  (!live?(!state.person||oldSpecial()===incomingSpecial.includes(state.person)):JSON.stringify(currentSpecial)===JSON.stringify(incomingSpecial))
 );
 // Preserve the active department's draft snapshot, but expose every new department immediately.
 if(!force&&!currentCompatible){pending=r;if(pendingRendered!==r){masterDeptGrid(r);pendingRendered=r}masterStatusApplied();return}
 live=r;pending=null;pendingRendered=null;
 Object.keys(DATA).forEach(k=>delete DATA[k]);
 for(const [key,x] of Object.entries(r.data))Object.defineProperty(DATA,key,{value:x,enumerable:true,configurable:true,writable:true});
 masterDeptGrid(r);masterStatusApplied();
}
async function refresh(){if(loading)return false;loading=true;try{const r=await jsonp_("masterPublicV1",{},10000);if(valid(r)){publicError="";apply(r);if(reportProcessing&&pending)$("mrMasterStatus").textContent="主檔已讀取，送出完成後更新";return true;}else{publicError=String(r?.error||"主檔 API 回傳格式不符");$("mrMasterStatus").textContent="主檔未同步："+publicError+"（保留原清單）";}}catch(e){publicError=String(e?.message||e||"連線失敗");$("mrMasterStatus").textContent="主檔同步失敗："+publicError+"（保留原清單）";}finally{loading=false;visibility()}return false}
function visibility(){const ok=authorized();manage.hidden=!ok;if(!ok){masterSessionCache=null;if(opened)close(true);return}const token=window.v10AuthToken_();if(masterSessionCache&&masterSessionCache.token!==token)masterSessionCache=null;if(opened&&sessionAtOpen!==token)close(true)}
const status=node("div","", "mr-master-status");status.id="mrMasterStatus";$("deptGrid").after(status);
const manage=btn("⚙ 主檔設定",open);manage.hidden=true;manage.id="mrMasterManage";$("repairRefreshBtn").before(manage);
async function request(action,extra={}){if(!authorized()||!opened||sessionAtOpen!==window.v10AuthToken_())throw Error("僅 3109 可操作，請重新登入");const requestId=crypto.randomUUID();const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(requestId+":"+sessionAtOpen));const proof=btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g,"-").replace(/\//g,"_");try{await fetch(SYNC_API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action,requestId,sessionToken:sessionAtOpen,...extra})})}catch(_){}for(let i=0;i<15;i++){if(!authorized()||!opened)throw Error("登入已失效");let r;try{r=await jsonp_("masterResultV1",{requestId,proof},10000)}catch(e){if(!["同步逾時","無法連線同步 API"].includes(e.message))throw e;await sleep(300);continue}if(r.pending){await sleep(250+Math.min(i*120,700));continue}if(!r.ok)throw Error(r.error||"主檔操作未成功");if(r.version!==1)throw Error("主檔後端版本不符");return r}throw Error("未收到後端確認，請重新整理核對，不要重複送出")}


const css=node("style");
css.textContent=".mr-master-overlay{position:fixed;inset:0;background:#10273799;z-index:12000;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}.mr-master-overlay[hidden],.mr-master-panel [hidden],.mr-master-btn[hidden]{display:none!important}.mr-master-panel{width:min(720px,100%);height:min(760px,92vh);height:min(760px,92dvh);background:#fff;border-radius:16px;padding:18px;box-sizing:border-box;color:#193749;box-shadow:0 12px 40px #0004;display:flex;flex-direction:column;gap:12px;overflow:hidden}.mr-master-btn{border:1px solid #cbd9e2;background:#f1f6f9;color:#21455d;border-radius:9px;padding:9px 12px;font-weight:700;cursor:pointer;min-height:40px;white-space:nowrap}.mr-master-btn:disabled{opacity:.4;cursor:default}.mr-master-primary,.mr-master-tabs .active{background:#21455d;color:white;border-color:#21455d}.mr-master-status{font-size:12px;color:#527083;margin-top:5px}.mr-master-top,.mr-master-tools,.mr-master-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mr-master-top{justify-content:space-between}.mr-master-top strong{font-size:19px}.mr-master-sub{font-size:12px;color:#647987;margin-top:4px}.mr-master-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.mr-master-tabs button{padding:8px 3px}.mr-master-filter{display:grid;grid-template-columns:1fr 1fr;gap:8px}.mr-master-filter label,.mr-master-form label{display:flex;flex-direction:column;gap:5px;font-size:13px;color:#496174}.mr-master-input{width:100%;box-sizing:border-box;border:1px solid #cad9e3;border-radius:8px;padding:10px;background:white;color:#18374b;font-size:16px;min-height:42px}.mr-master-list{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;border-top:1px solid #e3ebf0}.mr-master-row{padding:11px 3px;border-bottom:1px solid #e3ebf0;display:flex;align-items:center;gap:8px;justify-content:space-between}.mr-master-info{flex:1;min-width:0}.mr-master-name{font-size:15px;font-weight:700;overflow-wrap:anywhere}.mr-master-meta{font-size:12px;color:#607785;margin-top:4px;overflow-wrap:anywhere}.mr-master-row-actions{display:flex;gap:4px;align-items:center;flex-shrink:0}.mr-master-arrow{padding:7px;min-width:34px;font-size:18px;line-height:1}.mr-master-state{font-size:11px;padding:3px 6px;border-radius:10px;background:#eaf5ed;color:#27633c;display:inline-block;margin-left:6px}.mr-master-state.off{background:#f1f2f4;color:#66717c}.mr-master-count{font-size:13px;color:#607785;flex:1}.mr-master-edit{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}.mr-master-form{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}.mr-master-edit-title{font-size:17px;font-weight:750}.mr-master-actions{justify-content:flex-end}.mr-master-note{font-size:13px;color:#526d7c;white-space:pre-wrap;overflow-wrap:anywhere;flex-shrink:0}.mr-master-note.error{color:#a13d2b}.mr-master-empty{padding:30px 8px;text-align:center;color:#607785;font-size:14px}@media(max-width:480px){.mr-master-overlay{padding:5px}.mr-master-panel{height:95dvh;padding:12px;gap:9px}.mr-master-form{grid-template-columns:1fr}.mr-master-row-actions{gap:3px}.mr-master-arrow{min-width:30px;padding:6px}.mr-master-row-actions .mr-master-btn{padding:7px}.mr-master-top strong{font-size:17px}.mr-master-name{font-size:14px}}";
document.head.append(css);
const overlay=node("div",null,"mr-master-overlay");overlay.hidden=true;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","主檔設定");
const panel=node("div",null,"mr-master-panel"),top=node("div",null,"mr-master-top"),heading=node("div"),title=node("strong","主檔設定"),sub=node("div","管理者 3109｜試算表同步","mr-master-sub"),closeBtn=btn("關閉",()=>close());
heading.append(title,sub);top.append(heading,closeBtn);
const tabs=node("div",null,"mr-master-tabs"),filter=node("div",null,"mr-master-filter"),deptFilter=node("select",null,"mr-master-input"),areaFilter=node("select",null,"mr-master-input"),deptLabel=node("label","部門"),areaLabel=node("label","區域");
deptLabel.append(deptFilter);areaLabel.append(areaFilter);filter.append(deptLabel,areaLabel);
const search=node("input",null,"mr-master-input");search.type="search";search.placeholder="搜尋名稱";
const tools=node("div",null,"mr-master-tools"),count=node("span","","mr-master-count"),add=btn("＋ 新增",()=>{if(adminRows)edit(null)}),reload=btn("更新",()=>load());add.classList.add("mr-master-primary");tools.append(count,add,reload);
const list=node("div",null,"mr-master-list"),editBox=node("div",null,"mr-master-edit"),editTitle=node("div","","mr-master-edit-title"),form=node("div",null,"mr-master-form"),actions=node("div",null,"mr-master-actions"),notice=node("div",null,"mr-master-note");
notice.setAttribute("role","status");notice.setAttribute("aria-live","polite");
const save=btn("儲存",()=>saveRow()),cancel=btn("返回清單",()=>edit(undefined));save.classList.add("mr-master-primary");actions.append(cancel,save);editBox.append(editTitle,form);editBox.hidden=actions.hidden=true;
panel.append(top,tabs,filter,search,tools,list,editBox,actions,notice);overlay.append(panel);document.body.append(overlay);
let selectedDept="",selectedArea="";
let masterSessionCache=null;const MASTER_SESSION_TTL=60000;
function note(s,error=false){notice.textContent=s;notice.classList.toggle("error",error)}
function setBusy(v){busy=v;panel.querySelectorAll("button,input,select").forEach(e=>{if(v){e.dataset.wasDisabled=e.disabled?"1":"0";e.disabled=true}else if("wasDisabled" in e.dataset){e.disabled=e.dataset.wasDisabled==="1";delete e.dataset.wasDisabled}});if(!v){closeBtn.disabled=false;reload.disabled=false;add.disabled=!adminRows}}
function close(force=false){if(busy&&!force)return;opened=false;overlay.hidden=true;sessionAtOpen="";adminRows=null;editing=undefined;inputs=[];form.replaceChildren();list.replaceChildren();note("");}
function open(){if(!authorized()||busy)return;sessionAtOpen=window.v10AuthToken_();opened=true;overlay.hidden=false;kind="dept";selectedDept=selectedArea="";search.value="";const hit=masterSessionCache&&masterSessionCache.token===sessionAtOpen&&Date.now()-masterSessionCache.at<MASTER_SESSION_TTL;adminRows=hit?masterSessionCache.rows:null;edit(undefined);renderTabs();if(hit){add.disabled=false;note("已載入本次登入的主檔；可按更新取得最新資料。")}else load()}
function optionList(e,options,current,placeholder){e.replaceChildren();if(placeholder!=null){const o=node("option",placeholder);o.value="";e.append(o)}for(const [v,label] of options){const o=node("option",label||v);o.value=v;e.append(o)}e.value=current||"";return e.value}
function deptOptions(){return (adminRows?.dept||[]).map(r=>[r[0],r[1]||r[0]])}
function areaOptions(d){return (adminRows?.area||[]).filter(r=>r[0]===d).map(r=>[r[1],r[1]])}
function updateFilters(){filter.hidden=kind==="dept";areaLabel.hidden=kind!=="device";deptLabel.style.gridColumn=kind==="device"?"":"1/-1";selectedDept=optionList(deptFilter,deptOptions(),selectedDept,"全部部門");const opts=areaOptions(selectedDept);if(kind==="device"&&!selectedArea&&opts.length===1)selectedArea=opts[0][0];selectedArea=optionList(areaFilter,opts,selectedArea,"請選擇區域");areaFilter.disabled=!selectedDept}
deptFilter.onchange=()=>{selectedDept=deptFilter.value;selectedArea="";updateFilters();renderList()};areaFilter.onchange=()=>{selectedArea=areaFilter.value;renderList()};search.oninput=renderList;
function renderTabs(){tabs.replaceChildren();for(const k of Object.keys(schema)){const b=btn(schema[k].label,()=>{if(busy)return;kind=k;selectedArea="";search.value="";renderTabs();updateFilters();renderList();note("選擇資料後可修改，順序以 ↑ ↓ 調整。")});if(k===kind)b.classList.add("active");tabs.append(b)}}
function rank(r,k=kind){return Number(r[schema[k].sort])||0}
function sameGroup(k,a,b){return k==="dept"||(a[0]===b[0]&&(k!=="device"||a[1]===b[1]))}
function sortedRows(rows,k=kind){return rows.map((r,i)=>({r,i})).sort((a,b)=>rank(a.r,k)-rank(b.r,k)||a.i-b.i).map(x=>x.r)}
function groupFor(r,k=kind){return sortedRows((adminRows?.[k]||[]).filter(x=>sameGroup(k,x,r)),k)}
function rowName(r){return kind==="dept"?r[1]||r[0]:kind==="person"?r[2]:kind==="area"?r[1]:r[2]}
function renderList(){list.replaceChildren();if(!adminRows){count.textContent="";return}if(kind==="device"&&(!selectedDept||!selectedArea)){count.textContent="請選擇部門及區域";list.append(node("div","先選擇部門，再選擇區域，顯示該區設備。","mr-master-empty"));return}const q=search.value.trim().toLowerCase(),rows=sortedRows(adminRows[kind]||[]).filter(r=>(kind==="dept"||!selectedDept||r[0]===selectedDept)&&(kind!=="device"||!selectedArea||r[1]===selectedArea)&&(!q||r.join(" ").toLowerCase().includes(q)));count.textContent="共 "+rows.length+" 筆";if(!rows.length){list.append(node("div","沒有符合的資料","mr-master-empty"));return}for(const r of rows){const item=node("div",null,"mr-master-row"),info=node("div",null,"mr-master-info"),name=node("div",rowName(r),"mr-master-name"),on=r[schema[kind].active]==="是",badge=node("span",on?"啟用":"停用","mr-master-state"+(on?"":" off"));name.append(badge);info.append(name);const meta=kind==="dept"?(r[0]===r[1]?"":"代碼："+r[0]):kind==="device"?r[0]+" / "+r[1]+(r[3]?" · "+r[3]:""):kind==="person"?r[0]+(r[1]?" · 工號 "+r[1]:"")+(r[4]==="是"?" · 特殊作業":""):r[0];if(meta)info.append(node("div",meta,"mr-master-meta"));const controls=node("div",null,"mr-master-row-actions"),group=groupFor(r),at=group.indexOf(r),scoped=kind==="dept"||!!selectedDept&&(kind!=="device"||!!selectedArea);const up=btn("↑",()=>move(r,-1)),down=btn("↓",()=>move(r,1));up.classList.add("mr-master-arrow");down.classList.add("mr-master-arrow");up.title="上移";down.title="下移";up.setAttribute("aria-label",rowName(r)+" 上移");down.setAttribute("aria-label",rowName(r)+" 下移");up.disabled=busy||!!q||!scoped||at===0;down.disabled=busy||!!q||!scoped||at===group.length-1;const modify=btn("修改",()=>edit(r));modify.disabled=busy;controls.append(up,down,modify);item.append(info,controls);list.append(item)}}
function edit(row){if(busy&&row!==undefined)return;editing=row;inputs=[];form.replaceChildren();const isEdit=row!==undefined;[tabs,filter,search,tools,list].forEach(e=>e.hidden=isEdit);editBox.hidden=actions.hidden=!isEdit;if(!isEdit){updateFilters();renderList();return}const def=schema[kind],original=row||def.fields.map((_,i)=>i===def.active?"是":i===def.sort?"0":kind==="person"&&i===4?"否":i===0&&kind!=="dept"?selectedDept:i===1&&kind==="device"?selectedArea:"");editTitle.textContent=(row?"修改":"新增")+def.label;for(let i=0;i<def.fields.length;i++){const label=node("label",def.fields[i]);let e;if(i===def.active||kind==="person"&&i===4){e=node("select",null,"mr-master-input");optionList(e,[["是",i===def.active?"啟用":"允許"],["否",i===def.active?"停用":"不允許"]],original[i],null)}else if(i===0&&kind!=="dept"){e=node("select",null,"mr-master-input");optionList(e,deptOptions(),original[i],"請選擇部門")}else if(i===1&&kind==="device"){e=node("select",null,"mr-master-input");optionList(e,areaOptions(original[0]),original[i],"請選擇區域")}else{e=node("input",null,"mr-master-input");e.value=original[i]||"";if(kind==="dept"&&i===0&&row)e.readOnly=true}inputs.push(e);if(i===def.sort){e.type="hidden";form.append(e);continue}label.append(e);form.append(label)}if(kind==="device")inputs[0].onchange=()=>optionList(inputs[1],areaOptions(inputs[0].value),"","請選擇區域");note(row?"停用資料不會刪除歷史工單。":"新增資料會自動排列於所屬清單最後。");editBox.scrollTop=0}
function nextRank(k,row){const g=groupFor(row,k);const max=g.reduce((m,r)=>Math.max(m,rank(r,k)),0);if(max>=999999)throw Error("排序已達上限，請先調整清單");return String(max+1)}
async function load(){if(busy||!opened)return;setBusy(true);note("讀取主檔中…");try{const r=await request("masterAdminReadV1");if(!opened)return;adminRows=r.rows;masterSessionCache={token:sessionAtOpen,at:Date.now(),rows:adminRows};editing=undefined;renderTabs();edit(undefined);note("已同步。選擇部門及區域後可用 ↑ ↓ 調整順序。");return true}catch(e){note("讀取失敗："+e.message,true);return false}finally{setBusy(false);if(opened&&editing===undefined){updateFilters();renderList()}}}
async function saveRow(){if(busy||editing===undefined)return;const k=kind,old=editing,row=inputs.map(e=>e.value.trim());try{if(!old||!sameGroup(k,old,row))row[schema[k].sort]=nextRank(k,row)}catch(e){note(e.message,true);return}masterSessionCache=null;setBusy(true);note("儲存中…");let ok=false;try{await request("masterAdminSaveV1",{kind:k,row,original:old});ok=true;edit(undefined)}catch(e){note(e.message,true)}finally{setBusy(false)}if(ok&&opened){const [readOk,syncOk]=await Promise.all([load(),refresh()]);note(readOk&&syncOk?"已儲存並同步至主檔。":"已儲存至試算表，但重新讀取或報修選單同步尚未確認，請按更新。",!(readOk&&syncOk))}}
function planMove(group,raw,k,from,to){const wanted=group.slice();[wanted[from],wanted[to]]=[wanted[to],wanted[from]];const ix=schema[k].sort,original=group[from],neighbor=group[to];const rawOrder=new Map(raw.map((r,i)=>[r,i]));const compare=(a,b,overrides)=>((overrides.has(a)?overrides.get(a):rank(a,k))-(overrides.has(b)?overrides.get(b):rank(b,k)))||rawOrder.get(a)-rawOrder.get(b);const works=m=>group.slice().sort((a,b)=>compare(a,b,m)).every((r,i)=>r===wanted[i]);const candidates=new Set([rank(neighbor,k)-1,rank(neighbor,k),rank(neighbor,k)+1,rank(original,k)-1,rank(original,k)+1]);for(const n of candidates){if(n>=0&&n<=999999&&works(new Map([[original,n]])))return [[original,n]]}if(rank(original,k)!==rank(neighbor,k)){const m=new Map([[original,rank(neighbor,k)],[neighbor,rank(original,k)]]);if(works(m))return [...m]}for(let i=0;i<wanted.length;i++){if(i>999999)throw Error("排序上限");}return wanted.map((r,i)=>[r,i+1]).filter(([r,n])=>rank(r,k)!==n)}
async function move(r,delta){if(busy||search.value.trim())return;const k=kind,group=groupFor(r,k),from=group.indexOf(r),to=from+delta;if(from<0||to<0||to>=group.length)return;const changes=planMove(group,adminRows[k],k,from,to);if(changes.length>2&&!confirm("此群組有重複排序，需要重新排列 "+changes.length+" 筆。確定調整？"))return;masterSessionCache=null;setBusy(true);note("調整順序中…");let err="";try{for(const [old,n] of changes){const row=old.slice();row[schema[k].sort]=String(n);await request("masterAdminSaveV1",{kind:k,row,original:old})}}catch(e){err=e.message}finally{setBusy(false)}if(opened){const [readOk,syncOk]=await Promise.all([load(),refresh()]);note(err?"部分排序可能已寫入，"+(readOk?"已重新讀取，請核對：":"重新讀取未成功，請按更新核對：")+err:readOk&&syncOk?"排序已更新。":"排序已寫入，但重新讀取或報修選單同步尚未確認。",!!err||!readOk||!syncOk)}}
renderTabs();edit(undefined);refresh();setInterval(refresh,60000);setInterval(()=>{visibility();if(pending&&!reportProcessing&&(!state.dept||pendingRendered!==pending))apply(pending)},500);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
})();
