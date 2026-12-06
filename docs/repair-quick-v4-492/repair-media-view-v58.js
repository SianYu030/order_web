/* V58 original report media: lazy authenticated list, isolated viewer, no public Drive URLs. */
(function(){
"use strict";
const endpoint="https://ppjbjenlzbpatzoabzxr.supabase.co/functions/v1/repair-media-view-v58";
let generation=0,controller=null,current=null,ticket=null;
const by=id=>document.getElementById(id);
function validContext(g,order,token){try{return generation===g&&current===order&&repairAuth&&v10AuthToken_()===token&&repairState.order?.no===order.no&&repairState.order?.photoEpoch===order.photoEpoch&&!by("repairDetailCard").classList.contains("hidden")&&!by("repairMode").classList.contains("hidden")}catch{return false}}
function clear(){
 generation++;controller?.abort();controller=null;current=null;ticket=null;
 const box=by("repairReportMediaV58"),grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");
 if(grid)grid.replaceChildren();if(viewer){viewer.querySelectorAll("video").forEach(v=>{v.pause();v.removeAttribute("src");v.load()});viewer.replaceChildren()}
 if(box)box.hidden=true;
}
function make(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function encode(e){return btoa(JSON.stringify(e)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function url(e,op,id,download=false){const u=new URL(endpoint);u.searchParams.set("ticket",encode(e));u.searchParams.set("op",op);if(id)u.searchParams.set("fileId",id);if(download)u.searchParams.set("download","1");return u.href}
async function getTicket(order,token,g){
 const id=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
 await fetch(SYNC_API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:"prepareMediaV58",requestId:id,orderNo:order.no,epoch:order.photoEpoch||"",sessionToken:token})});
 for(let i=0;i<16;i++){
  if(!validContext(g,order,token))throw Error("工單已切換");
  const r=await jsonp_("mediaResultV58",{requestId:id},10000);
  if(r.pending){await new Promise(resolve=>setTimeout(resolve,500));continue}
  if(!r.ok||r.orderNo!==order.no||r.epoch!==(order.photoEpoch||"")||!r.ticket||!Number.isFinite(r.expiresAt)||r.expiresAt<=Date.now())throw Error("原始附件授權未確認");
  return r;
 }
 throw Error("附件授權逾時");
}
async function fresh(order,token,g){if(ticket&&ticket.expiresAt>Date.now()+25000)return ticket;ticket=await getTicket(order,token,g);return ticket;}
async function view(file,order,token,g,download=false){
 const viewer=by("repairReportMediaViewerV58");
 if(!validContext(g,order,token))return;
 try{
  const t=await fresh(order,token,g);
  if(!validContext(g,order,token))return;
  if(download){const a=make("a");a.href=url(t.ticket,"file",file.id,true);a.rel="noreferrer";a.referrerPolicy="no-referrer";a.download=file.name;a.target="_blank";document.body.appendChild(a);a.click();a.remove();return;}
  viewer.querySelectorAll("video").forEach(v=>{v.pause();v.removeAttribute("src");v.load()});viewer.replaceChildren();
  const title=make("div",file.kind+"｜"+(file.size/1048576).toFixed(1)+" MB");title.style.fontWeight="700";viewer.appendChild(title);
  const item=make(file.mime.startsWith("video/")?"video":"img");item.referrerPolicy="no-referrer";item.style.cssText="display:block;width:100%;max-height:62vh;object-fit:contain;border-radius:9px;background:#132735;margin:8px 0";
  if(item.tagName==="VIDEO"){item.controls=true;item.playsInline=true;item.preload="metadata";}else item.alt="原始報修照片";
  item.onerror=()=>{if(validContext(g,order,token)){status("無法預覽原始格式或連線已中斷，請重新開啟或下載原檔。");ticket=null}};
  item.src=url(t.ticket,"file",file.id);viewer.appendChild(item);
  const save=make("button","下載原始檔");save.type="button";save.className="backbtn";save.onclick=()=>view(file,order,token,g,true);viewer.appendChild(save);
  const close=make("button","關閉預覽");close.type="button";close.className="backbtn";close.onclick=()=>{if(item.tagName==="VIDEO"){item.pause();item.removeAttribute("src");item.load()}viewer.replaceChildren()};viewer.appendChild(close);
 }catch(e){if(validContext(g,order,token))status("附件讀取未確認："+e.message)}
}
function status(s){const n=by("repairReportMediaStatusV58");if(n)n.textContent=s;}
async function load(){
 const order=current;if(!order)return;const g=++generation;let token;
 controller?.abort();controller=new AbortController();const signal=controller.signal;ticket=null;
 try{token=v10AuthToken_();}catch(e){status("請先登入機修管理員");return;}
 const grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");grid.replaceChildren();viewer.querySelectorAll("video").forEach(v=>{v.pause();v.removeAttribute("src");v.load()});viewer.replaceChildren();status("正在查詢原始報修附件…");
 try{
  const t=await fresh(order,token,g);
  if(!validContext(g,order,token))return;
  const r=await fetch(url(t.ticket,"list"),{cache:"no-store",signal,referrerPolicy:"no-referrer"});
  const a=await r.json();if(!r.ok||!a.ok||a.orderNo!==order.no||a.epoch!==(order.photoEpoch||"")||!Array.isArray(a.files))throw Error("附件清單未確認");
  if(!validContext(g,order,token))return;
  const photos=a.files.filter(f=>f.mime?.startsWith("image/")),videos=a.files.filter(f=>f.mime?.startsWith("video/"));
  if(photos.length+videos.length!==a.files.length)throw Error("附件類型不符");
  status(a.files.length?"報修照片 "+photos.length+" 張｜報修影片 "+videos.length+" 部":"目前未找到已歸檔的附件；可能尚在同步或未上傳。");
  for(const [group,label] of [[photos,"照片"],[videos,"影片"]]){
   if(!group.length)continue;
   const title=make("div",label+"（"+group.length+"）");title.style.fontWeight="800";grid.appendChild(title);
   const row=make("div");row.style.cssText="display:grid;grid-template-columns:repeat("+ (label==="照片"?3:1) +",minmax(0,1fr));gap:8px;margin:8px 0";
   group.forEach((file,i)=>{
    const b=make("button");b.type="button";b.style.cssText="display:flex;flex-direction:column;align-items:center;gap:5px;background:#fff;border:1px solid #b7cfe0;border-radius:9px;padding:7px;min-height:48px;color:#234e6e;font-weight:700";
    if(label==="照片"&&!["image/heic","image/heif"].includes(file.mime)){const im=make("img");im.loading="lazy";im.decoding="async";im.referrerPolicy="no-referrer";im.alt="報修照片 "+(i+1);im.style.cssText="width:100%;aspect-ratio:1;object-fit:cover;border-radius:5px";im.src=url(t.ticket,"file",file.id);im.onerror=()=>{im.remove()};b.appendChild(im)}
    b.appendChild(make("span",label==="影片"?"▶ 播放報修影片 "+(i+1):"照片 "+(i+1)));b.onclick=()=>view(file,order,token,g);row.appendChild(b);
   });grid.appendChild(row);
  }
 }catch(e){if(validContext(g,order,token))status("尚未取得原始附件："+e.message+"。請按重新整理。")}
}
function open(order){
 clear();if(!window.__mrMediaV58Ready||!order?._live)return;current=order;by("repairReportMediaV58").hidden=false;
 by("repairReportMediaRefreshV58").onclick=()=>load();void load();
}
window.repairMediaV58={open,clear};
})();