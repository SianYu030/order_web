/*
 * In-place maintenance center upgrade gate.
 * V9 remains the live UI until the EXISTING GS deployment announces its V10
 * backend marker. No second site, no alternate spreadsheet and no test data.
 *
 * Safety: V10 modules are downloaded ONLY after the live /exec ping confirms
 * V10-manager-20261014. Repair entry is disabled during the short check.
 */
(function () {
  "use strict";
  const repairBtn=document.getElementById("repairModeBtn");
  const monthlyBtn=document.getElementById("monthlyModeBtn");
  if(!repairBtn||!monthlyBtn) return;
  monthlyBtn.disabled=true;
  const oldTitle=repairBtn.getAttribute("title")||"";
  const oldButtonLabel=repairBtn.textContent;
  const scriptVersion="20261211-v73-multiple-attachments";
  window.__mrRelayV2Ready=false;
  window.__mrTextV58Ready=false;window.__mrTextMultiV73Ready=false;window.__mrTextArchiveMaxFilesV75=0;
  window.__mrTimeV58Ready=false;
  window.__mrMediaV58Ready=false;
  window.__mrRelayGateChecked=false;
  repairBtn.disabled=true;
  repairBtn.textContent="維修處理（載入中…）";
  repairBtn.setAttribute("title","確認維修系統後端版本中");
  // Preload code in parallel with ping, but NEVER execute it before backend
  // compatibility is verified. Actual execution stays ordered (timer, RBAC).
  ["./v10_worktimer.js","./v10_rbac.js"].forEach(path=>{
    const preload=document.createElement("link");
    preload.rel="preload";preload.as="script";
    preload.href=path+"?v="+scriptVersion;
    document.head.appendChild(preload);
  });

  function appendScript(path){
    return new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src=path+"?v="+scriptVersion;
      script.onload=resolve;
      script.onerror=()=>reject(new Error("V10 網頁程式載入失敗："+path));
      document.body.appendChild(script);
    });
  }

  function showUnavailable(error){
    repairBtn.disabled=true;monthlyBtn.disabled=true;
    repairBtn.textContent=oldButtonLabel;
    repairBtn.setAttribute("title","維修模式暫時無法啟用，請重新整理");
    let note=document.getElementById("v10LoadNotice");
    if(!note){
      note=document.createElement("div");
      note.id="v10LoadNotice";
      note.setAttribute("role","alert");
      note.style.cssText="padding:10px 13px;margin:8px 0;background:#fff1ee;border:1px solid #e6a69a;color:#8b3023;border-radius:10px;font-weight:700;font-size:13px";
      const parent=repairBtn.closest(".mode-tabs")||repairBtn.parentNode;
      parent.parentNode.insertBefore(note,parent.nextSibling);
    }
    note.textContent="維修模式暫停啟用："+(error&&error.message?error.message:"後端連線異常")+"。報修資料請勿重複送出；稍後重新整理。";
  }

  let checking=false, retryTimer=null, attempt=0, modulesStarted=false;
  async function checkGateV53_(){
    if(checking||window.__mrRelayGateChecked===true||modulesStarted)return;
    checking=true;
    try{
      const ping=await jsonp_("ping",{},18000);
      if(!ping || ping.ok!==true) throw new Error("後端健康檢查失敗");
      if(ping.timerVersion==="V10-manager-20261014"){
        modulesStarted=true;
        await appendScript("./v10_worktimer.js");
        await appendScript("./v10_rbac.js");
        if(!window.__v10RepairTimerReady || !window.__v10RepairAuthReady || typeof v10AuthToken_!=="function")
          throw new Error("V10 計時或機修管理員模組未正確載入");
        window.__mrRelayV2Ready=ping.lineRelayV2===true;
        window.__mrTextV58Ready=window.__mrRelayV2Ready&&ping.lineTextV58===true;
        window.__mrTextMultiV73Ready=window.__mrTextV58Ready&&ping.textMultiV73===true;
        window.__mrTextArchiveMaxFilesV75=window.__mrTextMultiV73Ready&&ping.textArchiveMaxFilesV75===24?24:0;
        window.__mrTimeV58Ready=ping.timeV58===true;
        window.__mrMediaV58Ready=ping.mediaV58===true;
        const hintLine=document.getElementById("lineNotifyStatus");
        if(hintLine&&window.__mrRelayV2Ready)hintLine.textContent=window.__mrTextV58Ready?"LINE 只發送文字、附件數量及工單連結；原始附件另行保存。"+(window.__mrTextMultiV73Ready?"":" 目前通知後端仍限制 12 張照片及 1 部影片。")+"":"勾選時，文字、照片及影片全部確認後，整批排入 LINE 通知。";
        const title=document.querySelector("#repairLoginModal h2");
        if(title) title.textContent="機修管理員登入";
        const hint=document.querySelector("#repairLoginModal .login-demo");
        if(hint) hint.textContent="機修管理員請以個人帳號與密碼登入。登入後可自行修改密碼。";
      }else {
        throw new Error("後端版本尚未通過 V10 相容檢查，禁止本機測試登入");
      }
      window.__mrRelayGateChecked=true;
      clearTimeout(retryTimer);
      document.getElementById("v10LoadNotice")?.remove();
      repairBtn.disabled=false;monthlyBtn.disabled=false;
      repairBtn.textContent=oldButtonLabel;
      if(oldTitle) repairBtn.setAttribute("title",oldTitle);
      else repairBtn.removeAttribute("title");
    }catch(err){
      showUnavailable(err);
      if(!modulesStarted&&/同步逾時|無法連線同步 API|後端健康檢查失敗/.test(String(err?.message||err))){
        clearTimeout(retryTimer);
        retryTimer=setTimeout(checkGateV53_,Math.min(30000,1000*2**Math.min(attempt++,5)));
      }
    }finally{checking=false;}
  }
  window.addEventListener("online",()=>{clearTimeout(retryTimer);checkGateV53_();});
  checkGateV53_();
})();
