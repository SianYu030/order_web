/* Direct binary intake: activated only when both existing MR authority and cloud are ready. */
(function(root){
'use strict';
const CHUNK=6*1024*1024,MAX=50*1024*1024,HOST='https://ppjbjenlzbpatzoabzxr.storage.supabase.co',ALIAS='https://ppjbjenlzbpatzoabzxr.supabase.co',ENDPOINT=HOST+'/storage/v1/upload/resumable/sign',BUCKET='repair-intake-private-v1';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v),need=(v,e)=>{if(!v)throw Error(e)},b64=v=>btoa(String.fromCharCode(...new TextEncoder().encode(v)));
function loc(v){const u=new URL(v,ENDPOINT);need([HOST,ALIAS].includes(u.origin)&&u.pathname.startsWith('/storage/v1/upload/resumable/')&&!u.username&&!u.password&&!u.hash,'UNEXPECTED_STORAGE_LOCATION');return u.href}
function same(r,c){return r&&r.sessionId===c.sessionId&&r.orderNo===c.orderNo&&r.epoch===c.epoch&&r.size===c.size}

async function timedFetch(fetcher,url,init={},ms=45000){
 const ctl=new AbortController(),parent=init.signal;const abort=()=>ctl.abort();
 if(parent?.aborted)throw Error('UPLOAD_CANCELLED');
 parent?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,ms);
 try{return await fetcher(url,{...init,signal:ctl.signal})}
 finally{clearTimeout(timer);parent?.removeEventListener('abort',abort)}
}
async function uploadDraft(file,context,api,opt={}){
 const {draftId,sha256,mime}=context,c={draftId,sha256,mime,size:file.size};
 need(uuid(draftId)&&/^[a-f0-9]{64}$/.test(sha256)&&/^video\//.test(mime)&&c.size>0&&c.size<=MAX,'DRAFT_CONTEXT_INVALID');
 const assertId=r=>{need(r?.ok===true&&r.draftId===draftId&&r.sha256===sha256&&r.mime===mime&&r.size===c.size,'DRAFT_RECEIPT_MISMATCH');return r};
 const g=assertId(await api('draftReserveV56',c));
 if(g.verified===true)return g;
 need(g.bucket===BUCKET&&g.object==='draft-v55/'+draftId+'/original'&&typeof g.token==='string'&&g.token.length>20&&g.token.length<4096,'DRAFT_GRANT_INVALID');
 const request=(url,init)=>timedFetch(opt.fetch||fetch,url,{...init,credentials:'omit',redirect:'error',cache:'no-store',signal:opt.signal,headers:{'Tus-Resumable':'1.0.0','x-signature':g.token,...init.headers}},45000);
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 let url=opt.resume?.get(draftId),offset=0;
 async function head(){const r=await request(url,{method:'HEAD'});const n=r.headers.get('Upload-Offset');need(r.ok&&n!==null&&/^\d+$/.test(n)&&Number(n)<=c.size,'DRAFT_HEAD_INVALID');return Number(n)}
 async function committed(){const r=assertId(await api('draftCommitV56',c));return r.verified===true?r:null}
 if(url){url=loc(url);offset=await head()}
 else{
   const meta={bucketName:g.bucket,objectName:g.object,contentType:mime,cacheControl:'0'},first=Math.min(CHUNK,c.size);
   const r=await request(ENDPOINT,{method:'POST',headers:{'Upload-Length':String(c.size),'Upload-Metadata':Object.entries(meta).map(([k,v])=>k+' '+b64(v)).join(','),'Content-Type':'application/offset+octet-stream'},body:file.slice(0,first)});
   need(r.status===201&&r.headers.get('Location'),'DRAFT_CREATE_FAILED');url=loc(r.headers.get('Location'));opt.resume?.set(draftId,url);
   const n=r.headers.get('Upload-Offset');offset=n===null?await head():Number(n);need(offset===0||offset===first,'DRAFT_OFFSET_INVALID');
 }
 opt.progress?.(offset,c.size);
 while(offset<c.size){
   const start=offset,end=Math.min(start+CHUNK,c.size);
   let advanced=false,last;
   for(let attempt=0;attempt<3&&!advanced;attempt++){
     if(opt.signal?.aborted)throw Error('UPLOAD_CANCELLED');
     try{const r=await request(url,{method:'PATCH',headers:{'Content-Type':'application/offset+octet-stream','Upload-Offset':String(start)},body:file.slice(start,end)});const n=r.headers.get('Upload-Offset');need(r.status===204&&n!==null&&Number(n)===end,'DRAFT_PATCH_UNCONFIRMED');offset=end;advanced=true}
     catch(e){last=e;if(opt.signal?.aborted)throw e;try{offset=await head();need(offset>=start&&offset<=end,'DRAFT_OFFSET_CONFLICT');if(offset>start){advanced=true;break}}catch(headError){last=headError;const done=await committed().catch(()=>null);if(done){opt.resume?.delete(draftId);return done}}
       if(attempt<2)await pause(750*(attempt+1));
     }
   }
   if(!advanced)throw last||Error('DRAFT_RETRY_LIMIT');
   opt.progress?.(offset,c.size);
 }
 const result=await committed();need(result,'DRAFT_NOT_VERIFIED');opt.resume?.delete(draftId);return result;
}

async function upload(file,context,api,opt={}){
 const c={sessionId:context.sessionId,orderNo:context.orderNo,epoch:context.epoch,size:file.size};
 need(uuid(c.sessionId)&&uuid(c.epoch)&&/^MR20[0-9]{8}$/.test(c.orderNo)&&Number.isInteger(c.size)&&c.size>0&&c.size<=MAX,'INTAKE_CONTEXT_INVALID');
 const fetcher=opt.fetch||fetch,signal=opt.signal,mem=opt.resume||new Map(),key=c.sessionId+':'+c.epoch;
 const hash=opt.hash||await hashFile(file);
 const assertReceipt=r=>{need(same(r,c)&&r.uploadState==='verified'&&r.sha256===hash&&/^[a-f0-9]{32}$/.test(r.md5||''),'CLOUD_RECEIPT_UNVERIFIED');mem.delete(key);return r};
 if(!opt.grant){const current=await api('status',{...c,sha256:hash});if(current?.uploadState==='verified')return assertReceipt(current);}
 const draftId=await opt.draftId?.(file);const grant=opt.grant||await api('reserve',{...c,sha256:hash,...(uuid(draftId)?{draftId}:{})});
 if(grant?.uploadState==='verified')return assertReceipt(grant);
 need(same(grant,c)&&grant.bucket===BUCKET&&grant.object==='intake-v1/'+c.sessionId+'/original'&&typeof grant.token==='string'&&grant.token.length>20&&grant.token.length<4096&&typeof grant.mime==='string'&&/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(grant.mime),'INVALID_SCOPED_GRANT');
 const headers={'Tus-Resumable':'1.0.0','x-signature':grant.token};
 const request=(url,init)=>timedFetch(fetcher,url,{...init,credentials:'omit',redirect:'error',cache:'no-store',signal,headers:{...headers,...init.headers}},45000);
 let url=mem.get(key),offset=0;
 const head=async()=>{const r=await request(url,{method:'HEAD'});need(r.ok,'TUS_HEAD_UNCONFIRMED');const n=r.headers.get('Upload-Offset');need(n!==null&&/^\d+$/.test(n)&&Number(n)<=c.size,'INVALID_TUS_OFFSET');return Number(n)};
 if(url){url=loc(url);offset=await head()}else{
 const meta={bucketName:grant.bucket,objectName:grant.object,contentType:grant.mime,cacheControl:'0'};
 // Send the first immutable chunk in the creation request. The verified storage
 // endpoint supports TUS creation-with-upload, including signed uploads.
 const first=Math.min(CHUNK,c.size);
 const r=await request(ENDPOINT,{method:'POST',headers:{'Upload-Length':String(c.size),'Upload-Metadata':Object.entries(meta).map(([k,v])=>k+' '+b64(v)).join(','),'Content-Type':'application/offset+octet-stream'},body:file.slice(0,first)});
 need(r.status===201&&r.headers.get('Location'),'TUS_CREATE_FAILED');url=loc(r.headers.get('Location'));mem.set(key,url);
 // Never guess that the first chunk arrived. An omitted header requires HEAD;
 // an explicit zero means the server created an empty resource. Other offsets
 // must be recovered by the existing resume path, not a second create.
 const ack=r.headers.get('Upload-Offset');
 if(ack===null)offset=await head();else{need(/^\d+$/.test(ack),'INVALID_TUS_ACK');offset=Number(ack)}
 need(offset===first||offset===0,'INVALID_TUS_CREATE_ACK');
 if(offset>0)opt.progress?.(offset,c.size);
 }
 let failures=0;
 while(offset<c.size){const start=offset,end=Math.min(start+CHUNK,c.size);
 try{const r=await request(url,{method:'PATCH',headers:{'Content-Type':'application/offset+octet-stream','Upload-Offset':String(start)},body:file.slice(start,end)});need(r.status===204,'TUS_PATCH_UNCONFIRMED');const n=r.headers.get('Upload-Offset');need(n!==null&&/^\d+$/.test(n)&&Number(n)===end,'INVALID_TUS_ACK');offset=end;failures=0}
 catch(e){if(signal?.aborted)throw e;try{offset=await head()}catch(headErr){const state=await api('status',{...c,sha256:hash});if(state?.uploadState==='verified')return assertReceipt(state);throw headErr}need(offset>=start&&offset<=end,'TUS_OFFSET_CONFLICT');if(offset===start){if(++failures>=3)throw Error('TUS_RETRY_LIMIT');await new Promise(r=>setTimeout(r,750*failures))}else failures=0}
 opt.progress?.(offset,c.size)}
 if(opt.deferCommit)return {pendingVerification:true,sessionId:c.sessionId};
 return assertReceipt(await api('commit',{...c,sha256:hash}));
}
// Hash the immutable File object once, with a single bounded lane across warmup and upload.
const fileHashes=new WeakMap();let hashQueue=Promise.resolve();
function hashFile(file){
 const cached=fileHashes.get(file);if(cached)return cached;
 const task=hashQueue.then(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join(''));
 fileHashes.set(file,task);hashQueue=task.catch(()=>undefined);
 task.catch(()=>{if(fileHashes.get(file)===task)fileHashes.delete(file)});
 return task;
}
function warmHashes(files){
 if(!Array.isArray(files)||files.length<1||files.length>13||!files.every(f=>f&&typeof f.arrayBuffer==='function'&&Number.isSafeInteger(f.size)&&f.size>0&&f.size<=MAX)||files.reduce((n,f)=>n+f.size,0)>300*1024*1024)return;
 // No upload, authorization, or UI blocking: warmup failure is retried by normal upload.
 for(const file of files)void hashFile(file).catch(()=>undefined);
}
async function uploadBatch(entries,orderNo,epoch,api,opt={}){
 need(Array.isArray(entries)&&entries.length>=2&&entries.length<=13&&uuid(epoch)&&/^MR20[0-9]{8}$/.test(orderNo),'BATCH_CONTEXT_INVALID');
 const ids=entries.map(x=>x.sessionId);need(new Set(ids).size===ids.length&&ids.every(uuid)&&entries.every(x=>x.file?.size>0&&x.file.size<=MAX),'BATCH_FILE_INVALID');
 const items=[]; // Hash sequentially: avoid holding multiple full-size videos in memory.
 const hashes=await Promise.all(entries.map(e=>hashFile(e.file)));const drafts=await Promise.all(entries.map(e=>opt.draftId?.(e.file)));for(let i=0;i<entries.length;i++){const e=entries[i],draftId=drafts[i];items.push({sessionId:e.sessionId,size:e.file.size,sha256:hashes[i],...(uuid(draftId)?{draftId}:{})});}
 const envelope=items=>({orderNo,epoch,items});
 function matches(r,x){return same(r,{...x,orderNo,epoch})&&r.sha256===x.sha256}
 function receipt(r,x){need(matches(r,x)&&r.ok===true&&r.uploadState==='verified'&&/^[a-f0-9]{32}$/.test(r.md5||''),'BATCH_RECEIPT_UNVERIFIED');opt.resume?.delete(x.sessionId+':'+epoch);return r}
 function results(r,wanted){need(r?.ok===true&&Array.isArray(r.items)&&r.items.length===wanted.length&&r.items.every((v,i)=>v?.sessionId===wanted[i].sessionId),'BATCH_RESPONSE_MISMATCH');return r.items}
 const grants=results(await api('reserveBatchV2',envelope(items)),items),out=new Array(entries.length),pending=[];
 let cursor=0;const order=entries.map((_,i)=>i).sort((a,b)=>items[b].size-items[a].size||a-b);
 async function lane(){while(cursor<order.length){const i=order[cursor++],e=entries[i],x=items[i],g=grants[i];try{
   if(g.ok!==true){const err=Error(g.error||'BATCH_RESERVE_UNCONFIRMED');err.code=g.error;throw err}
   need(matches(g,x),'BATCH_GRANT_IDENTITY');
   if(g.uploadState==='verified'){out[i]={ok:true,result:receipt(g,x)};continue}
   const r=await upload(e.file,{sessionId:x.sessionId,orderNo,epoch},api,{...opt,hash:x.sha256,grant:g,deferCommit:true,progress:(n,t)=>opt.progress?.(i,n,t)});
   if(r.pendingVerification===true)pending.push(i);else out[i]={ok:true,result:receipt(r,x)};
 }catch(error){out[i]={ok:false,error}}}}
 await Promise.all(Array.from({length:Math.min(3,entries.length)},lane));
 pending.sort((a,b)=>a-b);
 if(pending.length){
  const selected=pending.map(i=>items[i]);
  try{const verified=results(await api('commitBatchV2',envelope(selected)),selected);
   pending.forEach((i,k)=>{try{out[i]={ok:true,result:receipt(verified[k],items[i])}}catch(error){out[i]={ok:false,error}}});
  }catch(error){pending.forEach(i=>{out[i]={ok:false,error}})}
 }
 return out;
}
root.repairFastIntakeV1=Object.freeze({upload,uploadBatch,uploadDraft,warmHashes,hashFile,timedFetch,version:'v56-resumable-video-draft'});
})(globalThis);