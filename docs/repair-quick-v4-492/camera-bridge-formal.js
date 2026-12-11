/* Restore the Nov 25 13:54 capture path (b4568be4), with current attachment safeguards.
 * Existing direct video element; no fullscreen compositor, no Canvas capture,
 * no synthetic native camera fallback. Prefer 1080p/60, retain 1080p/30 compatibility.
 */
(function installBaselineCamera(){
"use strict";
const w=window,d=document,hook=w.repairVideoTestBridge;
const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
if(!ios||!hook)return;
const maxBytesV75_=()=> (window.__mrAttachmentCapsV75===true?150:100)*1048576;
const recordingLimitV75_=()=>maxBytesV75_()-10*1048576;
let active=null;
const get=id=>d.getElementById(id);
function context(kind){
 const mode=get(kind==="report"?"reportMode":"repairMode");
 if(!mode||mode.classList.contains("hidden"))return "";
 if(kind==="repair"){
  const order=repairState.order,detail=get("repairDetailCard");
  if(!detail||detail.classList.contains("hidden")||!order||!order.no)return "";
  return JSON.stringify([cameraContextRevision_,order.no,order.photoEpoch,currentRepairUser]);
 }
 return JSON.stringify([cameraContextRevision_,state.dept,state.person,state.machine,state.requestId]);
}

function same(s){return active===s&&context(s.kind)===s.context&&hook.getFile(s.kind)===s.previous}
function fullHD(width,height){return Math.min(width,height)>=1080&&Math.max(width,height)>=1920}
function readMetadata(file,poster){
 return new Promise((resolve,reject)=>{
  const v=d.createElement("video"),url=URL.createObjectURL(file);
  let done=false,disposed=false;
  function dispose(){if(disposed)return;disposed=true;v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}
  function finish(error){if(done)return;done=true;clearTimeout(timer);v.onloadedmetadata=null;v.onerror=null;if(error){dispose();reject(error)}else resolve({file,video:v,url,width:v.videoWidth,height:v.videoHeight,duration:v.duration,dispose})}
  const timer=setTimeout(()=>finish(Error("無法確認錄影解析度")),10000);
  v.preload="metadata";v.playsInline=true;v.controls=true;
  if(typeof poster==="string"&&poster.startsWith("data:image/jpeg;base64,")&&poster.length<300000)v.poster=poster;
  v.onloadedmetadata=()=>finish();
  v.onerror=()=>finish(Error("無法讀取錄影檔案"));
  v.src=url;
 });
}

function el(tag,text){const e=d.createElement(tag);if(text)e.textContent=text;return e}
function release(s){
 clearInterval(s.timer);clearTimeout(s.limitTimer);clearTimeout(s.stopTimer);
 s.cancelAcquire?.();s.cancelPreview?.();
 if(s.stream){s.stream.getTracks().forEach(t=>{try{t.stop()}catch(_){}});s.stream=null;}
 try{s.camera.pause();s.camera.srcObject=null}catch(_){}
 s.controls.hidden=true;s.controls.dataset.phase="idle";s.button.disabled=false;s.stop.disabled=true;
}
function close(s,message){
 if(active!==s)return;
 active=null;
 const r=s.recorder;s.recorder=null;
 if(r){r.ondataavailable=null;r.onstop=null;r.onerror=null;if(r.state!=="inactive"){try{r.stop()}catch(_){}}}
 release(s);
 if(message){s.note.textContent=message;s.note.hidden=false;}
}
function cameraDimensions(portrait){
 return portrait?{width:1080,height:1920}:{width:1920,height:1080};
}
function viewPortrait(){
 return w.innerHeight>=w.innerWidth;
}
function requestedVideo(portrait,fps){
 const dims=cameraDimensions(portrait);
 return {facingMode:{ideal:"environment"},width:{ideal:dims.width},height:{ideal:dims.height},aspectRatio:{ideal:dims.width/dims.height},frameRate:{ideal:fps,max:fps}};
}
function acquire(s,fps){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const timer=setTimeout(()=>finish(Error("相機啟動逾時")),15000);
  function finish(error,stream){
   if(settled||!same(s)){if(stream)stream.getTracks().forEach(t=>t.stop());if(!settled){settled=true;clearTimeout(timer);reject(Error("相機已取消"))}return}
   settled=true;clearTimeout(timer);s.cancelAcquire=null;
   if(error)reject(error);else resolve(stream);
  }
  s.cancelAcquire=()=>{if(!settled){settled=true;clearTimeout(timer);reject(Error("相機已取消"))}};
  try{Promise.resolve(navigator.mediaDevices.getUserMedia({video:requestedVideo(s.portrait,fps),audio:true})).then(stream=>finish(null,stream),error=>finish(error));}catch(error){finish(error)}
 });
}
// Do not sacrifice Full HD to achieve a higher frame rate.
function suitableTrack(stream){
 const track=stream.getVideoTracks()[0],settings=track?.getSettings?.()||{};
 return !!track&&settings.facingMode!=="user"&&(!settings.width||!settings.height||fullHD(settings.width,settings.height));
}
async function acquirePreferred(s){
 let stream;
 try{
  stream=await acquire(s,60);
  if(!same(s)){stream.getTracks().forEach(t=>t.stop());throw Error("相機已取消")}
  if(suitableTrack(stream))return stream;
  stream.getTracks().forEach(t=>t.stop());stream=null;
 }catch(error){
  if(!same(s)||!["OverconstrainedError","ConstraintNotSatisfiedError","NotSupportedError","NotReadableError","AbortError"].includes(error?.name))throw error;
 }
 if(!same(s))throw Error("相機已取消");
 s.status.textContent="正在使用 1080p 相容錄影模式…";
 return acquire(s,30);
}
// Ask the current track for 60fps only if the browser advertises it.
 // Keep the original live stream, and restore the known-good constraints if
 // the attempt changes resolution or selects the front camera.
