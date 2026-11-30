import {Input,MP4,BufferSource,EncodedPacketSink} from 'npm:mediabunny@1.66.0';
import {decodeFrame} from 'npm:ffmpeg-tiny@0.1.0';
import jpeg from 'npm:jpeg-js@0.4.4';
// Candidate only. No LINE, storage writes, or external business data.
// Fixed WASM release and SHA-256 from the versioned package asset listing.
const ASSET='https://cdn.jsdelivr.net/npm/ffmpeg-tiny@0.1.0/dist/decoder.wasm';
const ASSET_SHA256='HDGePJlUSJqBueIb1oT4GtaXqE0OB1x7Fd2035mObFE=';
const ASSET_BYTES=1529246;
function need(x:unknown,c:string){if(!x)throw Error(c)}
let decoder:Promise<WebAssembly.Module>|null=null;
function loadDecoder(){
 if(decoder)return decoder;
 const task=(async()=>{
  const r=await fetch(ASSET,{redirect:'error',signal:AbortSignal.timeout(5000)});need(r.ok,'DECODER_ASSET_UNAVAILABLE');
  const bytes=new Uint8Array(await r.arrayBuffer());need(bytes.length===ASSET_BYTES,'DECODER_ASSET_SIZE');
  const hash=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))));need(hash===ASSET_SHA256,'DECODER_ASSET_INTEGRITY');
  return await WebAssembly.compile(bytes);
 })();
 decoder=task;
 task.catch(()=>{if(decoder===task)decoder=null});
 return task;
}
function rgb(y:number,u:number,v:number,full:boolean,bt709:boolean){
 const l=full?y:(y-16)*255/219,scale=full?1:255/224,cb=(u-128)*scale,cr=(v-128)*scale;
 const c=bt709?[1.5748,.187324,.468124,1.8556]:[1.402,.344136,.714136,1.772];
 const clamp=(x:number)=>Math.max(0,Math.min(255,Math.round(x)));
 return [clamp(l+c[0]*cr),clamp(l-c[1]*cb-c[2]*cr),clamp(l+c[3]*cb)]
}
export function originalPixel(x:number,y:number,w:number,h:number,rotation:number){
 if(rotation===0)return [x,y];
 if(rotation===90)return [y,h-1-x];
 if(rotation===180)return [w-1-x,h-1-y];
 if(rotation===270)return [w-1-y,x];
 throw Error('ROTATION_UNSUPPORTED');
}
export async function prepareRealPreview(bytes:Uint8Array){
 need(bytes.length>0&&bytes.length<=23*1048576,'SOURCE_LIMIT');
 const t=performance.now(),a=new Input({formats:[MP4],source:new BufferSource(bytes)});
 const tracks=await a.getVideoTracks();need(tracks.length===1,'VIDEO_TRACK_COUNT');
 const v=tracks[0],codec=await v.getCodec(),cfg=await v.getDecoderConfig(),rotation=await v.getRotation(),dw=await v.getDisplayWidth(),dh=await v.getDisplayHeight(),colors=await v.getColorSpace();
 need(codec==='avc'&&cfg&&cfg.description&&[0,90,180,270].includes(rotation)&&Math.max(dw,dh)===1920&&Math.min(dw,dh)===1080,'PREVIEW_UNSUPPORTED_FORMAT');
 need(!colors.transfer||['bt709','smpte170m','iec61966-2-1'].includes(colors.transfer),'PREVIEW_HDR_UNSUPPORTED');
 const matrix=colors.matrix||'bt709';need(['bt709','smpte170m','bt470bg'].includes(matrix),'PREVIEW_COLOR_UNSUPPORTED');
 let packet:any=null,n=0;
 for await(const x of new EncodedPacketSink(v).packets()){need(++n<=120,'KEYFRAME_LIMIT');if(x.type==='key'){packet=x;break}}
 need(packet&&packet.data.length>0&&packet.data.length<=8*1048576,'KEYFRAME_MISSING');
 const raw=cfg!.description!,description=raw instanceof ArrayBuffer?new Uint8Array(raw):new Uint8Array(raw.buffer,raw.byteOffset,raw.byteLength);
 const wasm=await loadDecoder();const decodedAt=performance.now(),f=await decodeFrame(wasm,{codec:'h264',data:packet.data,description});
 try{
  need(Math.max(f.width,f.height)===1920&&Math.min(f.width,f.height)===1080,'PREVIEW_DECODED_DIMENSIONS');
  const rot=rotation===90||rotation===270,rw=rot?f.height:f.width,rh=rot?f.width:f.height;
  need(dw===rw&&dh===rh,'PREVIEW_ASPECT_UNSUPPORTED');
  const scale=Math.min(1,480/Math.max(rw,rh)),w=Math.max(1,Math.round(rw*scale)),h=Math.max(1,Math.round(rh*scale)),rgba=new Uint8Array(w*h*4);
  const full=f.fullRange??colors.fullRange??false,bt709=matrix==='bt709';
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const rx=Math.min(rw-1,Math.floor((x+.5)*rw/w)),ry=Math.min(rh-1,Math.floor((y+.5)*rh/h));
   const [sx,sy]=originalPixel(rx,ry,f.width,f.height,rotation),i=(y*w+x)*4;
   const c=rgb(f.y.data[sy*f.y.stride+sx],f.u.data[(sy>>1)*f.u.stride+(sx>>1)],f.v.data[(sy>>1)*f.v.stride+(sx>>1)],full,bt709);
   rgba[i]=c[0];rgba[i+1]=c[1];rgba[i+2]=c[2];rgba[i+3]=255;
  }
  const out=new Uint8Array(jpeg.encode({data:rgba,width:w,height:h},82).data);
  need(out.length>=100&&out.length<=1048576&&out[0]===255&&out[1]===216,'PREVIEW_JPEG_LIMIT');
  const back=jpeg.decode(out,{useTArray:true,maxResolutionInMP:1,maxMemoryUsageInMB:16});
  need(back.width===w&&back.height===h,'PREVIEW_JPEG_VERIFY');
  const center=(Math.floor(h/2)*w+Math.floor(w/2))*4;
  return {preview:out,meta:{width:w,height:h,rotation,sourceWidth:dw,sourceHeight:dh,codec,keyframeTimestamp:packet.timestamp,centerRGB:Array.from(back.data.slice(center,center+3)),wasmBytes:f.wasmMemoryBytes,ms:Math.round(performance.now()-t),decodeAndJpegMs:Math.round(performance.now()-decodedAt)}};
 }finally{f.close()}
}
