/* Direct order entry. A URL is never an authorization credential.
   Only open after verified manager login and fresh official list readback.
   Generation matching prevents a deleted/recreated MR from opening incorrectly. */
(function(){
"use strict";
const query=new URLSearchParams(location.search);
const mr=query.get("mr")||"",epoch=query.get("epoch")||"";
const valid=/^MR20\d{8}$/.test(mr)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(epoch);
let pending=valid,busy=false,revision=0;
function say(message){
 const list=document.getElementById("repairListCard");if(!list)return;
 let box=document.getElementById("repairDeepLinkNoticeV58");
 if(!box){box=document.createElement("div");box.id="repairDeepLinkNoticeV58";box.setAttribute("role","status");box.style.cssText="padding:10px 12px;border:1px solid #b9cddc;border-radius:10px;margin:0 0 10px;background:#edf5fa;color:#23475f";list.prepend(box)}
 box.textContent=message;
}
function clearLink(){
 const u=new URL(location.href);u.searchParams.delete("mr");u.searchParams.delete("epoch");history.replaceState(history.state,"",u.toString());
}
async function open(){
 if(!pending||busy)return false;
 if(!window.__v10RepairAuthReady||typeof v10AuthToken_!=="function"||!repairAuth||!v10AuthToken_())return false;
 busy=true;const r=++revision,token=v10AuthToken_();say("正在核對指定工單…");
 try{
  await loadLiveOrders(false);
  if(r!==revision||!repairAuth||v10AuthToken_()!==token||document.getElementById("repairMode").classList.contains("hidden")||document.getElementById("repairListCard").classList.contains("hidden"))return false;
  const row=currentOrders().find(x=>x.no===mr&&x.photoEpoch===epoch&&x._live===true);
  pending=false;
  if(!row){say("原工單已刪除、重建或無法取得，請從工單列表重新查詢。");renderRepairOrders();clearLink();return false}
  document.getElementById("repairDeepLinkNoticeV58")?.remove();openRepairOrder(row);clearLink();return true;
 }catch(e){if(repairAuth&&v10AuthToken_()===token)say("指定工單尚未核對完成，請重新整理後再登入。");return false}
 finally{busy=false}
}
function requestLogin(){
 if(!pending)return;
 if(window.__mrRelayGateChecked!==true||window.__v10RepairAuthReady!==true){setTimeout(requestLogin,500);return}
 const b=document.getElementById("repairModeBtn");
 if(b&&!b.disabled&&!repairAuth&&document.getElementById("repairLoginModal").classList.contains("hidden"))b.click();
}
window.repairDeepLinkV58=Object.freeze({pending:()=>pending,open});
if(valid){let tries=0;const wait=()=>{if(++tries>120||!pending)return;if(window.__mrRelayGateChecked===true&&window.__v10RepairAuthReady===true)requestLogin();else setTimeout(wait,500)};wait()}
})();
