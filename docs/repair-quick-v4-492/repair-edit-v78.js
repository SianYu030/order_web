/* V78: authorized report correction, verified receipt, no LINE resend. */
(function(){
"use strict";
const wrap=document.getElementById("repairEditV78Wrap"),button=document.getElementById("repairEditV78Btn");
if(!wrap||!button)return;
const dialog=document.createElement("dialog");
dialog.id="repairEditV78Dialog";
dialog.style.cssText="border:0;border-radius:16px;padding:0;width:min(92vw,560px);max-height:88dvh;overflow:auto;color:#17374c;background:#fff;box-shadow:0 18px 65px #0004";
dialog.innerHTML='<form id="repairEditV78Form" style="padding:20px;display:grid;gap:12px"><h2 style="margin:0;font-size:21px">修改工單</h2><div id="repairEditV78No" style="font-size:14px;color:#53697a"></div><label style="display:grid;gap:5px;font-weight:700">報修人<input name="person" required maxlength="80" style="padding:12px;border:1px solid #b8c8d4;border-radius:8px;font-size:16px"></label><label style="display:grid;gap:5px;font-weight:700">異常描述<textarea name="issue" required maxlength="2000" rows="3" style="padding:12px;border:1px solid #b8c8d4;border-radius:8px;font-size:16px"></textarea></label><label style="display:grid;gap:5px;font-weight:700">修改原因<input name="reason" required minlength="2" maxlength="250" placeholder="例如：報修人選擇錯誤" style="padding:12px;border:1px solid #b8c8d4;border-radius:8px;font-size:16px"></label><div style="font-size:13px;color:#53697a">不變更工單編號、附件、維修計時及結案狀態，不重送 LINE 通知。</div><div id="repairEditV78Message" role="status" aria-live="polite" style="font-size:14px;color:#983d25;overflow-wrap:anywhere"></div><div style="display:flex;gap:10px"><button type="button" id="repairEditV78Cancel" style="flex:1;padding:12px;border:0;border-radius:9px;background:#e7edf1;color:#153d58;font-size:16px">取消</button><button type="submit" id="repairEditV78Save" style="flex:1;padding:12px;border:0;border-radius:9px;background:#153d58;color:white;font-size:16px;font-weight:700">儲存修改</button></div></form>';
document.body.appendChild(dialog);
const form=dialog.querySelector("form"),person=form.elements.person,issue=form.elements.issue,reason=form.elements.reason;
const msg=dialog.querySelector("#repairEditV78Message"),save=dialog.querySelector("#repairEditV78Save"),cancel=dialog.querySelector("#repairEditV78Cancel");
let order=null,snapshot=null,busy=false;
function allowed(){return window.__mrEditV78Ready===true&&window.v78CanEditRepair_?.()===true}
function onOpen(o){order=o;wrap.hidden=!allowed()||!/^MR\d{10}$/.test(String(o?.no||""));}
function locked(v){busy=v;[person,issue,reason,save,cancel].forEach(e=>e.disabled=v);save.textContent=v?"儲存驗證中…":"儲存修改";}
function open(){
 if(busy||!allowed()||!order||repairState.order?.no!==order.no)return;
 snapshot={no:order.no,time:String(order.time||""),photoEpoch:String(order.photoEpoch||""),person:String(order.person||""),issue:String(order.issue||"")};
 dialog.querySelector("#repairEditV78No").textContent=snapshot.no;
 person.value=snapshot.person;issue.value=snapshot.issue;reason.value="";msg.textContent="";
 dialog.showModal();
}
button.addEventListener("click",open);
cancel.addEventListener("click",()=>{if(!busy)dialog.close()});
dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault()});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
form.addEventListener("submit",async e=>{
 e.preventDefault();
 if(busy||!snapshot||!allowed())return;
 const s={...snapshot},p=person.value.trim(),i=issue.value.trim(),why=reason.value.trim();
 if(!p||!i||why.length<2){msg.textContent="請完整填寫資料及修改原因。";return;}
 if(p===s.person&&i===s.issue){dialog.close();return;}
 if(!crypto.randomUUID){msg.textContent="瀏覽器不支援安全操作，請更新。";return;}
 const requestId=crypto.randomUUID();
 locked(true);msg.textContent="";
 try{
  const payload={action:"editRepairOrderV78",requestId,orderNo:s.no,sourceTime:s.time,photoEpoch:s.photoEpoch,expectedPerson:s.person,expectedIssue:s.issue,person:p,issue:i,reason:why,sessionToken:window.v10AuthToken_()};
  const post=fetch(SYNC_API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(payload)}).catch(()=>null);
  await Promise.race([post,wait(900)]);
  const deadline=Date.now()+35000;
  let result=null;
  while(Date.now()<deadline){
   try{const r=await jsonp_("editRepairOrderResultV78",{requestId},Math.min(8000,Math.max(1,deadline-Date.now())));if(!r.pending){result=r;break;}}
   catch(err){if(!/同步逾時|無法連線同步 API/.test(String(err?.message||err)))throw err;}
   await wait(450);
  }
  if(!result?.ok||result.orderNo!==s.no||result.requestId!==requestId)throw Error("未能確認儲存結果，請先重新整理工單，勿重複送出。");
  for(const item of LIVE_ORDERS){if(item.no===s.no&&String(item.photoEpoch||"")===s.photoEpoch){item.person=p;item.issue=i;}}
  if(repairState.order?.no===s.no&&String(repairState.order.photoEpoch||"")===s.photoEpoch){
   repairState.order.person=p;repairState.order.issue=i;
   const kv=document.getElementById("repairKV");if(kv?.children.length===10){kv.children[3].textContent=p;kv.children[9].textContent=i;}
  }
  saveLiveOrdersCache_();dialog.close();
  const n=document.createElement("div");n.textContent="工單修改已儲存";n.setAttribute("role","status");n.style.cssText="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:9999;background:#153d58;color:white;padding:13px 24px;border-radius:10px;box-shadow:0 3px 15px #0003";document.body.appendChild(n);setTimeout(()=>n.remove(),3000);
 }catch(err){msg.textContent=String(err?.message||err);}
 finally{locked(false);}
});
window.repairEditV78={onOpen};
})();