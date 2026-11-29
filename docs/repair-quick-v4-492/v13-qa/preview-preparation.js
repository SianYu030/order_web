/* V13 isolated browser media preparation. No uploads, credentials, or LINE operations. */
(function(root){
"use strict";
const pending=new WeakMap();
let lane=Promise.resolve();
function need(c,s){if(!c)throw Error(s)}
function timeout(p,ms,code){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(code)),ms)})]).finally(()=>clearTimeout(timer))}
function waitEvent(target,events,action,ms){
 let clean=()=>{};
 const p=new Promise((resolve,reject)=>{
  const handlers=events.map(e=>[e,()=>{clean();resolve(e)}]);
  const error=()=>{clean();reject(Error("DECODE_FAILED"))};
  clean=()=>{for(const [e,h] of handlers)target.removeEventListener(e,h);target.removeEventListener("error",error)};
  for(const [e,h] of handlers)target.addEventListener(e,h,{once:true});
  target.addEventListener("error",error,{once:true});
  try{action()}catch(e){clean();reject(e)}
 });
 return timeout(p,ms,"FRAME_TIMEOUT").finally(clean);
}
async function sha(bytes){const d=await root.crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(d),v=>v.toString(16).padStart(2,"0")).join("")}
async function frame(file,meta){
 const doc=root.document,video=doc.createElement("video"),canvas=doc.createElement("canvas");
 const url=root.URL.createObjectURL(file);
 try{
  video.muted=true;video.playsInline=true;video.preload="auto";
  video.setAttribute("playsinline","");
  await waitEvent(video,["loadedmetadata"],()=>{video.src=url;video.load()},4000);
  need(video.videoWidth===meta.width&&video.videoHeight===meta.height,"DECODE_DIMENSION_MISMATCH");
  need(Number.isFinite(video.duration)&&video.duration>0,"VIDEO_DURATION");
  // A frame near the beginning, selected from the same immutable original.
  const target=Math.min(0.25,video.duration/4);
  if(video.readyState<2)await waitEvent(video,["loadeddata"],()=>{},4000);
  if(Math.abs(video.currentTime-target)>0.001)await waitEvent(video,["seeked"],()=>{video.currentTime=target},4000);
  need(video.readyState>=2,"FRAME_UNAVAILABLE");
  const scale=Math.min(1,960/Math.max(meta.width,meta.height));
  canvas.width=Math.max(1,Math.round(meta.width*scale));canvas.height=Math.max(1,Math.round(meta.height*scale));
  const ctx=canvas.getContext("2d",{alpha:false});need(ctx,"CANVAS_UNAVAILABLE");
  ctx.drawImage(video,0,0,canvas.width,canvas.height);
  let blob=await timeout(new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.88)),3000,"PREVIEW_TIMEOUT");
  need(blob&&blob.size>0,"PREVIEW_ENCODING");
  if(blob.size>1048576)blob=await timeout(new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.75)),3000,"PREVIEW_TIMEOUT");
  need(blob&&blob.size<=1048576&&blob.type==="image/jpeg","PREVIEW_SIZE");
  const bytes=new Uint8Array(await blob.arrayBuffer()),previewMeta=root.repairV13MediaGuard.jpeg(bytes);
  need(previewMeta.ok&&root.repairV13MediaGuard.ratioMatch(meta,previewMeta),"PREVIEW_INVALID");
  return {preview:blob,previewSha:await sha(bytes),previewMeta,frameTime:video.currentTime};
 }finally{
  try{video.pause();video.removeAttribute("src");video.load()}catch{}
  root.URL.revokeObjectURL(url);canvas.width=1;canvas.height=1;
 }
}
async function run(file){
 try{
  need(file&&typeof file.arrayBuffer==="function"&&file.size>0,"FILE_INVALID");
  const g=root.repairV13MediaGuard;need(g&&root.crypto?.subtle,"ENVIRONMENT_UNAVAILABLE");
  need(file.size<=g.limits.video,"VIDEO_SIZE");
  const bytes=new Uint8Array(await file.arrayBuffer()),meta=g.mp4(bytes);
  need(meta.ok,meta.reason||"UNSUPPORTED_VIDEO");
  const originalSha=await sha(bytes),result=await frame(file,meta);
  return {ok:true,route:"candidate",original:file,originalSha,originalBytes:file.size,meta,...result};
 }catch(e){return {ok:false,route:"v12",reason:String(e?.message||"PREPARATION_FAILED").slice(0,100),original:file}}
}
function prepare(file){
 if(!file||typeof file!=="object")return Promise.resolve({ok:false,route:"v12",reason:"FILE_INVALID",original:file});
 if(pending.has(file))return pending.get(file);
 const job=lane.then(()=>run(file));
 lane=job.then(()=>{},()=>{});
 pending.set(file,job);
 return job;
}
// Submit path must not wait for preparation indefinitely. It may retain the original V12 path.
async function getReady(file,ms=350){
 const job=pending.get(file);
 if(!job)return {ok:false,route:"v12",reason:"NOT_PREPARED",original:file};
 try{return await timeout(job,Math.max(0,Math.min(ms,1000)),"PREPARE_PENDING")}catch(e){return {ok:false,route:"v12",reason:"PREPARE_PENDING",original:file}}
}
root.repairV13Preview=Object.freeze({prepare,getReady,version:"v13-preview-qa-1"});
})(globalThis);