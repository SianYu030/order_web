/*
V10 工時同步前端；手動計時需經正式 GS manual-v1 能力確認。
所有計時以 GS 回讀操作 ID 為準，切勿將伺服器金鑰放入 GitHub。
*/
(function(){
  const byId=id=>document.getElementById(id);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  let busy=false,dialogBusy=false,activeTimerAction="",timerUncertain=false;
  const feedback=document.createElement("div");feedback.id="mrTimerFeedbackV67";feedback.hidden=true;feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");feedback.style.cssText="margin:8px 0;padding:10px 12px;border-radius:10px;font-weight:700;font-size:14px;line-height:1.55;overflow-wrap:anywhere";
  byId("repairStatusHint").closest(".current-status-box").after(feedback);
  const actionLabels={start:"開始維修",pause:"停止本次計時",confirmRepair:"確認設備修復",close:"結案",manualDuration:"登錄維修工時",manualStart:"補登開始時間",manualStop:"補登停止時間",manualSegment:"補登維修時段",waitParts:"轉為待料",outsource:"轉為外修",observe:"轉為待觀察"};
  function timerFeedback_(kind,message){
    feedback.hidden=false;feedback.textContent=message;feedback.style.background=kind==="ok"?"#eaf6ee":kind==="warn"?"#fff4e5":"#eef5fb";feedback.style.color=kind==="ok"?"#176843":kind==="warn"?"#865315":"#234e6e";
    feedback.style.border="1px solid "+(kind==="ok"?"#b4d9c4":kind==="warn"?"#e4c28c":"#bfd4e8");
  }
  let closeStage_="";
  const closeFeedbackNode_=document.createElement("div");
  closeFeedbackNode_.hidden=true;closeFeedbackNode_.setAttribute("role","status");closeFeedbackNode_.setAttribute("aria-live","polite");
  closeFeedbackNode_.style.cssText="margin:10px 0;padding:12px;border-radius:10px;font-size:15px;font-weight:750;line-height:1.5;overflow-wrap:anywhere";
  byId("completeRepairBtn").before(closeFeedbackNode_);
  function closeFeedback_(kind,message){
    closeFeedbackNode_.hidden=!message;closeFeedbackNode_.textContent=message;
    closeFeedbackNode_.style.background=kind==="warn"?"#fff4e5":kind==="ok"?"#eaf6ee":"#eef5fb";
    closeFeedbackNode_.style.color=kind==="warn"?"#865315":kind==="ok"?"#176843":"#234e6e";
  }
  function closeProgress_(label,message){closeStage_=label;closeFeedback_("wait",message);syncCompleteButton_();}
  function closeWarning_(message){closeFeedback_("warn",String(message));}
  function timerError_(e){if(!busy)timerFeedback_("warn",String(e?.message||e));}
  function timerActionLabel_(){return actionLabels[activeTimerAction]||"維修資料";}
  function timerLocked_(){return busy||dialogBusy||timerUncertain;}
  function validManualDraft_(){return selectedTimerMode==="manual"&&byId("mrManualMode").value==="manualDuration"&&durationMinutes_()!==null;}
  function canClose_(s){if(!s?.v10Ready||busy||dialogBusy||timerUncertain||savingRepair_||s.status==="已完成")return false;if(s.timeV58){return s.timeV58.verified===true&&(["處理中","待觀察","外修","待結案"].includes(s.status)||(s.status==="待處理"&&validManualDraft_()));}return s.status==="處理中";}
  function canConfirm_(s){return !!(s?.v10Ready&&s.timeV58?.verified&&["處理中","外修","待觀察"].includes(s.status));}
  function timerLockControls_(){
    const locked=timerLocked_();
    for(const id of ["repairStartBtn","repairEndBtn","completeRepairBtn","repairConfirmV58","saveRepairBtn","followConfirm","mrTimerAutoMode","mrTimerManualMode"]){const b=byId(id);if(b&&locked)b.disabled=true;}
    document.querySelectorAll("#repairStatusGrid button").forEach(b=>b.disabled=locked||savingRepair_);
    if(locked&&busy){if(activeTimerAction==="start")byId("repairStartBtn").textContent="正在開始維修…";if(activeTimerAction==="pause")byId("repairEndBtn").textContent="正在停止計時…";}
  }
  function timerConfirm_(title,message,yesText){
    if(timerLocked_())return Promise.resolve(false);
    if(typeof HTMLDialogElement==="undefined"||!HTMLDialogElement.prototype.showModal)return Promise.resolve(confirm(message));
    dialogBusy=true;timerLockControls_();
    const d=document.createElement("dialog");d.setAttribute("aria-label",title);d.style.cssText="box-sizing:border-box;width:min(420px,calc(100% - 32px));max-width:420px;padding:20px;border:1px solid #bfd4e8;border-radius:16px;background:#fff;color:#193b54;box-shadow:0 12px 40px #10273744";
    const heading=document.createElement("h3");heading.textContent=title;heading.style.cssText="margin:0 0 10px;font-size:20px";
    const text=document.createElement("p");text.textContent=message;text.style.cssText="line-height:1.6;margin:0 0 18px";
    const row=document.createElement("div");row.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:10px";
    const cancel=document.createElement("button"),yes=document.createElement("button");for(const b of [cancel,yes]){b.type="button";b.style.cssText="min-height:48px;border-radius:10px;font:inherit;font-weight:750;cursor:pointer";}
    cancel.textContent="取消";cancel.style.background="#edf3f8";cancel.style.color="#234e6e";cancel.style.border="1px solid #bfd4e8";
    yes.textContent=yesText;yes.style.background="#177d49";yes.style.color="#fff";yes.style.border="0";row.append(cancel,yes);d.append(heading,text,row);document.body.appendChild(d);
    return new Promise(resolve=>{let done=false;const finish=value=>{if(done)return;done=true;try{d.close();}catch{}d.remove();dialogBusy=false;updateRepairControls_();syncStopButton_();syncCompleteButton_();syncManual_();byId("saveRepairBtn").disabled=!!savingRepair_;if(byId("followConfirm"))byId("followConfirm").disabled=false;resolve(value);};cancel.onclick=()=>finish(false);yes.onclick=()=>finish(true);d.addEventListener("cancel",e=>{e.preventDefault();finish(false)});try{d.showModal();cancel.focus();}catch{let accepted=false;try{accepted=confirm(message);}catch{}finish(accepted);}});
  }
  // Last verified GS state is safe for a brief period. GS still checks the
  // expected operation ID, so an intervening update cannot be overwritten.
  let latestState=null, latestStateAt=0;

  // Manual timing is enabled only when the authoritative backend advertises support.
  const manualPanel=document.createElement("details");
  manualPanel.hidden=true;manualPanel.style.cssText="margin:10px 0;border:1px solid #c8dcef;border-radius:12px;padding:12px;background:#f8fbfe";
  manualPanel.innerHTML='<summary style="font-weight:700;cursor:pointer;color:#184a70">手動補登維修時間</summary>'+
    '<div style="display:grid;gap:9px;margin-top:12px">'+
    '<select id="mrManualMode" hidden aria-hidden="true" tabindex="-1"><option value="manualDuration">實際工時</option><option value="manualSegment">完整時段</option><option value="manualStop">停止計時</option></select>'+
    '<div id="mrManualDurationBox" hidden><div style="font-weight:800;margin-bottom:8px">本次維修工時</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">'+
    '<label style="font-weight:750;min-width:0">小時<input id="mrManualHours" type="text" inputmode="numeric" maxlength="2" placeholder="0" style="box-sizing:border-box;width:100%;min-height:48px;font-size:24px;font-weight:800;text-align:center"></label>'+
    '<label style="font-weight:750;min-width:0">分鐘<input id="mrManualMinutes" type="text" inputmode="numeric" maxlength="4" placeholder="0" style="box-sizing:border-box;width:100%;min-height:48px;font-size:24px;font-weight:800;text-align:center"></label></div>'+
    '<small>只填本次實際新增工時，已扣除休息及等待；停機時間另計。</small></div>'+
    '<div id="mrManualClockBox"><div style="font-size:13px;font-weight:650;color:#45627a">24 小時制，直接輸入 0830 或 08:30</div>'+
    '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px">'+
    '<label id="mrManualStartLabel" style="min-width:0;font-weight:750">開始時間<input id="mrManualStartAt" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="0830" style="box-sizing:border-box;width:100%;min-height:48px;font-size:24px;font-weight:800;text-align:center;font-variant-numeric:tabular-nums;margin-top:5px"></label>'+
    '<label id="mrManualStopLabel" style="min-width:0;font-weight:750">結束時間<input id="mrManualStopAt" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="1730" style="box-sizing:border-box;width:100%;min-height:48px;font-size:24px;font-weight:800;text-align:center;font-variant-numeric:tabular-nums;margin-top:5px"></label></div>'+
    '<div id="mrManualDateSummary" style="font-size:13px;color:#45627a"></div>'+
    '<details id="mrManualDates"><summary style="cursor:pointer;color:#184a70;font-size:14px;font-weight:700">補登其他日期／跨日</summary>'+
    '<div style="display:grid;gap:8px;margin-top:8px"><label id="mrManualStartDateLabel">開始日期<input id="mrManualStartDate" type="date" style="width:100%;min-height:44px"></label>'+
    '<label id="mrManualStopDateLabel">結束日期<input id="mrManualStopDate" type="date" style="width:100%;min-height:44px"></label></div></details></div>'+
    '<div id="mrManualPreview" role="status" style="font-size:13px;color:#184a70"></div>'+
    '<small id="mrManualSaveHint">儲存時一併記錄。</small></div>';
  byId("repairWork").closest(".work-box").after(manualPanel);
  const autoGrid=byId("repairStartBtn").closest(".time-grid");
  const modeBar=document.createElement("div");
  modeBar.id="mrTimerModeBar";modeBar.setAttribute("role","group");modeBar.setAttribute("aria-label","維修時間登記方式");
  modeBar.style.cssText="display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:8px 0 12px";
  modeBar.innerHTML='<button type="button" id="mrTimerAutoMode" aria-pressed="true">自動計時</button><button type="button" id="mrTimerManualMode" aria-pressed="false">手動輸入</button>';
  autoGrid.before(modeBar);
  const modeHint=document.createElement("div");modeHint.id="mrTimerModeHint";modeHint.style.cssText="font-size:14px;font-weight:800;color:#244761;margin:0 0 8px;border-left:4px solid #2586c5;padding-left:8px";modeBar.after(modeHint);
  const workBox=byId("repairWork").closest(".work-box");
  const timerLayout=document.createElement("div");timerLayout.id="mrTimerLayout";modeHint.after(timerLayout);
  const workCol=document.createElement("div");workCol.id="mrTimerWorkCol";timerLayout.append(workCol,byId("repairDowntimeV58"));workCol.append(workBox,autoGrid,manualPanel);
  const layoutCss=document.createElement("style");layoutCss.textContent="#mrTimerLayout{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;align-items:start}#mrTimerWorkCol{min-width:0}#repairDetailCard #mrTimerLayout .work-box,#repairDetailCard #mrTimerLayout #repairDowntimeV58{margin-top:0}#repairDetailCard #mrTimerLayout #repairDowntimeV58{overflow-wrap:anywhere}#mrTimerModeBar button:disabled{opacity:.5;cursor:not-allowed!important}#repairDetailCard #repairConfirmV58:not(:disabled){background:#177d49!important;color:#fff!important}#repairDetailCard #repairConfirmV58:disabled{opacity:.5;cursor:not-allowed}@media(min-width:1100px){#mrTimerLayout{grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)}#mrTimerLayout #repairDowntimeV58[hidden]{display:none}#mrTimerLayout:has(#repairDowntimeV58[hidden]){grid-template-columns:minmax(0,1fr)}}";document.head.append(layoutCss);
  manualPanel.querySelector("summary").style.display="none";
  let manualSupported=false,selectedTimerMode="auto";
  function chooseTimerMode_(mode){
    selectedTimerMode=mode==="manual"&&manualSupported?"manual":"auto";
    const manual=selectedTimerMode==="manual";
    autoGrid.style.display=manual?"none":"";
    manualPanel.hidden=!manual;manualPanel.open=manual;
    modeBar.style.display=manualSupported?"grid":"none";
    modeHint.hidden=!manualSupported;modeHint.textContent="目前模式："+(manual?"手動輸入":"自動計時");
    for(const [id,active] of [["mrTimerAutoMode",!manual],["mrTimerManualMode",manual]]){
      const btn=byId(id);btn.setAttribute("aria-pressed",String(active));
      const label=id==="mrTimerAutoMode"?"自動計時":"手動輸入";
      btn.textContent=(active?"✓ ":"")+label+(active?"（已選取）":"");
      btn.style.cssText="min-height:52px;border-radius:10px;border:2px solid "+(active?"#2586c5":"#cbd8e2")+";font-weight:800;font-size:15px;cursor:pointer;padding:8px 4px;line-height:1.4;background:"+(active?"#142c3b;color:#fff;box-shadow:0 0 0 2px #d5eafa":"#f5f8fb;color:#184a70");
    }
    const schedule=workBox.querySelector("span");if(schedule)schedule.hidden=manual;
    if(manual){manualPreview_();const note=byId("v10TimerNotice");if(note)note.textContent="手動登錄模式";}else if(latestState&&repairState.store)renderWork();
  }
  byId("mrTimerAutoMode").onclick=()=>{if(busy||savingRepair_)return;if(selectedTimerMode==="manual"&&byId("mrManualMode").value==="manualDuration"&&(byId("mrManualHours").value.trim()||byId("mrManualMinutes").value.trim())){if(!confirm("尚有未儲存的手動工時，確定捨棄並切換？"))return;resetManualFields_();}chooseTimerMode_("auto");};
  byId("mrTimerManualMode").onclick=()=>{if(!busy&&!savingRepair_)chooseTimerMode_("manual");};
  let manualOrder="";
  const manualModes=["manualStart","manualStop","manualSegment","manualDuration"];
  const taipeiLocal=ms=>new Date(ms+8*3600000).toISOString().slice(0,16);
  function clockHHMM_(value){
    const s=String(value||"").trim();
    const m=/^(\d{1,2}):(\d{2})$/.exec(s)||/^(\d{1,2})(\d{2})$/.exec(s);
    if(!m||Number(m[1])>23||Number(m[2])>59)return "";
    return m[1].padStart(2,"0")+":"+m[2];
  }
  function localManualAt_(dateId,timeId){
    const date=byId(dateId).value,clock=clockHHMM_(byId(timeId).value);
    return /^\d{4}-\d{2}-\d{2}$/.test(date)&&clock?date+"T"+clock:"";
  }
  function durationMinutes_(){
    const h=byId("mrManualHours").value.trim(),m=byId("mrManualMinutes").value.trim();
    if(!/^\d*$/.test(h)||!/^\d*$/.test(m)||(!h&&!m))return null;
    const n=Number(h||0)*60+Number(m||0);return Number.isSafeInteger(n)&&n>=1&&n<=1440?n:null;
  }
  function resetManualFields_(){
    byId("mrManualHours").value="";byId("mrManualMinutes").value="";
    const local=taipeiLocal(Date.now()),day=local.slice(0,10);
    byId("mrManualStartAt").value="";
    byId("mrManualStopAt").value=local.slice(11,16);
    byId("mrManualStartDate").value=day;byId("mrManualStopDate").value=day;
    byId("mrManualDates").open=false;
  }
  function manualReset_(){
    manualSupported=false;chooseTimerMode_("auto");manualOrder="";
    resetManualFields_();
    byId("mrManualPreview").textContent="";
  }
  function manualPayload_(){
    const mode=byId("mrManualMode").value;
    if(mode==="manualDuration")return {mode,manualMinutes:durationMinutes_(),manualReason:"手動登錄實際維修工時"};
    return {mode,manualStartAt:mode==="manualStop"?"":localManualAt_("mrManualStartDate","mrManualStartAt"),manualStopAt:mode==="manualStart"?"":localManualAt_("mrManualStopDate","mrManualStopAt"),manualReason:"手動輸入維修時間"};
  }
  function manualPreview_(){
    const x=manualPayload_(),r=latestState;
    const duration=x.mode==="manualDuration";
    byId("mrManualDurationBox").hidden=!duration;byId("mrManualClockBox").hidden=duration;
    byId("mrManualSaveHint").textContent=duration?"登錄日期："+taipeiLocal(Date.now()).slice(0,10)+"；儲存或確認修復時記錄。":"自動扣除午休及非計時時段，儲存或結案時一併記錄。";
    if(duration){syncCompleteButton_();const n=x.manualMinutes,fmt=v=>Math.floor(v/60)+"時"+String(v%60).padStart(2,"0")+"分";const saved=Math.floor(Math.max(0,Number(r?.accumulatedMs)||0)/60000);byId("mrManualPreview").textContent=n===null?"請輸入本次維修小時或分鐘":"本次新增："+fmt(n)+"　｜　儲存後累計："+fmt(saved+n);return;}
    const date=v=>v?new Date(v+":00+08:00").getTime():NaN;
    const start=x.mode==="manualStop"?Date.parse(r?.activeStartIso||""):date(x.manualStartAt);
    const stop=x.mode==="manualStart"?Date.now():date(x.manualStopAt);
    const today=taipeiLocal(Date.now()).slice(0,10);
    byId("mrManualStartDate").max=today;byId("mrManualStopDate").max=today;
    byId("mrManualStartLabel").hidden=x.mode==="manualStop";
    byId("mrManualStopLabel").hidden=x.mode==="manualStart";
    byId("mrManualStartDateLabel").hidden=x.mode==="manualStop";
    byId("mrManualStopDateLabel").hidden=x.mode==="manualStart";
    const a=x.mode==="manualStop"&&Number.isFinite(start)?taipeiLocal(start).slice(0,10):byId("mrManualStartDate").value;
    const b=x.mode==="manualStart"?today:byId("mrManualStopDate").value;
    byId("mrManualDateSummary").textContent="維修日期："+(a===b?a:a+" 至 "+b);
    
    byId("mrManualPreview").textContent=Number.isFinite(start)&&Number.isFinite(stop)&&stop>start&&stop<=Date.now()?
      (x.mode==="manualStart"?"補登至目前的預估有效工時：":"本次有效維修工時：")+Math.floor(v10ScheduledWorkMs_(start,stop)/60000)+" 分鐘":"請輸入有效的維修時間";
  }
  function syncManual_(){
    const s=repairState.store,r=latestState,id=repairState.order?.no||"";
    const allowed=!!(s?.v10Ready&&r?.orderNo===id&&r.manualTimerVersion==="manual-v1"&&s.status!=="已完成"&&s.status!=="待結案");
    manualSupported=allowed;chooseTimerMode_(selectedTimerMode);if(!allowed){syncCompleteButton_();return;}
    const select=byId("mrManualMode"),active=!!s.activeStart,old=select.value;
    const duration=r.manualDurationVersion==="duration-v1";
    byId("mrTimerAutoMode").disabled=busy||savingRepair_;
    byId("mrTimerManualMode").disabled=busy||savingRepair_||(duration&&(active||!["待處理","處理中"].includes(s.status)));
    if(duration&&(active||!["待處理","處理中"].includes(s.status))&&selectedTimerMode==="manual")chooseTimerMode_("auto");
    for(const option of select.options)option.disabled=duration?option.value!=="manualDuration":active?option.value!=="manualStop":!["manualSegment","manualStart"].includes(option.value);
    if(manualOrder!==id){manualOrder=id;resetManualFields_();}
    select.value=duration?"manualDuration":active?"manualStop":old==="manualStart"?"manualStart":"manualSegment";
    for(const id of ["mrManualMode","mrManualStartAt","mrManualStopAt","mrManualStartDate","mrManualStopDate","mrManualHours","mrManualMinutes"])byId(id).disabled=busy||savingRepair_;
    manualPreview_();
  }
  ["mrManualMode","mrManualStartAt","mrManualStopAt","mrManualStartDate","mrManualStopDate","mrManualHours","mrManualMinutes"].forEach(id=>byId(id).addEventListener("input",manualPreview_));
  ["mrManualStartAt","mrManualStopAt"].forEach(id=>byId(id).addEventListener("blur",()=>{const el=byId(id),clock=clockHHMM_(el.value);if(clock)el.value=clock;manualPreview_();}));
  manualPanel.addEventListener("toggle",()=>{if(manualPanel.open)manualPreview_();});
  // Apply manual timing only on the existing save or close action.
  async function saveManualIfSelected_(){
    if(selectedTimerMode!=="manual")return;
    const r=latestState,s=repairState.store,id=repairState.order?.no;
    if(busy||!s?.v10Ready||r?.orderNo!==id||r.manualTimerVersion!=="manual-v1"||s.status==="已完成")throw Error("工時狀態尚未確認，請重新開啟工單");
    const {mode,...extra}=manualPayload_();
    if(mode==="manualDuration"){
      if(r.manualDurationVersion!=="duration-v1"||r.activeStartIso)throw Error("請先停止自動計時並確認工單狀態");
      if(!byId("mrManualHours").value.trim()&&!byId("mrManualMinutes").value.trim())return;
      if(extra.manualMinutes===null)throw Error("請輸入 1 至 1440 分鐘的有效工時");
      await op(mode,"","",extra);resetManualFields_();manualPreview_();return;
    }
    const start=mode==="manualStop"?Date.parse(r.activeStartIso||""):Date.parse(extra.manualStartAt+":00+08:00");
    const stop=mode==="manualStart"?Date.now():Date.parse(extra.manualStopAt+":00+08:00");
    if(!Number.isFinite(start)||!Number.isFinite(stop)||stop<=start||start>Date.now()||stop>Date.now())throw Error("請確認起訖時間，不可輸入未來時間，停止須晚於開始");
    const mr=/^MR(\d{4})(\d{2})(\d{2})\d{2}$/.exec(id);
    if(!mr||taipeiLocal(start).slice(0,10)<mr[1]+"-"+mr[2]+"-"+mr[3])throw Error("補登不得早於報修日期");
    if(mode!=="manualStop"&&r.activeStartIso)throw Error("已有進行中計時，請先停止");
    if(mode!=="manualStop"&&r.lastStopIso&&start<Date.parse(r.lastStopIso))throw Error("開始時間不得早於上次停止時間");
    if(mode!=="manualStop"&&!r.lastStopIso&&(Number(r.accumulatedMs)>0||r.firstStartIso||(!r.timerEnabled&&(r.startDisplay||!/^$|^0時\s*0+分$/.test(r.workDisplay||"")))))throw Error("既有維修時段不完整，請先核對歷史工時");
    await op(mode,"","",extra);
    resetManualFields_();
    chooseTimerMode_("auto");
  }
  async function read(orderNo,timeoutMs=20000){
    const r=await jsonp_("timerState",{orderNo},timeoutMs);
    if(!r||!r.ok||r.orderNo!==orderNo||
       !String(r.timerVersion||"").startsWith("V10-timer-")){
      throw new Error("GS V10 尚未部署／版本不符，已禁止修改工單");
    }
    return r;
  }
  function syncStopButton_(){
    const btn=byId("repairEndBtn"),s=repairState.store;
    if(!btn||!s)return;
    btn.textContent=s.status==="已完成"?"✓ 已結案":
      s.activeStart?"■ 結束本次計時":
      s.firstStart?"⏸ 已暫停":"⏸ 尚未開始";
  }
  function syncCompleteButton_(){
    const s=repairState.store,btn=byId("completeRepairBtn");
    if(!btn||!s)return;
    // A close operation is available only after a verified V10 read,
    // never while another timer write is in flight.
    btn.disabled=!canClose_(s);
    btn.textContent=closeStage_|| (s.status==="已完成"?"✓ 已完成結案":s.status==="待結案"?"✓ 正式結案":"✓ 維修完成・結案");
    const note=btn.nextElementSibling;if(note?.classList.contains("complete-note"))note.textContent=s.status==="待料"?"待料工單請先恢復維修；完成後再結案。":s.status==="待處理"?"請先開始維修或輸入本次實際工時。":s.status==="已完成"?"本工單已正式結案。":"確認設備已修復並填寫維修內容後，即可結案。";
    const confirmBtn=byId("repairConfirmV58");if(confirmBtn){confirmBtn.hidden=!s.timeV58;confirmBtn.disabled=timerLocked_()||savingRepair_||!canConfirm_(s);}
    if(s.timeV58&&(!s.timeV58.verified||s.status==="待結案")){byId("repairStartBtn").disabled=true;byId("repairEndBtn").disabled=true;}
  }
  function validateRepairFields_(){
    const type=byId("repairTypeSelect").value;
    const classification=byId("repairClassSelect").value;
    if(!type){
      timerFeedback_("warn","請先選擇維修類型，再儲存或結案。");
      byId("repairTypeSelect").focus();
      return false;
    }
    if(type==="故障維修"&&!classification){
      timerFeedback_("warn","維修類型是「故障維修」，請先選擇故障分類。");
      byId("repairClassSelect").focus();
      return false;
    }
    if(!byId("repairContent").value.trim()){
      timerFeedback_("warn","結案前請填寫維修內容，說明本次實際完成的工作。");
      byId("repairContent").focus();
      return false;
    }
    return true;
  }
  function appendLocalOperation_(event,r){
    const s=repairState.store;
    if(!s||!Array.isArray(s.timeline))return;
    const label={
      start:"開始／恢復維修",pause:"結束本次計時",
      waitParts:"待料",outsource:"外修",observe:"待觀察",close:"維修完成・結案",manualStart:"手動開始",manualStop:"手動停止",manualSegment:"手動補登維修時段",manualDuration:"手動登錄維修工時",confirmRepair:"確認設備修復・待結案"
    }[event];
    if(!label||s.timeline.some(x=>x.operationId===r.lastOperationId))return;
    const raw=(event==="manualDuration"?"":event==="start"?r.activeStartIso:r.lastStopIso)||"";
    const at=raw?new Date(raw):new Date();
    s.timeline.push({
      operationId:r.lastOperationId,
      at:Number.isNaN(at.getTime())?formatStamp(new Date()):formatStamp(at),
      title:"已確認："+label,
      detail:"本次網頁操作已由後端操作 ID 驗證"
    });
    renderTimeline();
  }
  function present(r){
    const o=repairState.order,s=repairState.store;
    if(!o||!s||o.no!==r.orderNo||(o.photoEpoch&&r.photoEpoch!==o.photoEpoch))return;
    if(r.timeV58?.pending){if(!busy){s.v10Ready=false;timerUncertain=true;timerFeedback_("warn","維修資料正在核對，請重新開啟工單確認。");timerLockControls_();}return;}
    latestState=r;latestStateAt=Date.now();
    s.v10Ready=true;s.status=r.status;s.timeV58=r.timeV58||null;
    s.productionDownV70=null;renderDowntimeV58_();
    void prepareProductionDownV70_(o,s,r);
    repairState.status=r.status;o.status=r.status;
    o.start=r.startDisplay||"";o.end=r.completedDisplay||"";o.work=r.workDisplay||"";
    o.photoEpoch=r.photoEpoch||o.photoEpoch||"";
    s.activeStart=r.activeStartIso?new Date(r.activeStartIso):null;
    s.firstStart=r.firstStartIso?new Date(r.firstStartIso):
      (r.startDisplay?parseOrderTime_(o.time,r.startDisplay):null);
    s.end=r.lastStopIso?new Date(r.lastStopIso):null;
    s.workMs=r.timerEnabled?Math.max(0,Number(r.accumulatedMs)||0):0;
    if(!r.timerEnabled){
      const m=String(r.workDisplay||"").match(/^(\d+)時\s*(\d+)分$/);
      if(m)s.workMs=(Number(m[1])*60+Number(m[2]))*60000;
    }
    s.workMinutes=Math.floor(s.workMs/60000);
    byId("repairStart").textContent=r.startDisplay||"--:--";
    // A running segment has no stop time yet. Do not show a previous pause
    // timestamp beside the active timer, which looks like a delayed update.
    byId("repairEnd").textContent=r.activeStartIso?"--:--":
      (r.completedDisplay||(s.end?formatHM(s.end):"--:--"));
    saveLiveOrdersCache_();buildRepairStatus();updateRepairControls_();
    // updateRepairControls_ only updates the pause button disabled state,
    // not its text. An earlier "stopping..." label must never get stuck.
    if(!busy){
      syncStopButton_();
      syncCompleteButton_();
    }
    renderWork();renderTrackingOverview();syncManual_();timerLockControls_();
  }
  async function refresh(id){const order=repairState.order,r=await read(id);if(repairState.order!==order)throw Error("工單已切換");present(r);return r;}
  // Individual GS login is required; no shared timer key in browser.
  async function op(event,detail="",nextDate="",extra={}){
    if(timerLocked_())throw Error("維修操作尚待確認，請勿重複送出。");
    const order=repairState.order;
    if(!order||!order._live||!currentRepairUser)throw Error("請先登入並選擇正式工單");
    busy=true;activeTimerAction=event;timerLockControls_();
    const clickedAt=Date.now();
    let confirmed=false,refreshFailed=false,pendingKey="",pending=null,matchedResponse=null,writeRejected=false,rejectionMessage="";
    const id=order.no;
    const sameOrder=()=>repairState.order===order&&repairState.order?.no===id;
    const matches=r=>r?.ok===true&&r.orderNo===id&&(!order.photoEpoch||r.photoEpoch===order.photoEpoch)&&String(r.timerVersion||"").startsWith("V10-timer-")&&r.lastOperationId===pending?.operationId&&(!r.timeV58||r.timeV58.verified===true);
    function accept(state){
      if(!sameOrder()||!matches(state))throw Error("工單操作結果尚未確認。");
      present(state);sessionStorage.removeItem(pendingKey);appendLocalOperation_(event,state);
      if(event==="close"){const current=repairState.store;current.type=byId("repairTypeSelect").value;current.classification=byId("repairClassSelect").value;current.content=byId("repairContent").value.trim();current.note=byId("repairNote").value.trim();current.technician=currentRepairUser;Object.assign(order,{type:current.type,classification:current.classification,content:current.content,note:current.note,technician:current.technician});saveLiveOrdersCache_();}
      confirmed=true;timerUncertain=false;timerFeedback_("ok",timerActionLabel_()+"已確認。");console.info("[V10 timer]",event,"verified",Date.now()-clickedAt,"ms");return {...state,relayEventId:event!=="close"&&pending.relaySelection?pending.operationId:""};
    }
    const ctrls=["repairStartBtn","repairEndBtn","completeRepairBtn"];
    ctrls.forEach(x=>byId(x).disabled=true);syncManual_();
    // The button itself reacts immediately, without pretending the GS write
    // succeeded. A verified reply remains required before status changes.
    const actionButtonId=event==="start"?"repairStartBtn":
      event==="pause"?"repairEndBtn":null;
    if(actionButtonId){
      byId(actionButtonId).textContent=event==="start"?
        "⏳ 正在開始維修…":"⏳ 正在停止計時…";
    }
    timerFeedback_("wait",timerActionLabel_()+"：正在同步，請稍候。");
    try{
      // Reuse the last confirmed state even after eight seconds. The GS
      // expectedLastOperationId guard rejects concurrent edits, so this
      // avoids a redundant network read on most clicks without bypassing
      // server concurrency validation.
      let before=latestState && latestState.orderNo===id && (!order.photoEpoch||latestState.photoEpoch===order.photoEpoch) ? latestState : await refresh(id);
      if(!sameOrder()||(order.photoEpoch&&before.photoEpoch!==order.photoEpoch))throw Error("工單已變更，請重新開啟。");
      if(before.status==="已完成")throw Error("工單已結案");
      const sessionToken=v10AuthToken_();
      pendingKey="repairV10Pending:"+id+":"+(order.photoEpoch||"legacy")+":"+event;
      try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||"null");}catch(e){}
      const isManual=manualModes.includes(event);
      if(pending?.operationId){
        before=await read(id,12000);
        if(order.photoEpoch&&before.photoEpoch!==order.photoEpoch)throw Error("工單已變更，請重新開啟。");
        if(before.lastOperationId===pending.operationId&&(!before.timeV58||before.timeV58.verified)){
          return accept(before);
        }
        if((before.lastOperationId||"")!==pending.expectedLastOperationId&&before.lastOperationId!==pending.operationId){sessionStorage.removeItem(pendingKey);present(before);throw Error("工單狀態已更新，已重新同步，請確認後再操作。");}
        else if(isManual&&JSON.stringify(pending.manualPayload)!==JSON.stringify(extra))throw Error("前次補登尚未確認，請以相同時間與原因重試，勿改成另一時段");
      }
      if(!pending||!pending.operationId){
        pending={operationId:(typeof crypto!=="undefined"&&crypto.randomUUID)?crypto.randomUUID():
          "op_"+Date.now()+"_"+Math.floor(Math.random()*1000000),
          expectedLastOperationId:before.lastOperationId||"",relaySelection:extra.lineMode==="relay-v2"?{lineMode:extra.lineMode,lineNotify:extra.lineNotify,linePhotoCount:extra.linePhotoCount,lineVideoCount:extra.lineVideoCount,photoEpoch:extra.photoEpoch}:null};
        if(isManual)pending.manualPayload={...extra};
        sessionStorage.setItem(pendingKey,JSON.stringify(pending));
      }
      // Send exactly one POST. The verified JSON response can complete the
      // action immediately; CORS/network failure only triggers read-back.
      // Never resend merely because the response is inaccessible.
      const never=new Promise(()=>{});
      const writeRequest=fetch(SYNC_API_URL,{method:"POST",mode:"cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",
        headers:{"Content-Type":"text/plain;charset=utf-8"},
        body:JSON.stringify({action:"timerAction",orderNo:id,timerEvent:event,
          operationId:pending.operationId,expectedLastOperationId:pending.expectedLastOperationId,photoEpoch:order.photoEpoch||"",
          technician:currentRepairUser,sessionToken,detail,nextDate,...extra,...(pending.manualPayload||{}),...(pending.relaySelection||{}),
          ...(event==="close"?{lineMode:"",lineNotify:"0",linePhotoCount:"0",lineVideoCount:"0"}:{})})})
        .then(async r=>r.ok?await r.json():null).then(r=>{if(matches(r)){matchedResponse=r;return r;}if(r?.ok===false){writeRejected=true;rejectionMessage=String(r.error||r.message||"").slice(0,160);}return null;}).catch(()=>null);
      const direct=writeRequest.then(r=>r||never);
      let state=await Promise.race([direct,wait(1600).then(()=>null)]);
      const deadline=Date.now()+30000;
      for(let i=0;i<12&&Date.now()<deadline;i++){
        if(!state){
          if(i>0)state=await Promise.race([direct,wait(Math.min(600+i*180,1300)).then(()=>null)]);
          if(!state)state=matchedResponse||await Promise.race([direct,read(id,Math.max(1500,Math.min(9000,deadline-Date.now()))).catch(()=>null)]);
        }
        if(!state)continue;
        if(matches(state))return accept(state);
        if(writeRejected&&state?.ok===true&&state.orderNo===id&&(!order.photoEpoch||state.photoEpoch===order.photoEpoch)&&(!state.timeV58||state.timeV58.verified===true)){
          if(sameOrder())present(state);
          if(state.lastOperationId&&state.lastOperationId!==pending.expectedLastOperationId&&state.lastOperationId!==pending.operationId)sessionStorage.removeItem(pendingKey);
          timerUncertain=true;throw Error("本次操作未完成："+(rejectionMessage||"後端尚未確認")+"。已核對目前狀態，請重新開啟工單。");
        }
        // A concurrent read may observe an earlier or partially committed write.
        // Do not claim another person changed the order before the final read.
        state=null;
      }
      const finalState=matchedResponse||await read(id,8000).catch(()=>null);
      if(matches(finalState))return accept(finalState);
      if(sameOrder()&&finalState?.ok===true)present(finalState);
      timerUncertain=true;throw Error("本次操作尚未取得確認，請重新開啟工單核對，勿重複送出。");
    }finally{
      // Success is already confirmed by operation ID and fully rendered.
      // Re-reading the same order here caused a needless extra GS round-trip.
      if(!confirmed&&!timerUncertain){
        try{
          if(repairState.order&&repairState.order.no===id){
            const state=await read(id,8000);
            present(state);
          }
        }catch(e){
          refreshFailed=true;
          ctrls.forEach(x=>byId(x).disabled=true);
          byId("repairStatusHint").textContent="⚠️ V10 連線未確認："+e.message;
        }
      }
      busy=false;activeTimerAction="";
      // Restore button labels after both verified success and recoverable
      // failure. Keep controls disabled when backend status cannot be read.
      if(!refreshFailed&&repairState.order&&repairState.order.no===id){
        updateRepairControls_();
        syncStopButton_();
        // Unconfirmed timer operations must not enable final closure.
        syncCompleteButton_();
        // A verified refreshed state determines whether closure is allowed.
      }
      if(refreshFailed){timerUncertain=true;manualSupported=false;chooseTimerMode_("auto");}else syncManual_();
      if(!savingRepair_&&!timerUncertain){byId("saveRepairBtn").disabled=false;if(byId("followConfirm"))byId("followConfirm").disabled=false;}
      timerLockControls_();
    }
  }
  byId("repairBack").addEventListener("click",e=>{if(closeStage_){e.preventDefault();e.stopImmediatePropagation();}},true);
  const oldOpen=openRepairOrder;
  openRepairOrder=function(o){
    if(busy||dialogBusy||savingRepair_){return;}closeStage_="";closeFeedback_("wait","");timerUncertain=false;latestState=null;feedback.hidden=true;manualReset_();oldOpen(o);if(!savingRepair_)byId("saveRepairBtn").disabled=false;if(byId("followConfirm"))byId("followConfirm").disabled=false;
    if(repairState.store)repairState.store.timeV58=null;renderDowntimeV58_();
    if(!repairState.store)return;
    repairState.store.v10Ready=false;
    ["repairStartBtn","repairEndBtn","completeRepairBtn"].forEach(x=>byId(x).disabled=true);
    refresh(o.no).catch(e=>{
      if(repairState.order&&repairState.order.no===o.no){
        byId("repairStatusHint").textContent="⚠️ "+e.message;
        ["repairStartBtn","repairEndBtn","completeRepairBtn"].forEach(x=>byId(x).disabled=true);
      }
    });
  };
  function productionDownBaseV70_(d){
    if(!d?.verified||!Number.isSafeInteger(d.asOf)||!Number.isSafeInteger(d.downtimeMs)||d.downtimeMs<0)return null;
    if(d.activeDown){
      if(!Number.isSafeInteger(d.downStart)||d.downStart>d.asOf)return null;
      if(d.downtimeMs===d.asOf-d.downStart)return v10ScheduledWorkMs_(d.downStart,d.asOf);
      return null;
    }
    return d.downtimeMs===0?0:null;
  }
  async function prepareProductionDownV70_(order,store,r){
    const d=r.timeV58;if(!d?.verified)return;
    const valid=()=>repairState.order===order&&repairState.store===store&&store.timeV58===d;
    const base=productionDownBaseV70_(d);
    if(base!==null){store.productionDownV70={d,base};renderDowntimeV58_();return;}
    try{
      if(!r.photoEpoch||!window.maintenanceReport?.readProductionDownV70)throw Error("停機區段尚未取得");
      const amount=await window.maintenanceReport.readProductionDownV70(r.orderNo,r.photoEpoch,d,valid);
      if(!valid())return;
      store.productionDownV70={d,base:amount};renderDowntimeV58_();
    }catch(e){if(valid()){store.productionDownV70={d,error:true};renderDowntimeV58_();}}
  }
  function renderDowntimeV58_(){
    const s=repairState.store,card=byId("repairDowntimeV58"),v=byId("repairDowntimeValueV58"),hint=byId("repairDowntimeHintV58");
    if(!card||!v||!hint)return;
    const d=s?.timeV58;card.hidden=!window.__mrTimeV58Ready&&!d;
    if(!d||!d.verified){v.textContent="--:--:--";hint.textContent=d?.pending?"前次操作尚未核對，請重新整理":"此工單尚無可核對的停機區段";return;}
    const p=s.productionDownV70?.d===d?s.productionDownV70:null;
    const base=p?.base??productionDownBaseV70_(d);
    if(base===null){v.textContent="--:--:--";hint.textContent=p?.error?"停機區段未取得，請重新開啟工單":"正在核對停機區段…";return;}
    const now=Math.max(Date.now(),d.asOf);
    const seconds=Math.floor((base+(d.activeDown?v10ScheduledWorkMs_(d.asOf,now):0))/1000);
    v.textContent=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0")).join(":");
    card.style.background=d.activeDown?"#fff5f5":"#eff8f2";card.style.color=d.activeDown?"#a32b2b":"#176843";
    const time=new Date(now+8*3600000),minute=time.getUTCHours()*60+time.getUTCMinutes();
    const inShift=(minute>=480&&minute<720)||(minute>=780&&minute<1020);
    hint.textContent=(d.activeDown?(inShift?"停機計時中（待料／外修仍累計）":minute>=720&&minute<780?"午休暫停，13:00 自動續算":"非上班時段暫停，08:00 自動續算"):(d.downtimeMs>0?"設備已復機，停機計時停止":"未記錄停機"))+"｜08:00–12:00、13:00–17:00";
  }
  setInterval(()=>{if(!byId("repairDetailCard").classList.contains("hidden"))renderDowntimeV58_()},1000);
  byId("repairConfirmV58").onclick=async()=>{
    const s=repairState.store;if(!s?.timeV58?.verified)return;
    const text=s.status==="外修"?"請確認外包廠商已完成維修，並且設備已驗收正常。":"請確認設備確實已修復且能正常運轉。";
    if(savingRepair_||timerLocked_()||!await timerConfirm_("確認設備修復",text+" 確認後將停止停機及維修計時，工單仍未結案。","確認修復"))return;
    try{if(selectedTimerMode==="manual"&&byId("mrManualMode").value==="manualDuration")await saveManualIfSelected_();await op("confirmRepair","","",{repairVerified:true,outsourceCompleted:s.status==="外修"});}catch(e){timerError_(e);}
  };
  function v10ScheduledWorkMs_(start,end){
    const a=new Date(start).getTime(),b=new Date(end).getTime();
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return 0;
    const DAY=86400000,HOUR=3600000,TPE=8*HOUR;
    let sum=0,midnight=Math.floor((a+TPE)/DAY)*DAY-TPE;
    for(;midnight<b;midnight+=DAY){
      for(const [from,to] of [[8,12],[13,17]]){
        sum+=Math.max(0,Math.min(b,midnight+to*HOUR)-Math.max(a,midnight+from*HOUR));
      }
    }
    return sum;
  }
  renderWork=function(){
    const s=repairState.store;if(!s)return;
    const running=s.activeStart?v10ScheduledWorkMs_(s.activeStart,new Date()):0;
    // Show accurate elapsed seconds while preserving the backend's
    // accumulated milliseconds and its whole-minute report column.
    const seconds=Math.floor((Math.max(0,s.workMs||0)+running)/1000);
    const hours=Math.floor(seconds/3600);
    const minutes=Math.floor(seconds%3600/60);
    const secs=String(seconds%60).padStart(2,"0");
    byId("repairWork").textContent=hours+"時"+String(minutes).padStart(2,"0")+"分"+secs+"秒";
    const note=byId("v10TimerNotice");
    if(note){
      note.textContent=selectedTimerMode==="manual"?"手動登錄模式":s.activeStart
        ?"⏱ 計時中：本段從 "+formatHM(s.activeStart)+" 開始，暫停期間不計入工時。"
        :s.firstStart
          ?"⏸ 已暫停：上一次停止到下次恢復之間的時間不計入工時。"
          :s.workMs>0?"已登錄維修工時，未啟動自動計時。":"尚未開始計時，按「開始維修」或手動輸入工時。";
      note.classList.remove("hidden");
    }
  };
  applyRepairStatus=async function(status,detail){
    const event={"待料":"waitParts","外修":"outsource","待觀察":"observe"}[status];
    if(timerLocked_())return;
    if(!event)return timerFeedback_("warn","請使用開始／暫停按鈕。");
    try{if(selectedTimerMode==="manual"&&byId("mrManualMode").value==="manualDuration")await saveManualIfSelected_();await op(event,detail||"",repairState.store?.followup?.c||"");}
    catch(e){timerError_(e);}
  };
  const originalUpdateControlsV67=updateRepairControls_;
  updateRepairControls_=function(){originalUpdateControlsV67();if(!repairState.store?.v10Ready){byId("repairStartBtn").disabled=true;byId("repairEndBtn").disabled=true;}syncCompleteButton_();timerLockControls_();};
  const originalChooseStatusV67=chooseRepairStatus;
  chooseRepairStatus=function(v){if(!savingRepair_&&!timerLocked_())return originalChooseStatusV67(v);};
  const followConfirmV67=byId("followConfirm").onclick;
  byId("followConfirm").onclick=function(){if(!savingRepair_&&!timerLocked_())return followConfirmV67.call(this);};
  const oldBuild=buildRepairStatus;
  buildRepairStatus=function(){
    oldBuild();timerLockControls_();
    const s=repairState.store;if(!s||s.status!=="外修")return;
    const grid=byId("repairStatusGrid"),title=byId("repairPauseTitle");
    title.classList.remove("hidden");
    title.textContent="外修廠商已修復，可直接轉待觀察（廠商時間不計工時）";
    grid.innerHTML="";grid.classList.remove("hidden");
    grid.appendChild(button("🔎 外修完成 → 待觀察","repair-status-btn",async()=>{
      try{await op("observe","外修廠商修復完成，進入待觀察");}
      catch(e){timerError_(e);}
    }));timerLockControls_();
  };
  byId("repairStartBtn").onclick=async()=>{if(savingRepair_||timerLocked_())return;try{await op("start");}catch(e){timerError_(e);}};
  byId("repairEndBtn").onclick=async()=>{if(savingRepair_||timerLocked_())return;try{await op("pause");}catch(e){timerError_(e);}};
  byId("completeRepairBtn").onclick=async()=>{
    const s=repairState.store;if(!canClose_(s))return;
    closeFeedback_("wait","");
    if(relayEnabled_()&&repairRelayPending_(repairState.order)){byId("retryRepairRelayBtn").hidden=false;closeWarning_("請先重試前一筆維修附件歸檔，再結案。");timerFeedback_("warn","請先重試前一筆維修附件歸檔，再結案。");return;}
    if(!validateRepairFields_()){closeWarning_(feedback.textContent);return;}
    const capacity=typeof attachmentSubmitErrorV73_==="function"?attachmentSubmitErrorV73_("repair"):"";if(capacity){closeWarning_(capacity);timerFeedback_("warn",capacity);return;}
    if(window.repairVideoTestBridge?.getFile("repair")&&!window.repairDrive?.enabled){closeWarning_("影片接收器尚未就緒，請保留附件稍後再結案。");timerFeedback_("warn","影片接收器尚未就緒，請保留附件稍後再結案。");return;}
    if(timerLocked_()||!await timerConfirm_("維修完成・結案",(s.status==="外修"?"請確認外修設備已驗收正常。":"請確認設備已修復，可正常運轉。")+" 系統將儲存尚未登錄的工時、停止計時並正式結案。","確認結案"))return;
    savingRepair_=true;closeProgress_("結案處理中…","正在核對維修資料，請勿重複操作。");
    const closeOrder=repairState.order;
    try{
      await saveManualIfSelected_();
      await relayEnsureOrderIdentity_(repairState.order);
      if(repairState.order!==closeOrder)throw Error("工單已切換，請重新核對。");
      const order=repairState.order,photos=[...repairPhotoFiles],media=window.repairDrive?.enabled?[...photos,...window.repairDrive.videoFiles("repair")]:photos;
      if(repairState.store.timeV58&&repairState.store.status!=="待結案"){
        if(!canConfirm_(repairState.store))throw Error("目前狀態尚不能確認修復，請核對工時或恢復維修。");
        closeProgress_("確認設備修復中…","正在確認設備修復及停止計時。");
        await op("confirmRepair","","",{repairVerified:true,outsourceCompleted:repairState.store.status==="外修"});
      }
      if(repairState.store.timeV58&&repairState.store.status!=="待結案")throw Error("設備修復尚未確認，已保留工單，請重新核對。");
      // Completion is a record update only. Maintenance media is archived, never sent as a close notification.
      closeProgress_("正式結案中…","正在寫入正式工單並核對結案結果。");
      await op("close","","",{lineMode:"",lineNotify:"0",repairType:byId("repairTypeSelect").value,
        classification:byId("repairClassSelect").value,
        content:byId("repairContent").value.trim(),note:byId("repairNote").value.trim()});
      byId("saveRepairMsg").classList.remove("hidden");
      byId("saveRepairMsg").textContent="工單已確認結案";
      closeStage_="✓ 已完成結案";closeFeedback_("ok",media.length?"工單已結案，正在歸檔附件。":"工單已成功結案。");syncCompleteButton_();
      if(!media.length){repairDoneV53_(order,true);return;}
      // Keep the original V4.4.52 NAS photo pipeline, but only AFTER verified close.
      // If photo upload fails, the completed order is not silently marked as unclosed.
      if(relayEnabled_()){
        try{await relayRepairMedia_(order,photos,media,"");repairDoneV53_(order,true);}
        catch(mediaError){closeWarning_("工單已結案，附件歸檔未確認："+mediaError.message);byId("saveRepairMsg").textContent="⚠️ 結案已確認，但附件歸檔未確認："+mediaError.message;}
        return;
      }
      if(media.length){
        byId("saveRepairMsg").textContent="正在儲存維修資料…";
        try{
          await (window.repairDrive?.enabled?window.repairDrive.uploadFiles:uploadPhotoFiles_)(media,order.no,"維修照片",()=>{},order.photoEpoch||"",order.mediaLayout===2?2:1);
          clearRepairPhotoSelection_();
          if(window.repairDrive?.enabled)window.repairDrive.clearVideo("repair");
          repairDoneV53_(order,true);
        }catch(photoError){
          closeWarning_("工單已結案，照片未成功上傳："+photoError.message);
          byId("saveRepairMsg").textContent="⚠️ 工單已結案，照片未成功上傳："+photoError.message;
          alert("工單已成功結案，但維修照片需要重新上傳："+photoError.message);
        }
      }else repairDoneV53_(order,true);
    }catch(e){closeWarning_(String(e?.message||e));timerError_(e);}
    finally{closeStage_="";savingRepair_=false;syncCompleteButton_();syncManual_();}
  };
  // Guard the existing V4 save handler without replacing its verified
  // V10 RBAC synchronization or NAS photo-upload pipeline.
  const originalSaveRepair_=byId("saveRepairBtn").onclick;
  let savingRepair_=false;
  byId("saveRepairBtn").onclick=async function(){
    if(savingRepair_||timerLocked_())return;
    if(!repairState.store||!repairState.store.v10Ready){
      timerFeedback_("warn","請先確認工單同步完成後再儲存。");
      return;
    }
    // Saving progress is allowed with incomplete classifications;
    // full validation is enforced only when the order is closed.
    const btn=byId("saveRepairBtn"),previous=btn.textContent;
    savingRepair_=true;btn.disabled=true;btn.textContent="⏳ 正在儲存維修資料…";
    syncCompleteButton_();
    try{await saveManualIfSelected_();await originalSaveRepair_.call(btn);}
    catch(e){timerError_(e);}
    finally{
      savingRepair_=false;
      syncCompleteButton_();
      btn.disabled=false;
      btn.textContent=previous;syncManual_();
    }
  };
  /* 原 V9 刪除端點沒有正式身分驗證，審查分支先關閉刪除 UI。 */
  deleteLiveOrder_=async function(){alert("V10 安全審查期間暫停刪除工單");};
  window.__v10RepairTimerReady=true;
})();
