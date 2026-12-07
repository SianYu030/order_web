/* V58 original report media: lazy authenticated list, isolated viewer, no public Drive URLs. */
(function(){
"use strict";
const endpoint="https://ppjbjenlzbpatzoabzxr.supabase.co/functions/v1/repair-media-view-v58";
let generation=0,controller=null,current=null,ticket=null,ticketFlight=null;
let viewRevision=0,videoAbort=null,videoObjectUrl=null,videoWatch=null;
let gallery=null,activeVideoCard=null;
let recentMedia=null,recentTimer=null;
function clearRecentMedia(){clearTimeout(recentTimer);recentTimer=null;recentMedia=null;}
function rememberMedia(){try{if(!current||!repairAuth||!current.photoEpoch)return;const token=v10AuthToken_(),photos=new Map();for(const [key,e] of photoCache)if(e.blob&&e.objectUrl)photos.set(key,e.blob);const video=cachedVideo?.blob?cachedVideo:null,posters=new Map(posterBlobs);if(!photos.size&&!video&&!posters.size)return;clearRecentMedia();recentMedia={no:current.no,epoch:current.photoEpoch,token,photos,video,posters,expires:Date.now()+60000};recentTimer=setTimeout(clearRecentMedia,60000);}catch{clearRecentMedia();}}
function restoreRecentMedia(order,token,files){const saved=recentMedia;clearRecentMedia();if(!saved||saved.expires<=Date.now()||saved.no!==order.no||saved.epoch!==order.photoEpoch||saved.token!==token)return;const authorized=new Set(files.map(photoCacheKey));for(const [key,blob] of saved.photos){if(!authorized.has(key)||photoCacheBytes+blob.size>64*1048576)continue;const objectUrl=URL.createObjectURL(blob);photoCache.set(key,{blob,objectUrl,size:blob.size,promise:Promise.resolve(objectUrl)});photoCacheBytes+=blob.size;}if(saved.video&&authorized.has(saved.video.key))cachedVideo=saved.video;for(const [key,blob] of saved.posters||[])if(authorized.has(key)){posterBlobs.set(key,blob);posterUrls.set(key,URL.createObjectURL(blob));}}
const posterUrls=new Map(),posterBlobs=new Map();let cachedVideo=null;
function clearCachedVideo(){cachedVideo=null;}
function clearPosters(){for(const p of posterUrls.values())URL.revokeObjectURL(p);posterUrls.clear();posterBlobs.clear();}
function previewUrl(file){const key=photoCacheKey(file);if(posterUrls.has(key))return posterUrls.get(key);const p=file.preview;if(!p||!['image/jpeg','image/png','image/webp'].includes(p.mime)||!Number.isInteger(p.bytes)||p.bytes<1||p.bytes>131072||typeof p.base64!=='string'||p.base64.length>174764)return null;try{const b=Uint8Array.from(atob(p.base64),c=>c.charCodeAt(0));if(b.length!==p.bytes)return null;const src=URL.createObjectURL(new Blob([b],{type:p.mime}));posterUrls.set(key,src);return src;}catch{return null;}}
function updateVideoPoster(file,video,g,order,token){
 if(!validContext(g,order,token)||!video.videoWidth||!video.videoHeight)return Promise.resolve(false);
 const key=photoCacheKey(file);if(posterUrls.has(key))return Promise.resolve(true);
 return new Promise(resolve=>{try{const c=document.createElement('canvas'),scale=Math.min(1,480/Math.max(video.videoWidth,video.videoHeight));c.width=Math.max(1,Math.round(video.videoWidth*scale));c.height=Math.max(1,Math.round(video.videoHeight*scale));c.getContext('2d').drawImage(video,0,0,c.width,c.height);c.toBlob(blob=>{
 if(!blob||blob.size>131072||!validContext(g,order,token)){resolve(false);return;}if(posterUrls.has(key)){resolve(true);return;}
 const src=URL.createObjectURL(blob);posterUrls.set(key,src);posterBlobs.set(key,blob);
 for(const im of document.querySelectorAll('#repairReportMediaGridV58 img[data-video-poster]'))if(im.dataset.videoPoster===key){im.src=src;im.hidden=false;im.parentElement.querySelector('[data-poster-placeholder]')?.remove();}
 if(activeVideoCard?.key===key){const player=activeVideoCard.host.querySelector('video');if(player&&player.readyState<2)player.poster=src;const wait=activeVideoCard.host.querySelector('[data-video-wait-poster]');if(wait){wait.src=src;wait.hidden=false;}}
 resolve(true);
 },'image/jpeg',.78);}catch{resolve(false);}});
}
async function earlyVideoPoster(file,order,token,g,signal){
 const live=()=>!signal.aborted&&validContext(g,order,token);
 if(file.mime!=="video/mp4"||!live()||previewUrl(file))return;
 const key=photoCacheKey(file);let blob=cachedVideo?.key===key?cachedVideo.blob:null;
 if(!blob){
  const end=Math.min(file.size,128*1024)-1;if(end<31)return;
  const ctrl=new AbortController(),abort=()=>ctrl.abort();signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();const timer=setTimeout(abort,12000);
  try{let t=await fresh(order,token,g);if(!live())return;const opts={cache:"no-store",signal:ctrl.signal,referrerPolicy:"no-referrer",headers:{Range:"bytes=0-"+end}};
   let r=await fetch(fastReadUrl_(t,file),opts);if(r.status===401&&live()){if(ticket===t)ticket=null;t=await fresh(order,token,g);if(!live())return;r=await fetch(fastReadUrl_(t,file),opts);}
   if(r.status!==206||r.headers.get("Content-Range")!=="bytes 0-"+end+"/"+file.size||(r.headers.get("Content-Type")||"").split(";")[0]!=="video/mp4")return;
   blob=await r.blob();if(blob.size!==end+1)return;
  }catch{return;}finally{clearTimeout(timer);signal.removeEventListener("abort",abort);}
 }
 if(!live()||!blob)return;
 // The prefix may be independently decodable (fast-start/fragmented MP4).
 // Never request the rest merely to produce a thumbnail.
 const v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";const src=URL.createObjectURL(blob);
 await new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener("abort",finish);v.onloadeddata=null;v.onerror=null;v.removeAttribute("src");v.load();URL.revokeObjectURL(src);resolve();};
 const timer=setTimeout(finish,4000);signal.addEventListener("abort",finish,{once:true});
 v.onloadeddata=()=>{if(live())void updateVideoPoster(file,v,g,order,token).finally(finish);else finish();};v.onerror=finish;
 if(!live()){finish();return;}v.src=src;v.load();
 });
}
const photoCache=new Map();let photoCacheBytes=0,photoActive=0;const photoQueue=[];
function drainPhotoQueue(){while(photoActive<3&&photoQueue.length){const job=photoQueue.shift();if(job.signal.aborted){job.reject(Error("讀取已取消"));continue;}photoActive++;Promise.resolve().then(job.run).then(job.resolve,job.reject).finally(()=>{photoActive--;drainPhotoQueue();});}}
function queuePhoto(run,signal,key,priority=false){return new Promise((resolve,reject)=>{const job={run,signal,resolve,reject,key};priority?photoQueue.unshift(job):photoQueue.push(job);drainPhotoQueue();});}
function prioritizePhoto(key){const i=photoQueue.findIndex(j=>j.key===key);if(i>0)photoQueue.unshift(photoQueue.splice(i,1)[0]);}
function clearPhotoCache(){for(const x of photoCache.values())if(x.objectUrl)URL.revokeObjectURL(x.objectUrl);photoCache.clear();photoCacheBytes=0;}
function photoCacheKey(file){return file.id+":"+file.size+":"+file.mime;}
function releaseVideo(){viewRevision++;videoAbort?.abort();videoAbort=null;clearTimeout(videoWatch);videoWatch=null;if(videoObjectUrl){URL.revokeObjectURL(videoObjectUrl);videoObjectUrl=null;}}
function stopViewer(viewer){
 const card=activeVideoCard;activeVideoCard=null;releaseVideo();
 const reset=host=>{if(!host)return;host.querySelectorAll('video').forEach(v=>{v.pause();v.removeAttribute('src');v.load()});host.replaceChildren();};
 if(card){reset(card.host);card.host.hidden=true;card.trigger.style.display="flex";card.trigger.setAttribute("aria-expanded","false");}
 reset(viewer);
}
const categories=["報修照片","報修影片","維修照片","維修影片"];
function groupAttachments(files){const groups=Object.fromEntries(categories.map(k=>[k,[]]));for(const f of files){if(!categories.includes(f.kind)||typeof f.mime!=="string"||!(f.kind.endsWith("照片")?f.mime.startsWith("image/"):f.mime.startsWith("video/")))throw Error("附件分類不符");groups[f.kind].push(f);}return groups;}
const by=id=>document.getElementById(id);
function validContext(g,order,token){try{return generation===g&&current===order&&repairAuth&&v10AuthToken_()===token&&repairState.order?.no===order.no&&repairState.order?.photoEpoch===order.photoEpoch&&!by("repairDetailCard").classList.contains("hidden")&&!by("repairMode").classList.contains("hidden")}catch{return false}}
function clear(preserve=false){
 if(preserve===true)rememberMedia();else clearRecentMedia();
 closeGallery(false);
 generation++;controller?.abort();controller=null;current=null;ticket=null;clearPhotoCache();clearPosters();clearCachedVideo();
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
async function fetchMediaBytes(file,order,token,g,revision,progress,signal,onChunk=null){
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
  const ranges=[];for(let pos=0;pos<file.size;){const n=pos===0&&onChunk?2*1048576:chunk,end=Math.min(file.size-1,pos+n-1);ranges.push([pos,end]);pos=end+1;}
  const chunks=new Array(ranges.length);let cursor=0,done=0;
  async function lane(){while(cursor<ranges.length){const i=cursor++,[a,b]=ranges[i];const blob=await get(a,b);if(!active())throw Error("讀取已取消");chunks[i]=blob;done+=blob.size;progress(done,file.size);if(onChunk)onChunk(i,blob);}}
  try{await Promise.all(Array.from({length:Math.min(3,ranges.length)},lane));}catch(e){batch.abort();throw e;}
  if(!active()||done!==file.size)throw Error("附件讀取未完成");return new Blob(chunks,{type:file.mime});
 }finally{signal.removeEventListener("abort",abort);}
}
// Progressive playback is opportunistic: only fragmented AVC MP4 with an
// init segment at the beginning, using exactly the same authorized byte reads.
function fragmentedCodec_(bytes){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));let start=-1,end=-1,fragment=false;
 for(let p=0;p+8<=bytes.length;){const n=dv.getUint32(p),t=tag(p+4);if(n<8||p+n>bytes.length)break;if(t==="moov"){start=p+8;end=p+n;}if(t==="moof"&&start>=0){fragment=true;break;}p+=n;}
 if(!fragment||start<0||end-start>128*1024)return null;
 const find=t=>{for(let i=start;i+8<=end;i++)if(tag(i)===t)return i;return -1;};const avc=find("avcC");if(avc<0||find("mvex")<0||find("hvcC")>=0||bytes[avc+4]!==1)return null;
 const codec="avc1."+[bytes[avc+5],bytes[avc+6],bytes[avc+7]].map(n=>n.toString(16).padStart(2,"0")).join("");
 return 'video/mp4; codecs="'+codec+(find("mp4a")>=0?", mp4a.40.2":"")+'"';
}
function progressiveVideo_(item,signal,still){
 let source=null,buffer=null,objectUrl=null,failed=false,ended=false,next=0,chain=Promise.resolve();const pending=new Map();
 const active=()=>!failed&&!signal.aborted&&still();
 function detach(){if(!objectUrl)return;const u=objectUrl;objectUrl=null;if(videoObjectUrl===u)videoObjectUrl=null;URL.revokeObjectURL(u);}
 function fail(){failed=true;pending.clear();if(source?.readyState==="open")try{source.endOfStream();}catch{}detach();}
 const abort=()=>fail();signal.addEventListener("abort",abort,{once:true});
 function wait(target,name,action,ms=6000){
  return new Promise((resolve,reject)=>{let done=false;const finish=err=>{if(done)return;done=true;clearTimeout(timer);target.removeEventListener(name,ok);target.removeEventListener("error",bad);target.removeEventListener("abort",bad);signal.removeEventListener("abort",bad);err?reject(err):resolve();};const ok=()=>finish(),bad=()=>finish(Error("串流已中斷"));const timer=setTimeout(bad,ms);target.addEventListener(name,ok,{once:true});target.addEventListener("error",bad,{once:true});target.addEventListener("abort",bad,{once:true});signal.addEventListener("abort",bad,{once:true});try{if(!active())bad();else action?.();}catch(e){finish(e);}});
 }
 async function append(blob){
  if(!active())return;const data=await blob.arrayBuffer();if(!active())return;
  if(!source){const codec=fragmentedCodec_(new Uint8Array(data));if(!codec||!MediaSource.isTypeSupported(codec)){fail();return;}
   source=new MediaSource();objectUrl=URL.createObjectURL(source);videoObjectUrl=objectUrl;
   await wait(source,"sourceopen",()=>{item.src=objectUrl;item.load();},3500);if(!active())return;buffer=source.addSourceBuffer(codec);
  }
  await wait(buffer,"updateend",()=>buffer.appendBuffer(data),6000);
 }
 function push(i,blob){
  if(!active())return;pending.set(i,blob);
  while(pending.has(next)){const b=pending.get(next);pending.delete(next++);chain=chain.then(()=>append(b)).catch(()=>fail());}
 }
 async function finish(){
  await chain;if(!active()||!source||!buffer)return false;
  try{if(source.readyState==="open")source.endOfStream();ended=true;if(item.readyState<2)await wait(item,"loadeddata",null,2500);if(item.error||!active())throw Error("串流未確認");return true;}catch{fail();return false;}finally{signal.removeEventListener("abort",abort);}
 }
 return {push,finish,fail};
}
async function photoSource(file,order,token,g,signal,priority=false){
 const key=photoCacheKey(file),hit=photoCache.get(key);if(hit){if(priority)prioritizePhoto(key);return hit.promise;}
 const entry={objectUrl:null,promise:null};photoCache.set(key,entry);
 entry.promise=(async()=>{try{const blob=await queuePhoto(()=>fetchMediaBytes(file,order,token,g,null,()=>{},signal),signal,key,priority);if(signal.aborted||!validContext(g,order,token)||photoCache.get(key)!==entry)throw Error("讀取已取消");
 while(photoCacheBytes+blob.size>64*1048576){const old=Array.from(photoCache.entries()).find(([k,v])=>k!==key&&v.objectUrl&&k!==gallery?.activeKey);if(!old)break;URL.revokeObjectURL(old[1].objectUrl);photoCacheBytes-=old[1].size;photoCache.delete(old[0]);}
 if(photoCacheBytes+blob.size>64*1048576)throw Error("照片預覽容量已滿，請下載原始檔");entry.size=blob.size;entry.blob=blob;
 entry.objectUrl=URL.createObjectURL(blob);photoCacheBytes+=blob.size;return entry.objectUrl;
 }catch(e){if(photoCache.get(key)===entry)photoCache.delete(key);throw e;}})();return entry.promise;
}
function closeGallery(restore=true){
 const a=gallery;if(!a)return;gallery=null;a.revision++;document.removeEventListener("keydown",a.keydown);a.root.remove();document.body.style.overflow=a.oldOverflow;if(restore&&a.trigger?.isConnected)a.trigger.focus({preventScroll:true});
}
function openGallery(group,index,order,token,g,trigger){
 if(!validContext(g,order,token)||!group.length)return;
 closeGallery(false);stopViewer(by("repairReportMediaViewerV58"));
 const root=make("div");root.id="repairPhotoGalleryV60";root.setAttribute("role","dialog");root.setAttribute("aria-modal","true");root.setAttribute("aria-label","照片相簿");root.style.cssText="position:fixed;inset:0;z-index:2147483000;background:#0c1822;color:#fff;display:flex;flex-direction:column;box-sizing:border-box;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px);overscroll-behavior:contain";
 const bar=make("div");bar.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;flex:none";
 const title=make("div");title.style.cssText="font-size:16px;font-weight:700";
 function button(label,aria){const b=make("button",label);b.type="button";b.setAttribute("aria-label",aria||label);b.style.cssText="font:inherit;font-weight:700;color:#fff;background:#243b4b;border:1px solid #506572;border-radius:9px;min-width:44px;min-height:44px;padding:8px 12px;cursor:pointer";return b;}
 const close=button("✕","關閉照片相簿");close.onclick=()=>closeGallery();bar.append(title,close);root.appendChild(bar);
 const stage=make("div");stage.style.cssText="position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden";
 const canvas=make("div");canvas.style.cssText="width:100%;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:pan-y";
 const img=make("img");img.alt="";img.draggable=false;img.style.cssText="display:block;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none";canvas.appendChild(img);stage.appendChild(canvas);
 const message=make("div");message.setAttribute("role","status");message.style.cssText="position:absolute;left:16px;right:16px;bottom:12px;text-align:center;color:#fff;font-size:14px;background:#132735d9;border-radius:8px;padding:8px;pointer-events:none";stage.appendChild(message);
 const prev=button("❮","上一張照片"),next=button("❯","下一張照片");for(const [b,side] of [[prev,"left"],[next,"right"]]){b.style.cssText+=";position:absolute;top:50%;transform:translateY(-50%);"+side+":8px;z-index:1;background:#243b4bcc;padding:8px";stage.appendChild(b);}root.appendChild(stage);
 const controls=make("div");controls.style.cssText="display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap;padding:10px;flex:none";
 const zooms=[1,2,3].map(n=>{const b=button(n+"×");b.onclick=()=>setZoom(n);controls.appendChild(b);return b;});
 const download=button("下載原始檔");controls.appendChild(download);root.appendChild(controls);
 const hint=make("div","左右滑動切換照片｜放大時拖曳查看");hint.style.cssText="font-size:12px;color:#c5d2da;text-align:center;padding:0 8px 8px;flex:none";root.appendChild(hint);
 const a={root,revision:0,index,activeKey:null,trigger,oldOverflow:document.body.style.overflow,keydown:null};gallery=a;document.body.style.overflow="hidden";document.body.appendChild(root);let scale=1,start=null;
 const live=()=>gallery===a&&validContext(g,order,token);
 function setZoom(n){scale=n;canvas.style.overflow=n===1?"hidden":"auto";canvas.style.touchAction=n===1?"pan-y":"pan-x pan-y";canvas.style.alignItems=n===1?"center":"flex-start";canvas.style.justifyContent=n===1?"center":"flex-start";img.style.width=n*100+"%";img.style.height=n*100+"%";img.style.flexShrink="0";canvas.scrollLeft=0;canvas.scrollTop=0;zooms.forEach((b,i)=>{b.setAttribute("aria-pressed",String(i+1===n));b.style.background=i+1===n?"#2474a3":"#243b4b"});}
 function go(delta){if(!live())return;const i=a.index+delta;if(i>=0&&i<group.length)void show(i);}
 async function show(i){
  if(!live())return;stage.querySelectorAll("[data-gallery-retry]").forEach(x=>x.remove());const rev=++a.revision;a.index=i;const file=group[i];a.activeKey=photoCacheKey(file);title.textContent=file.kind+" "+(i+1)+" / "+group.length;prev.disabled=i===0;next.disabled=i===group.length-1;prev.style.opacity=prev.disabled?".25":"1";next.style.opacity=next.disabled?".25":"1";setZoom(1);
  const still=()=>live()&&a.revision===rev;
  img.removeAttribute("src");img.alt="";message.hidden=false;message.textContent="正在讀取原始照片…";const thumb=previewUrl(file);if(thumb)img.src=thumb;
  const signal=controller.signal;
  const task=photoSource(file,order,token,g,signal,true);
  for(const j of [i+1,i-1])if(group[j])void photoSource(group[j],order,token,g,signal,true).catch(()=>{});
  try{const src=await task;if(!still())return;img.onload=()=>{if(still())message.hidden=true;};img.onerror=()=>{if(still()){message.hidden=false;message.textContent="照片無法解碼，請下載原始檔。";}};img.src=src;if(img.complete&&img.naturalWidth)message.hidden=true;}
  catch(e){if(still()){message.hidden=false;message.textContent="照片讀取失敗，請點下方重試。";const retry=button("重試");retry.style.cssText+=";position:absolute;bottom:54px;left:50%;transform:translateX(-50%);";retry.onclick=()=>{retry.remove();void show(i);};stage.appendChild(retry);retry.dataset.galleryRetry="1";}}
 }
 prev.onclick=()=>go(-1);next.onclick=()=>go(1);
 canvas.addEventListener("touchstart",e=>{if(scale!==1||e.touches.length!==1){start=null;return;}start={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});
 canvas.addEventListener("touchcancel",()=>{start=null;},{passive:true});
 canvas.addEventListener("touchend",e=>{const p=start;start=null;if(!p||scale!==1||!e.changedTouches.length)return;const x=e.changedTouches[0].clientX-p.x,y=e.changedTouches[0].clientY-p.y;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.4)go(x<0?1:-1);},{passive:true});
 a.keydown=e=>{if(!live()){closeGallery(false);return;}if(e.key==="Escape"){e.preventDefault();closeGallery();}else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){if(scale===1){e.preventDefault();go(e.key==="ArrowLeft"?-1:1);}}else if(e.key==="Tab"){const items=[...root.querySelectorAll("button:not(:disabled)")];if(!items.length)return;if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}}};document.addEventListener("keydown",a.keydown);
 download.onclick=async()=>{if(!live())return;const file=group[a.index],rev=a.revision;download.disabled=true;try{const src=await photoSource(file,order,token,g,controller.signal,true);if(!live()||rev!==a.revision)return;const link=make("a");link.href=src;link.download=file.name;document.body.appendChild(link);link.click();link.remove();}catch{if(live()&&rev===a.revision){message.hidden=false;message.textContent="下載未完成，請重試。";}}finally{if(live())download.disabled=false;}};
 close.focus();void show(index);
}
async function view(file,order,token,g,download=false,card=null){
 const legacyViewer=by("repairReportMediaViewerV58"),viewer=card?.host||legacyViewer;
 if(!validContext(g,order,token))return;
 if(!download){stopViewer(legacyViewer);if(card){activeVideoCard=card;card.trigger.style.display="none";card.trigger.setAttribute("aria-expanded","true");card.host.hidden=false;const loading=make("div","正在開啟影片…");loading.setAttribute("role","status");loading.style.cssText="padding:12px;text-align:center;color:#47687d";const frame=make("div");frame.style.cssText="position:relative;aspect-ratio:16/9;background:#132735;border-radius:7px;overflow:hidden";const waiting=make("img");waiting.alt="";waiting.dataset.videoWaitPoster="1";waiting.style.cssText="width:100%;height:100%;object-fit:contain";const poster=previewUrl(file);if(poster)waiting.src=poster;else waiting.hidden=true;frame.appendChild(waiting);card.host.appendChild(frame);const cancel=make("button","關閉預覽");cancel.type="button";cancel.className="backbtn";cancel.onclick=()=>stopViewer(legacyViewer);card.host.append(loading,cancel);}}
 const revision=viewRevision;
 try{
  const t=!download&&file.mime.startsWith("image/")&&photoCache.has(photoCacheKey(file))&&ticket?ticket:await fresh(order,token,g);
  if(!validContext(g,order,token)||(!download&&revision!==viewRevision))return;
  if(download){const a=make("a");a.href=url(t.ticket,"file",file.id,true);a.rel="noreferrer";a.referrerPolicy="no-referrer";a.download=file.name;a.target="_blank";document.body.appendChild(a);a.click();a.remove();return;}
  if(card)viewer.replaceChildren();
  const title=make("div",(card?.label||file.kind)+"｜"+(file.size/1048576).toFixed(1)+" MB");title.style.cssText="font-weight:700;color:#234e6e;text-align:center;line-height:1.4";if(!card)viewer.appendChild(title);
  const item=make(file.mime.startsWith("video/")?"video":"img");item.referrerPolicy="no-referrer";item.style.cssText="display:block;width:100%;max-height:min(62vh,480px);object-fit:contain;border-radius:9px;background:#132735;margin:8px 0";
  const isVideo=item.tagName==="VIDEO";let videoInfo=null;const photoInfo=isVideo?null:make("div","正在開啟照片…");if(photoInfo){photoInfo.setAttribute("role","status");photoInfo.style.cssText="font-weight:600;color:#47687d;margin:8px 0";viewer.appendChild(photoInfo);}
  if(isVideo){item.controls=true;item.playsInline=true;item.preload="metadata";const poster=previewUrl(file);if(poster)item.poster=poster;videoInfo=make("div","正在讀取影片，請稍候…");videoInfo.setAttribute("role","status");videoInfo.style.cssText="font-weight:600;color:#47687d;margin:8px 0";viewer.appendChild(videoInfo);}else item.alt=file.kind;
  item.onerror=()=>{if(revision===viewRevision&&validContext(g,order,token)){if(videoInfo)videoInfo.textContent="影片無法播放，請重新開啟或下載原始檔。";else status("無法預覽原始格式或連線已中斷，請重新開啟或下載原檔。");ticket=null}};
  if(!isVideo){item.onload=()=>{if(revision===viewRevision&&validContext(g,order,token)){photoInfo.textContent="";}};item.onerror=()=>{if(revision===viewRevision&&validContext(g,order,token))photoInfo.textContent="此照片無法解碼，請下載原始檔。";};}
  if(item.tagName==="IMG"){
   const scroll=make("div");scroll.style.cssText="overflow:auto;max-height:65vh;touch-action:pan-x pan-y;border-radius:9px";scroll.appendChild(item);viewer.appendChild(scroll);
   const controls=make("div");controls.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0";
   for(const scale of [1,2,3]){const btn=make("button",scale+"×");btn.type="button";btn.className="backbtn";btn.setAttribute("aria-pressed",String(scale===1));btn.onclick=()=>{item.style.width=scale*100+"%";item.style.maxWidth="none";item.style.maxHeight=scale===1?"62vh":"none";controls.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));if(scale===1){scroll.scrollTop=0;scroll.scrollLeft=0}};controls.appendChild(btn)}viewer.appendChild(controls);
  }else{if(card){item.style.cssText="display:block;width:100%;aspect-ratio:16/9;max-height:62vh;object-fit:contain;border-radius:7px;background:#132735;margin:0";viewer.insertBefore(item,videoInfo);viewer.insertBefore(title,videoInfo);}else viewer.appendChild(item);}
  const save=make("a","下載原始檔");save.href=url(t.ticket,"file",file.id,true);save.download=file.name;save.target="_blank";save.rel="noreferrer";save.referrerPolicy="no-referrer";save.className="backbtn";save.style.cssText="display:inline-block;text-decoration:none;margin:6px 8px 6px 0";save.onclick=async e=>{if(!validContext(g,order,token)){e.preventDefault();return}if(t.expiresAt<=Date.now()+10000){e.preventDefault();try{const renewed=await fresh(order,token,g);if(!validContext(g,order,token))return;save.href=url(renewed.ticket,"file",file.id,true);t.expiresAt=renewed.expiresAt;t.ticket=renewed.ticket;status("下載授權已更新，請再點一次下載原始檔。")}catch(err){status("下載授權未確認："+err.message)}}};viewer.appendChild(save);
  const close=make("button","關閉預覽");close.type="button";close.className="backbtn";close.onclick=()=>stopViewer(legacyViewer);viewer.appendChild(close);
  if(card){const actions=make("div");actions.style.cssText="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch";for(const a of [save,close]){a.style.cssText="display:flex;align-items:center;justify-content:center;text-align:center;box-sizing:border-box;min-height:44px;margin:0;padding:8px 4px;text-decoration:none;line-height:1.4";actions.appendChild(a);}viewer.appendChild(actions);}
  if(!isVideo){
   try{const source=await photoSource(file,order,token,g,controller.signal);if(revision!==viewRevision||!validContext(g,order,token))return;item.src=source;scrollPreview_(viewer);}
   catch(e){if(revision===viewRevision&&validContext(g,order,token))photoInfo.textContent="照片讀取失敗，請重新點選照片或更新附件。";}
  }
  if(isVideo){
   const still=()=>revision===viewRevision&&validContext(g,order,token);
   const loading=()=>{clearTimeout(videoWatch);videoWatch=setTimeout(()=>{if(still()&&item.readyState<2)videoInfo.textContent="影片尚未載入完成，請重新開啟或下載原始檔。";},20000);};
   item.addEventListener("loadeddata",()=>{if(still()){clearTimeout(videoWatch);videoInfo.textContent="影片已就緒，點擊播放。";updateVideoPoster(file,item,g,order,token);if(card){const play=item.play();if(play&&typeof play.catch==="function")play.catch(()=>{});}}});
   item.addEventListener("playing",()=>{if(still()){clearTimeout(videoWatch);videoInfo.textContent="";}});
   if(file.size<=32*1048576){
    const ac=new AbortController();videoAbort=ac;let stream=null;let fallbackDone=false;
    try{const key=photoCacheKey(file),hit=cachedVideo?.key===key?cachedVideo.blob:null;
     if(!hit&&file.mime==="video/mp4"&&file.size>4*1048576&&typeof MediaSource!=="undefined"&&typeof MediaSource.isTypeSupported==="function")stream=progressiveVideo_(item,ac.signal,still);
     const blob=hit||await fetchMediaBytes(file,order,token,g,revision,(n,total)=>{if(still()&&item.paused)videoInfo.textContent="正在讀取影片 "+Math.round(n/total*100)+"%…";},ac.signal,stream?stream.push:null);
     if(!still()||ac.signal.aborted){stream?.fail();return;}cachedVideo={key,blob};
     const useBlob=()=>{if(fallbackDone||!still()||ac.signal.aborted)return;fallbackDone=true;const resume=item.currentTime||0,wasPlaying=!item.paused;stream?.fail();if(videoObjectUrl)URL.revokeObjectURL(videoObjectUrl);videoObjectUrl=URL.createObjectURL(blob);item.addEventListener("loadedmetadata",()=>{if(still()&&resume>0&&Number.isFinite(item.duration))try{item.currentTime=Math.min(resume,item.duration);}catch{}if(still()&&wasPlaying)item.play()?.catch(()=>{});},{once:true});item.src=videoObjectUrl;item.load();loading();};
     const played=stream?await stream.finish():false;
     if(!still()||ac.signal.aborted)return;
     if(!played)useBlob();else{item.addEventListener("error",useBlob,{once:true});if(item.error)useBlob();}
    }catch(e){stream?.fail();if(still()&&!ac.signal.aborted){videoInfo.textContent="影片讀取失敗，請重新開啟或下載原始檔。";ticket=null;}}
   }else{item.src=url(t.ticket,"file",file.id);item.load();loading();}
  }
 }catch(e){if(revision===viewRevision&&validContext(g,order,token)){if(card){stopViewer(legacyViewer);}status("附件讀取未確認："+e.message)}}
}
function scrollPreview_(viewer){if(typeof viewer.scrollIntoView==="function")viewer.scrollIntoView({block:"nearest",behavior:"smooth"});}
function status(s){const n=by("repairReportMediaStatusV58");if(n)n.textContent=s;}
async function load(){
 const order=current;if(!order)return;const g=++generation;let token;
 closeGallery(false);controller?.abort();clearPhotoCache();clearPosters();clearCachedVideo();controller=new AbortController();const signal=controller.signal;ticket=null;
 try{token=v10AuthToken_();}catch(e){status("請先登入機修管理員");return;}
 const grid=by("repairReportMediaGridV58"),viewer=by("repairReportMediaViewerV58");grid.replaceChildren();stopViewer(viewer);status("正在查詢報修及維修附件…");
 try{
  const t=await fresh(order,token,g);
  if(!validContext(g,order,token))return;
  const r=await fetch(url(t.ticket,"list"),{cache:"no-store",signal,referrerPolicy:"no-referrer"});
  const a=await r.json();if(!r.ok||!a.ok||a.orderNo!==order.no||a.epoch!==(order.photoEpoch||"")||!Array.isArray(a.files))throw Error("附件清單未確認");
  if(!validContext(g,order,token))return;
  const groups=groupAttachments(a.files);
  restoreRecentMedia(order,token,a.files);
  const posterJobs=[];
  status(a.files.length?"報修 "+(groups["報修照片"].length+groups["報修影片"].length)+" 件｜維修 "+(groups["維修照片"].length+groups["維修影片"].length)+" 件":"目前未找到已歸檔的附件；可能尚在同步或未上傳。");
  for(const kind of categories){const group=groups[kind],label=kind.endsWith("照片")?"照片":"影片";
   const title=make("div",kind+"（"+group.length+"）");title.style.cssText="font-weight:800;margin-top:12px;color:#234e6e";grid.appendChild(title);
   if(!group.length){const empty=make("p","目前無已歸檔附件");empty.style.cssText="font-size:13px;color:#657887;margin:4px 0 8px";grid.appendChild(empty);continue;}
   const row=make("div");row.style.cssText="display:grid;grid-template-columns:"+(label==="照片"?"repeat(3,minmax(0,1fr))":"repeat(auto-fit,minmax(min(100%,240px),1fr))")+";gap:8px;margin:8px 0;align-items:start";
   group.forEach((file,i)=>{
    const b=make("button");b.type="button";b.style.cssText="display:flex;flex-direction:column;align-items:center;gap:5px;background:#fff;border:1px solid #b7cfe0;border-radius:9px;padding:7px;min-height:48px;color:#234e6e;font-weight:700";
    if(label==="照片"){
      const tile=make("div");tile.style.cssText="position:relative;width:100%;aspect-ratio:1;overflow:hidden;border-radius:5px;background:#e3edf4;display:grid;place-items:center";
      const note=make("span","讀取中…");note.style.cssText="font-size:12px;color:#546b80;text-align:center;padding:3px";
      const im=make("img");im.decoding="async";im.referrerPolicy="no-referrer";im.alt="";im.hidden=true;im.style.cssText="width:100%;height:100%;object-fit:cover;position:absolute;inset:0";tile.append(note,im);b.appendChild(tile);
      const alive=()=>validContext(g,order,token)&&!signal.aborted;
      const failed=()=>{if(alive()){im.hidden=true;note.hidden=false;note.textContent="點擊查看照片";}};
      const original=()=>{photoSource(file,order,token,g,signal).then(src=>{if(alive()){im.onerror=failed;im.src=src;}}).catch(failed);};
      im.onload=()=>{if(alive()){im.hidden=false;note.hidden=true;}};
      const thumb=previewUrl(file);if(thumb){im.onerror=original;im.src=thumb;}else if(!["image/heic","image/heif"].includes(file.mime))original();else failed();
    }
    if(label==="影片"){const frame=make("div");frame.style.cssText="position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:7px;background:#162b3b;display:grid;place-items:center";const im=make("img");im.alt="";im.dataset.videoPoster=photoCacheKey(file);im.style.cssText="width:100%;height:100%;object-fit:contain;position:absolute;inset:0";const poster=previewUrl(file);if(poster){im.src=poster;im.hidden=false;}else{im.hidden=true;const fallback=make("span","影片");fallback.dataset.posterPlaceholder="1";fallback.style.cssText="position:absolute;bottom:8px;left:8px;color:#d5e5ed;font-size:12px";frame.appendChild(fallback);}frame.appendChild(im);const play=make("span","▶");play.setAttribute("aria-hidden","true");play.style.cssText="position:relative;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:#132735c9;border:1px solid #ffffff80;color:white;font-size:23px;padding-left:3px;box-sizing:border-box";frame.appendChild(play);b.appendChild(frame);}
    if(label==="影片"){b.style.justifyContent="center";b.style.textAlign="center";b.style.paddingBlock="10px";b.style.lineHeight="1.35";}
    const caption=make("span",kind+" "+(i+1));
    if(label==="影片"){caption.style.cssText="display:block;line-height:1.35;margin:0;padding:0;text-align:center";}
    b.appendChild(caption);
    if(label==="照片"){b.onclick=()=>openGallery(group,i,order,token,g,b);row.appendChild(b);}
    else{const wrap=make("div"),host=make("div");wrap.style.cssText="min-width:0;width:100%;box-sizing:border-box;border:1px solid #b7cfe0;border-radius:9px;padding:7px;background:#fff";b.style.width="100%";b.style.border="0";b.style.padding="0";host.hidden=true;host.style.cssText="min-width:0;box-sizing:border-box;width:100%;padding:0;background:#fff";b.setAttribute("aria-expanded","false");wrap.append(b,host);row.appendChild(wrap);const card={host,trigger:b,label:kind+" "+(i+1),key:photoCacheKey(file)};b.onclick=()=>view(file,order,token,g,false,card);if(file.mime==="video/mp4"&&!previewUrl(file)&&posterJobs.length<4)posterJobs.push(file);}
   });grid.appendChild(row);
  }
  // Bound automatic poster traffic to four small ranges, sequentially.
  void (async()=>{for(const file of posterJobs){if(signal.aborted||!validContext(g,order,token))break;try{await earlyVideoPoster(file,order,token,g,signal);}catch{}}})();
 }catch(e){if(validContext(g,order,token))status("尚未取得原始附件："+e.message+"。請按重新整理。")}
}
function open(order){
 // Reuse only a short-lived, same-session, same-generation cache after a new authorized list.
 if(current){clear(true);}else if(recentMedia&&(recentMedia.no!==order?.no||recentMedia.epoch!==order?.photoEpoch))clearRecentMedia();
 if(!window.__mrMediaV58Ready||!order?._live){clear();return;}current=order;by("repairReportMediaV58").hidden=false;
 by("repairReportMediaRefreshV58").onclick=()=>{clearRecentMedia();load();};void load();
}
window.repairMediaV58={open,clear,suspend:()=>clear(true)};
window.addEventListener('pagehide',()=>clear());
})();