async function preferTrack60(s,track){
 const before=track.getSettings?.()||{};
 if(Number(before.frameRate)>=50)return before;
 let caps;try{caps=track.getCapabilities?.()}catch(_){}
 if(!track.applyConstraints||!(Number(caps?.frameRate?.max)>=60)||!fullHD(before.width,before.height))return before;
 const original=track.getConstraints?.()||{};
 try{
  await track.applyConstraints({...original,width:{exact:before.width},height:{exact:before.height},frameRate:{exact:60}});
 }catch(_){}
 if(!same(s))throw Error("相機已取消");
 let after=track.getSettings?.()||{};
 if(!fullHD(after.width,after.height)||after.facingMode==="user"){
  await track.applyConstraints({...original,width:{exact:before.width},height:{exact:before.height},frameRate:{ideal:30,max:30}});
  if(!same(s))throw Error("相機已取消");
  after=track.getSettings?.()||{};
 }
 return after;
}
// Keep existing capture constraints when normalizing optical zoom.
async function normalizeZoom(track){
 try{
  const caps=track.getCapabilities?.();
  if(caps?.zoom&&caps.zoom.min<=1&&caps.zoom.max>=1){
   const original=track.getConstraints?.();
   // applyConstraints replaces the previous constraints rather than merging.
   // Do not reset the negotiated resolution or frame rate on older browsers.
   if(original)await track.applyConstraints({...original,advanced:[...(original.advanced||[]),{zoom:1}]});
  }
 }catch(_){}
}
async function preferOrientation(s,track){
 const before=track.getSettings?.()||{};
 if(!fullHD(before.width,before.height)||(before.height>=before.width)===s.portrait||!track.applyConstraints||!track.getConstraints)return before;
 const original=track.getConstraints()||{},dims=cameraDimensions(s.portrait);
 try{await track.applyConstraints({...original,width:{exact:dims.width},height:{exact:dims.height},aspectRatio:{ideal:dims.width/dims.height}})}catch(_){}
 if(!same(s))throw Error("相機已取消");
 let after=track.getSettings?.()||{};
 if(!fullHD(after.width,after.height)||after.facingMode==="user"){
  await track.applyConstraints({...original,width:{exact:before.width},height:{exact:before.height},aspectRatio:{ideal:before.width/before.height}});
  if(!same(s))throw Error("相機已取消");
  after=track.getSettings?.()||{};
 }
 return after;
}
function recordingProfile(settings){
 const fps=Number(settings?.frameRate);
 return {fps:Number.isFinite(fps)&&fps>0?Math.round(fps):null,bitrate:fps>=50?12000000:8000000};
}
// Short, optional audible cues; failure must never interrupt recording.
function playCue(kind){
 try{
  const Audio=w.AudioContext||w.webkitAudioContext;if(!Audio)return;
  const ctx=new Audio();const expires=Date.now()+500;
  const dispose=()=>{try{Promise.resolve(ctx.close()).catch(()=>{})}catch(_){}};
  const play=()=>{
   if(ctx.state!=="running"||Date.now()>expires){dispose();return}
   try{
    const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
    osc.type="sine";osc.frequency.setValueAtTime(kind==="start"?740:540,now);
    osc.frequency.exponentialRampToValueAtTime(kind==="start"?1040:360,now+.085);
    gain.gain.setValueAtTime(.001,now);gain.gain.exponentialRampToValueAtTime(.10,now+.012);gain.gain.exponentialRampToValueAtTime(.001,now+.12);
    osc.connect(gain);gain.connect(ctx.destination);osc.onended=dispose;osc.start(now);osc.stop(now+.13);
   }catch(_){dispose()}
  };
  if(ctx.state==="running")play();else Promise.resolve(ctx.resume()).then(play,dispose);
  setTimeout(dispose,800);
 }catch(_){}
}
function phase(s,value){
 s.phase=value;s.controls.dataset.phase=value;
 s.stop.disabled=value!=="ready"&&value!=="recording";
 const label=value==="recording"?"停止錄影並預覽":value==="saving"?"正在儲存影片":"開始錄影";
 s.stop.setAttribute("aria-label",label);s.stop.textContent=label;
}
function showStatus(s,seconds=0){
 const v=s.camera,p=s.profile;
 const dims=v.videoWidth&&v.videoHeight?v.videoWidth+" × "+v.videoHeight:"1080p";
 const landscapeMismatch=v.videoWidth>v.videoHeight&&viewPortrait();
 s.controls.dataset.viewMismatch=landscapeMismatch?"landscape":"none";
 const time=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 s.status.textContent=(s.phase==="recording"?(seconds<2?"● 已開始錄影｜":"● 錄影中｜"):"")+dims+" · "+(p?.fps?p.fps+" FPS":"FPS 未確認")+"｜"+time+(landscapeMismatch?"｜橫向相機：橫拿手機可完整顯示":"");
}
function waitPreview(s){
 return new Promise((resolve,reject)=>{
  const v=s.camera;let done=false,timer,interval,frameId;
  const events=["loadeddata","canplay","playing","resize","timeupdate"];
  function finish(error){
   if(done)return;done=true;clearTimeout(timer);clearInterval(interval);
   for(const event of events)v.removeEventListener(event,check);
   if(frameId!=null&&v.cancelVideoFrameCallback)v.cancelVideoFrameCallback(frameId);
   s.cancelPreview=null;error?reject(error):resolve();
  }
  function check(){
   if(!same(s)){finish(Error("相機已取消"));return}
   if(!fullHD(v.videoWidth,v.videoHeight)||v.paused||v.readyState<2)return;
   if(v.currentTime>0||s.previewFrameSeen)finish();
  }
  s.cancelPreview=()=>finish(Error("相機已取消"));
  for(const event of events)v.addEventListener(event,check);
  timer=setTimeout(()=>finish(Error("相機預覽未就緒，未開始錄影")),12000);
  interval=setInterval(check,150);
  if(v.requestVideoFrameCallback)frameId=v.requestVideoFrameCallback(()=>{s.previewFrameSeen=true;check()});
  check();
 });
}
function requestStop(s){
 if(!same(s)){close(s);return}
 if(s.phase!=="recording"||!s.recorder||s.recorder.state==="inactive")return;
 phase(s,"saving");s.status.textContent="已停止錄影｜正在儲存影片…";clearInterval(s.timer);clearTimeout(s.limitTimer);
 s.stopTimer=setTimeout(()=>close(s,"錄影儲存逾時，原影片仍保留。"),15000);
 try{s.recorder.stop();playCue("stop")}catch(_){close(s,"停止錄影失敗，原影片仍保留。")}
}
async function finish(s){
 if(!same(s)){close(s);return}
 clearTimeout(s.stopTimer);
 let verified=null,handedOff=false;
 try{
  const type=(s.recorder.mimeType||s.chunks[0]?.type||s.mime||"").split(";")[0];
  if(!["video/mp4","video/webm"].includes(type))throw Error("影片格式無法確認");
  if(!s.bytes||s.bytes>maxBytesV75_())throw Error("影片空白或超過 "+Math.floor(maxBytesV75_()/1048576)+" MB");
  const file=new File(s.chunks,"MR_video_"+Date.now()+(type==="video/mp4"?".mp4":".webm"),{type});
  if(!file.size||file.size>maxBytesV75_())throw Error("影片空白或超過 "+Math.floor(maxBytesV75_()/1048576)+" MB");
  s.chunks=[];release(s);s.button.disabled=true;
  verified=await readMetadata(file,"");
  if(!same(s)){close(s);return}
  if(!fullHD(verified.width,verified.height))throw Error("實際錄影未達 1080p："+verified.width+" × "+verified.height+"，未替換原影片");
  if(!hook.acceptCameraFile(s.kind,file,"",verified))throw Error("附件未接收");
  handedOff=true;
  close(s,"錄影完成，影片已加入附件。");
 }catch(error){close(s,String(error.message||error)+"。原影片仍保留。")}
 finally{if(verified&&!handedOff)verified.dispose()}
}
async function start(s){
 if(active)return;
 const ctx=context(s.kind);if(!ctx)return;
 if(!w.isSecureContext||!navigator.mediaDevices?.getUserMedia||!w.MediaRecorder){s.note.hidden=false;s.note.textContent="此瀏覽器不支援網頁高畫質錄影，請用 Safari 或從相簿選取原影片。";return}
 s.context=ctx;s.portrait=viewPortrait();s.previous=hook.getFile(s.kind);s.recorder=null;s.stream=null;s.chunks=[];s.bytes=0;s.previewFrameSeen=false;s.note.hidden=true;s.button.disabled=true;s.controls.hidden=false;phase(s,"opening");s.status.textContent="正在開啟相機…｜00:00";
 active=s;
 try{
  const stream=await acquirePreferred(s);if(!same(s)){stream.getTracks().forEach(t=>t.stop());close(s);return}
  s.stream=stream;const track=stream.getVideoTracks()[0];if(!track)throw Error("找不到相機");
  // Retain the original 1x zoom normalization from the Nov 25 capture.
  await normalizeZoom(track);
  if(!same(s)){close(s);return}
  await preferOrientation(s,track);
  if(!same(s)){close(s);return}
  const settings=await preferTrack60(s,track);
  if(!same(s)){close(s);return}
  if(settings.facingMode==="user")throw Error("未取得後置相機");
  if(settings.width&&settings.height&&!fullHD(settings.width,settings.height))throw Error("相機未提供 1080p");
  const types=["video/mp4","video/webm;codecs=vp8,opus","video/webm"];
  const mime=types.find(t=>MediaRecorder.isTypeSupported(t));
  if(!mime)throw Error("瀏覽器未提供支援的錄影格式");
  s.profile=recordingProfile(settings);
  const options={videoBitsPerSecond:s.profile.bitrate,audioBitsPerSecond:128000,mimeType:mime};
  const recorder=new MediaRecorder(stream,options);s.recorder=recorder;s.mime=mime;
  // Preserve the working direct stream/video binding. Creating a recorder
  // does not start recording; only the shutter click calls recorder.start().
  s.camera.srcObject=stream;try{Promise.resolve(s.camera.play()).catch(()=>{})}catch(_){}
  recorder.ondataavailable=e=>{if(active!==s||s.recorder!==recorder||!e.data?.size)return;s.chunks.push(e.data);s.bytes+=e.data.size;if(s.bytes>=recordingLimitV75_())requestStop(s)};
  recorder.onstop=()=>{if(active===s&&s.recorder===recorder)void finish(s)};
  recorder.onerror=()=>close(s,"錄影中斷，原影片仍保留。");
  stream.getTracks().forEach(t=>t.addEventListener("ended",()=>{if(active===s&&s.phase!=="saving")close(s,"相機或麥克風中斷，原影片仍保留。")}));
  await waitPreview(s);
  if(!same(s)){close(s);return}
  phase(s,"ready");showStatus(s,0);
 }catch(error){close(s,"無法開啟高畫質相機："+String(error.message||error)+"。原影片仍保留。")}
}
function shutter(s){
 if(!same(s)){close(s);return}
 if(s.phase==="recording"){requestStop(s);return}
 if(s.phase!=="ready"||!s.recorder||s.recorder.state!=="inactive")return;
 try{
  if(!fullHD(s.camera.videoWidth,s.camera.videoHeight)||s.camera.paused||s.camera.readyState<2)throw Error("相機預覽未就緒");
  s.recorder.start(1000);phase(s,"recording");playCue("start");
  const started=Date.now();
  const tick=()=>{if(active===s&&s.phase==="recording")showStatus(s,Math.floor((Date.now()-started)/1000))};
  tick();s.timer=setInterval(tick,250);s.limitTimer=setTimeout(()=>requestStop(s),90000);
 }catch(error){close(s,"無法開始錄影："+String(error.message||error)+"。原影片仍保留。")}
}

