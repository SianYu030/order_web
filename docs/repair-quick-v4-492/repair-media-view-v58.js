/* V58 original report media: lazy authenticated list, isolated viewer, no public Drive URLs. */
(function(){
"use strict";
const endpoint="https://ppjbjenlzbpatzoabzxr.supabase.co/functions/v1/repair-media-view-v58";
let generation=0,controller=null,current=null,ticket=null,ticketFlight=null;
let viewRevision=0,videoAbort=null,videoObjectUrl=null,videoWatch=null;
const photoCache=new Map();let photoCacheBytes=0,photoActive=0;const photoQueue=[];
function drainPhotoQueue(){while(photoActive<3&&photoQueue.length){const job=photoQueue.shift();if(job.signal.aborted){job.reject(Error("讀取已取消"));continue;}photoActive++;Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{photoActive--;drainPhotoQueue();});}}
function queuePhoto(run,signal){return new Promise((resolve,reject)=>{photoQueue.push({run,signal,resolve,reject});drainPhotoQueue();});}
function clearPhotoCache(){for(const x of photoCache.values())if(x.objectUrl)URL.revokeObjectURL(x.objectUrl);photoCache.clear();photoCacheBytes=0;}
function photoCacheKey(file){return file.id+":"+file.size+":"+file.mime;}
function releaseVideo(){viewRevision++;videoAbort?.abort();videoAbort=null;clearTimeout(videoWatch);videoWatch=null;if(videoObjectUrl){URL.revokeObjectURL(videoObjectUrl);videoObjectUrl=null;}}
function stopViewer(viewer){if(!viewer)return;viewer.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load()});releaseVideo();viewer.replaceChildren();}
const categories=["報修照片","報修影片","維修照片","維修影片"];
function groupAttachments(files){const groups=Object.fromEntries(categories.map(k=>[k,[]]));for(const f of files){if(!categories.includes(f.kind)||typeof f.mime!=="string"||!(f.kind.endsWith("照片")?f.mime.startsWith("image/"):f.mime.startsWith("video/")))throw Error("附件分類不符");groups[f.kind].push(f);}return groups;}
const by=id=>document.getElementById(id);
function validContext(g,order,token){try{return generation===g&&current===order&&repairAuth&&v10AuthToken_()===token&&repairState.order?.no===order.no&&repairState.order?.photoEpoch===order.photoEpoch&&!by("repairDetailCard").classList.contains("hidden")&&!by("repairMode").classList.contains("hidden")}catch{return false}}
function clear(){
 generation++;controller?.abort();controller=null;current=null;ticket=null;clearPhotoCache();
 const box=by("repairReportMediaV58"),grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");
 if(grid)grid.replaceChildren();stopViewer(viewer);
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
async function fresh(order,token,g){
 if(!validContext(g,order,token))throw Error("工單已切換");
 if(ticket&&ticket.expiresAt>Date.now()+25000)return ticket;
 if(ticketFlight?.g===g)return ticketFlight.promise;
 const flight={g,promise:null};ticketFlight=flight;
 flight.promise=(async()=>{try{const t=await getTicket(order,token,g);if(!validContext(g,order,token))throw Error("工單已切換");ticket=t;return t;}finally{if(ticketFlight===flight)ticketFlight=null;}})();
 return flight.promise;
}
function fastReadUrl_(t,file){
 const u=new URL(url(t.ticket,"read",file.id));u.searchParams.set("size",String(file.size));u.searchParams.set("mime",file.mime);return u.href;
}
async function fetchMediaBytes(file,order,token,g,revision,progress,signal){
 const batch=new AbortController(),abort=()=>batch.abort();signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
 const active=()=>!batch.signal.aborted&&(revision===null||revision===viewRevision)&&validContext(g,order,token);
 const get=async(start,end)=>{
  if(!active())throw Error("讀取已取消");let t=await fresh(order,token,g);if(!active())throw Error("讀取已取消");
  const ctrl=new AbortController(),stop=()=>ctrl.abort();batch.signal.addEventListener("abort",stop,{once:true});if(batch.signal.aborted)stop();
  const timer=setTimeout(stop,40000);
  try{
   const options={cache:"no-store",signal:ctrl.signal,referrerPolicy:"no-referrer",headers:start==null?{}:{Range:"bytes="+start+"-"+end}};
   let r=await fetch(fastReadUrl_(t,file),options);
   if(r.status===401&&active()){if(ticket===t)ticket=null;t=await fresh(order,token,g);if(!active())throw Error("讀取已取消");r=await fetch(fastReadUrl_(t,file),options);}
   if(r.status===404&&active())r=await fetch(url(t.ticket,"file",file.id),options);
   if(start==null){if(r.status!==200)throw Error("附件讀取失敗："+r.status);}
   else if(r.status!==206||r.headers.get("Content-Range")!=="bytes "+start+"-"+end+"/"+file.size)throw Error("附件分段回應不符");
   if((r.headers.get("Content-Type")||"").split(";")[0]!==file.mime)throw Error("附件格式回應不符");
   const b=await r.blob();if(b.size!==(start==null?file.size:end-start+1))throw Error("附件長度不符");return b;
  }finally{clearTimeout(timer);batch.signal.removeEventListener("abort",stop);}
 };
 try{
  const chunk=4*1048576;
  if(file.size<=chunk){const b=await get(null,null);if(!active())throw Error("讀取已取消");progress(file.size,file.size);return b;}
  const ranges=[];for(let pos=0;pos<file.size;pos+=chunk)ranges.push([pos,Math.min(file.size-1,pos+chunk-1)]);
  const chunks=new Array(ranges.length);let cursor=0,done=0;
  async function lane(){while(cursor<ranges.length){const i=cursor++,[a,b]=ranges[i];const blob=await get(a,b);if(!active())throw Error("讀取已取消");chunks[i]=blob;done+=blob.size;progress(done,file.size);}}
  try{await Promise.all(Array.from({length:Math.min(3,ranges.length)},lane));}catch(e){batch.abort();throw e;}
  if(!active()||done!==file.size)throw Error("附件讀取未完成");return new Blob(chunks,{type:file.mime});
 }finally{signal.removeEventListener("abort",abort);}
}
async function photoSource(file,order,token,g,signal){
 const key=photoCacheKey(file),hit=photoCache.get(key);if(hit)return hit.promise;
 const entry={objectUrl:null,promise:null};photoCache.set(key,entry);
 entry.promise=(async()=>{try{const blob=await queuePhoto(()=>fetchMediaBytes(file,order,token,g,null,()=>{},signal),signal);if(signal.aborted||!validContext(g,order,token)||photoCache.get(key)!==entry)throw Error("讀取已取消");
 while(photoCacheBytes+blob.size>64*1048576){const old=Array.from(photoCache.entries()).find(([k,v])=>k!==key&&v.objectUrl);if(!old)break;URL.revokeObjectURL(old[1].objectUrl);photoCacheBytes-=old[1].size;photoCache.delete(old[0]);}
 if(photoCacheBytes+blob.size>64*1048576)throw Error("照片預覽容量已滿，請下載原始檔");entry.size=blob.size;
 entry.objectUrl=URL.createObjectURL(blob);photoCacheBytes+=blob.size;return entry.objectUrl;
 }catch(e){if(photoCache.get(key)===entry)photoCache.delete(key);throw e;}})();return entry.promise;
}
async function view(file,order,token,g,download=false){
 const viewer=by("repairReportMediaViewerV58");
 if(!validContext(g,order,token))return;
 if(!download)stopViewer(viewer);const revision=viewRevision;
 try{
  const t=!download&&file.mime.startsWith("image/")&&photoCache.has(photoCacheKey(file))&&ticket?ticket:await fresh(order,token,g);
  if(!validContext(g,order,token)||(!download&&revision!==viewRevision))return;
  if(download){const a=make("a");a.href=url(t.ticket,"file",file.id,true);a.rel="noreferrer";a.referrerPolicy="no-referrer";a.download=file.name;a.target="_blank";document.body.appendChild(a);a.click();a.remove();return;}
  const title=make("div",file.kind+"｜"+(file.size/1048576).toFixed(1)+" MB");title.style.fontWeight="700";viewer.appendChild(title);
  const item=make(file.mime.startsWith("video/")?"video":"img");item.referrerPolicy="no-referrer";item.style.cssText="display:block;width:100%;max-height:62vh;object-fit:contain;border-radius:9px;background:#132735;margin:8px 0";
  const isVideo=item.tagName==="VIDEO";let videoInfo=null;const photoInfo=isVideo?null:make("div","正在開啟照片…");if(photoInfo){photoInfo.setAttribute("role","status");photoInfo.style.cssText="font-weight:600;color:#47687d;margin:8px 0";viewer.appendChild(photoInfo);}
  if(isVideo){item.controls=true;item.playsInline=true;item.preload="metadata";videoInfo=make("div","正在讀取影片，請稍候…");videoInfo.setAttribute("role","status");videoInfo.style.cssText="font-weight:600;color:#47687d;margin:8px 0";viewer.appendChild(videoInfo);}else item.alt=file.kind;
  item.onerror=()=>{if(revision===viewRevision&&validContext(g,order,token)){if(videoInfo)videoInfo.textContent="影片無法播放，請重新開啟或下載原始檔。";else status("無法預覽原始格式或連線已中斷，請重新開啟或下載原檔。");ticket=null}};
  if(!isVideo){item.onload=()=>{if(revision===viewRevision&&validContext(g,order,token)){photoInfo.textContent="";}};item.onerror=()=>{if(revision===viewRevision&&validContext(g,order,token))photoInfo.textContent="此照片無法解碼，請下載原始檔。";};}
  if(item.tagName==="IMG"){
   const scroll=make("div");scroll.style.cssText="overflow:auto;max-height:65vh;touch-action:pan-x pan-y;border-radius:9px";scroll.appendChild(item);viewer.appendChild(scroll);
   const controls=make("div");controls.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0";
   for(const scale of [1,2,3]){const btn=make("button",scale+"×");btn.type="button";btn.className="backbtn";btn.setAttribute("aria-pressed",String(scale===1));btn.onclick=()=>{item.style.width=scale*100+"%";item.style.maxWidth="none";item.style.maxHeight=scale===1?"62vh":"none";controls.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));if(scale===1){scroll.scrollTop=0;scroll.scrollLeft=0}};controls.appendChild(btn)}viewer.appendChild(controls);
  }else viewer.appendChild(item);
  const save=make("a","下載原始檔");save.href=url(t.ticket,"file",file.id,true);save.download=file.name;save.target="_blank";save.rel="noreferrer";save.referrerPolicy="no-referrer";save.className="backbtn";save.style.cssText="display:inline-block;text-decoration:none;margin:6px 8px 6px 0";save.onclick=async e=>{if(!validContext(g,order,token)){e.preventDefault();return}if(t.expiresAt<=Date.now()+10000){e.preventDefault();try{const renewed=await fresh(order,token,g);if(!validContext(g,order,token))return;save.href=url(renewed.ticket,"file",file.id,true);t.expiresAt=renewed.expiresAt;t.ticket=renewed.ticket;status("下載授權已更新，請再點一次下載原始檔。")}catch(err){status("下載授權未確認："+err.message)}}};viewer.appendChild(save);
  const close=make("button","關閉預覽");close.type="button";close.className="backbtn";close.onclick=()=>stopViewer(viewer);viewer.appendChild(close);
  if(!isVideo){
   try{const source=await photoSource(file,order,token,g,controller.signal);if(revision!==viewRevision||!validContext(g,order,token))return;item.src=source;scrollPreview_(viewer);}
   catch(e){if(revision===viewRevision&&validContext(g,order,token))photoInfo.textContent="照片讀取失敗，請重新點選照片或更新附件。";}
  }
  if(isVideo){
   const still=()=>revision===viewRevision&&validContext(g,order,token);
   const loading=()=>{clearTimeout(videoWatch);videoWatch=setTimeout(()=>{if(still()&&item.readyState<2)videoInfo.textContent="影片尚未載入完成，請重新開啟或下載原始檔。";},20000);};
   item.addEventListener("loadeddata",()=>{if(still()){clearTimeout(videoWatch);videoInfo.textContent="影片已就緒，點擊播放。";}});
   item.addEventListener("playing",()=>{if(still()){clearTimeout(videoWatch);videoInfo.textContent="";}});
   if(file.size<=32*1048576){const ac=new AbortController();videoAbort=ac;try{const blob=await fetchMediaBytes(file,order,token,g,revision,(n,total)=>{if(still())videoInfo.textContent="正在讀取影片 "+Math.round(n/total*100)+"%…";},ac.signal);if(!still()||ac.signal.aborted)return;videoObjectUrl=URL.createObjectURL(blob);item.src=videoObjectUrl;item.load();loading();}catch(e){if(still()&&!ac.signal.aborted){videoInfo.textContent="影片讀取失敗，請重新開啟或下載原始檔。";ticket=null;}}}else{item.src=url(t.ticket,"file",file.id);item.load();loading();}
  }
 }catch(e){if(validContext(g,order,token))status("附件讀取未確認："+e.message)}
}
function scrollPreview_(viewer){if(typeof viewer.scrollIntoView==="function")viewer.scrollIntoView({block:"nearest",behavior:"smooth"});}
function status(s){const n=by("repairReportMediaStatusV58");if(n)n.textContent=s;}
async function load(){
 const order=current;if(!order)return;const g=++generation;let token;
 controller?.abort();clearPhotoCache();controller=new AbortController();const signal=controller.signal;ticket=null;
 try{token=v10AuthToken_();}catch(e){status("請先登入機修管理員");return;}
 const grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");grid.replaceChildren();stopViewer(viewer);status("正在查詢報修及維修附件…");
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
    if(label==="照片"&&!["image/heic","image/heif"].includes(file.mime)){const im=make("img");im.loading="lazy";im.decoding="async";im.referrerPolicy="no-referrer";im.alt=kind+" "+(i+1);im.style.cssText="width:100%;aspect-ratio:1;object-fit:cover;border-radius:5px";im.onerror=()=>{im.remove()};b.appendChild(im);photoSource(file,order,token,g,signal).then(src=>{if(validContext(g,order,token)&&!signal.aborted)im.src=src;}).catch(()=>{if(validContext(g,order,token))im.remove();})}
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