/* V58 original report media: lazy authenticated list, isolated viewer, no public Drive URLs. */
(function(){
"use strict";
const endpoint="https://ppjbjenlzbpatzoabzxr.supabase.co/functions/v1/repair-media-view-v58";
let generation=0,controller=null,current=null,ticket=null;
const categories=["報修照片","報修影片","維修照片","維修影片"];
function groupAttachments(files){const groups=Object.fromEntries(categories.map(k=>[k,[]]));for(const f of files){if(!categories.includes(f.kind)||typeof f.mime!=="string"||!(f.kind.endsWith("照片")?f.mime.startsWith("image/"):f.mime.startsWith("video/")))throw Error("附件分類不符");groups[f.kind].push(f);}return groups;}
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
  if(item.tagName==="VIDEO"){item.controls=true;item.playsInline=true;item.preload="metadata";}else item.alt=file.kind;
  item.onerror=()=>{if(validContext(g,order,token)){status("無法預覽原始格式或連線已中斷，請重新開啟或下載原檔。");ticket=null}};
  item.src=url(t.ticket,"file",file.id);
  if(item.tagName==="IMG"){
   const scroll=make("div");scroll.style.cssText="overflow:auto;max-height:65vh;touch-action:pan-x pan-y;border-radius:9px";scroll.appendChild(item);viewer.appendChild(scroll);
   const controls=make("div");controls.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0";
   for(const scale of [1,2,3]){const btn=make("button",scale+"×");btn.type="button";btn.className="backbtn";btn.setAttribute("aria-pressed",String(scale===1));btn.onclick=()=>{item.style.width=scale*100+"%";item.style.maxWidth="none";item.style.maxHeight=scale===1?"62vh":"none";controls.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));if(scale===1){scroll.scrollTop=0;scroll.scrollLeft=0}};controls.appendChild(btn)}viewer.appendChild(controls);
  }else viewer.appendChild(item);
  const save=make("a","下載原始檔");save.href=url(t.ticket,"file",file.id,true);save.download=file.name;save.target="_blank";save.rel="noreferrer";save.referrerPolicy="no-referrer";save.className="backbtn";save.style.cssText="display:inline-block;text-decoration:none;margin:6px 8px 6px 0";save.onclick=async e=>{if(!validContext(g,order,token)){e.preventDefault();return}if(t.expiresAt<=Date.now()+10000){e.preventDefault();try{const renewed=await fresh(order,token,g);if(!validContext(g,order,token))return;save.href=url(renewed.ticket,"file",file.id,true);t.expiresAt=renewed.expiresAt;t.ticket=renewed.ticket;status("下載授權已更新，請再點一次下載原始檔。")}catch(err){status("下載授權未確認："+err.message)}}};viewer.appendChild(save);
  const close=make("button","關閉預覽");close.type="button";close.className="backbtn";close.onclick=()=>{if(item.tagName==="VIDEO"){item.pause();item.removeAttribute("src");item.load()}viewer.replaceChildren()};viewer.appendChild(close);
 }catch(e){if(validContext(g,order,token))status("附件讀取未確認："+e.message)}
}
function status(s){const n=by("repairReportMediaStatusV58");if(n)n.textContent=s;}
async function load(){
 const order=current;if(!order)return;const g=++generation;let token;
 controller?.abort();controller=new AbortController();const signal=controller.signal;ticket=null;
 try{token=v10AuthToken_();}catch(e){status("請先登入機修管理員");return;}
 const grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");grid.replaceChildren();viewer.querySelectorAll("video").forEach(v=>{v.pause();v.removeAttribute("src");v.load()});viewer.replaceChildren();status("正在查詢報修及維修附件…");
 try{
  const t=await fresh(order,token,g);
  if(!validContext(g,order,token))return;
  const r=await fetch(url(t.ticket,"list"),{cache:"no-store",signal,referrerPolicy:"no-referrer"});
  const a=await r.json();if(!r.ok||!a.ok||a.orderNo!==order.no||a.epoch!==(order.photoEpoch||"")||!Array.isArray(a.files))throw Error("附件清單未確認");
  if(!validContext(g,order,token))return;
  const groups=groupAttachments(a.files);
  status(a.files.length?"報修 "+(groups["報修照片"].length+groups["報修影片"].length)+" 件｜維修 "+(groups["維修照片"].length+groups["維修影片"].length)+" 件":"目前未找到已歸檔的附件；可能尚在同步或未上傳。");
  for(const kind of categories){const group=groups[kind],label=kind.endsWith("照片")?"照片":"影片";
   const title=make("div",kind+"（"+group.length+"）");title.style.cssText="font-weight:800;margin-top:12px;color:#234e6e";grid.appendChild(title);
   if(!group.length){const empty=make("p","目前無已歸檔附件");empty.style.cssText="font-size:13px;color:#657887;margin:4px 0 8px";grid.appendChild(empty);continue;}
   const row=make("div");row.style.cssText="display:grid;grid-template-columns:repeat("+ (label==="照片"?3:1) +",minmax(0,1fr));gap:8px;margin:8px 0";
   group.forEach((file,i)=>{
    const b=make("button");b.type="button";b.style.cssText="display:flex;flex-direction:column;align-items:center;gap:5px;background:#fff;border:1px solid #b7cfe0;border-radius:9px;padding:7px;min-height:48px;color:#234e6e;font-weight:700";
    if(label==="照片"&&!["image/heic","image/heif"].includes(file.mime)){const im=make("img");im.loading="lazy";im.decoding="async";im.referrerPolicy="no-referrer";im.alt=kind+" "+(i+1);im.style.cssText="width:100%;aspect-ratio:1;object-fit:cover;border-radius:5px";im.src=url(t.ticket,"file",file.id);im.onerror=()=>{im.remove()};b.appendChild(im)}
    b.appendChild(make("span",label==="影片"?"▶ 播放"+kind+" "+(i+1):kind+" "+(i+1)));b.onclick=()=>view(file,order,token,g);row.appendChild(b);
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