for(const kind of ["report","repair"]){
 const label=get(kind+"VideoRecordStart"),native=get(kind+"VideoCapture"),pilot=get(kind+"VideoPilot");
 if(!label||!native||!pilot)continue;
 const button=el("button","🎥 高畫質錄影");button.type="button";button.className="filebox video-picker";button.id=kind+"VideoRecordStart";
 // Keep the input accessible to existing attachment/clear code; no native
 // picker is triggered implicitly, avoiding silent low-resolution captures.
 native.hidden=true;pilot.appendChild(native);label.replaceWith(button);
 const controls=el("div");controls.className="video-record-controls";controls.hidden=true;
 const camera=el("video");camera.muted=true;camera.defaultMuted=true;camera.autoplay=true;camera.playsInline=true;camera.setAttribute("playsinline","");camera.style.maxHeight="52vh";camera.style.objectFit="contain";camera.style.background="#101820";
 const status=el("div","");status.className="photo-note";status.setAttribute("role","status");
 const stop=el("button","開始錄影");stop.type="button";stop.className="smallbtn";stop.setAttribute("aria-label","開始錄影");stop.disabled=true;
 const cancel=el("button","取消");cancel.type="button";cancel.className="smallbtn";
 const note=el("div","");note.className="photo-note video-hint";note.hidden=true;
 controls.append(camera,status,stop,cancel);
 button.parentElement.insertAdjacentElement("afterend",controls);controls.insertAdjacentElement("afterend",note);
 const s={kind,button,controls,camera,status,stop,note};
 button.addEventListener("click",()=>void start({...s}));stop.addEventListener("click",()=>{if(active?.kind===kind)shutter(active)});cancel.addEventListener("click",()=>{if(active?.kind===kind)close(active)});
}
d.addEventListener("visibilitychange",()=>{if(d.hidden&&active?.stream)close(active,"錄影已中斷，原影片仍保留。")});
w.addEventListener("pagehide",()=>{if(active)close(active)});
d.addEventListener("click",event=>{if(active&&event.target?.closest?.("#submitBtn,#saveRepairBtn,#completeRepairBtn")){event.preventDefault();event.stopImmediatePropagation()}},true);
w.__repairCameraMode="baseline-1125-portrait-v5";
})();
