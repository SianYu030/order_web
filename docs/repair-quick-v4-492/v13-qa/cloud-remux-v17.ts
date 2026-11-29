import {Input,MP4,BufferSource,Output,Mp4OutputFormat,BufferTarget,EncodedPacketSink,EncodedVideoPacketSource,EncodedAudioPacketSource} from 'npm:mediabunny@1.66.0';
// V17 cloud remux candidate: copied compressed packets only; no encoders,
 // no user data, storage, device authorization, or LINE calls in this module.
 // Integration remains disabled until scoped cloud authority and real phone
 // video playback/metadata/safety acceptance are independently verified.
function need(v:unknown,c:string){if(!v)throw Error(c)}
const same=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function input(bytes:Uint8Array){return new Input({formats:[MP4],source:new BufferSource(bytes)})}
async function config(t:any){const c=await t.getDecoderConfig();need(c&&c.description,'CODEC_CONFIG_MISSING');return c}
function desc(c:any){return c.description instanceof ArrayBuffer?new Uint8Array(c.description):new Uint8Array(c.description.buffer,c.description.byteOffset,c.description.byteLength)}
async function compare(a:any,b:any){const ia=new EncodedPacketSink(a).packets(),ib=new EncodedPacketSink(b).packets();let count=0,maxDelta=0;
 try{for(;;){const [x,y]=await Promise.all([ia.next(),ib.next()]);need(x.done===y.done,'PACKET_COUNT_CHANGED');if(x.done)break;const p=x.value,q=y.value;need(p.type===q.type&&same(p.data,q.data),'PACKET_BYTES_CHANGED');const d=Math.max(Math.abs(p.timestamp-q.timestamp),Math.abs(p.duration-q.duration));need(d<=0.001,'PACKET_TIMELINE_CHANGED');maxDelta=Math.max(d,maxDelta);need(++count<=15000,'PACKET_LIMIT')}}finally{await ia.return();await ib.return()}
 need(count>0,'EMPTY_TRACK');return {count,maxDeltaMs:Math.round(maxDelta*1000000)/1000}
}

export async function prepareLosslessCloudVideo(bytes:Uint8Array){
 need(bytes instanceof Uint8Array&&bytes.length>0&&bytes.length<=23*1048576,'SOURCE_SIZE');
 const ms:Record<string,number>={};
 async function timed<T>(n:string,f:()=>Promise<T>){const t=performance.now();try{return await f()}finally{ms[n]=Math.round(performance.now()-t)}}
 const a=input(bytes),vt=await a.getVideoTracks(),at=await a.getAudioTracks(),all=await a.getTracks();
 need(vt.length===1&&at.length<=1&&all.length===vt.length+at.length,'TRACK_LAYOUT');
 const v=vt[0],u=at[0];need(await v.getCodec()==='avc'&&(!u||await u.getCodec()==='aac'),'UNSUPPORTED_CODEC');
 const vc=await config(v),ac=u?await config(u):null,rotation=await v.getRotation(),width=await v.getDisplayWidth(),height=await v.getDisplayHeight();
 need(Math.max(width,height)===1920&&Math.min(width,height)===1080&&[0,90,180,270].includes(rotation),'UNSUPPORTED_DIMENSIONS');
 const target=new BufferTarget(),out=new Output({format:new Mp4OutputFormat({fastStart:'in-memory'}),target});
 const vs=new EncodedVideoPacketSource('avc'),as=u?new EncodedAudioPacketSource('aac'):null;out.addVideoTrack(vs,{rotation});if(as)out.addAudioTrack(as);out.setMetadataTags({});
 const media=await timed('remux',async()=>{await out.start();const tracks:any[]=[[v,vs,vc]];if(u&&as)tracks.push([u,as,ac]);await Promise.all(tracks.map(async ([track,writer,decoderConfig])=>{let count=0;for await(const packet of new EncodedPacketSink(track).packets()){need(++count<=15000,'PACKET_LIMIT');await writer.add(packet,count===1?{decoderConfig}:undefined)}writer.close()}));await out.finalize();const b=target.buffer;need(b&&b.byteLength>0&&b.byteLength<=25*1048576,'OUTPUT_LIMIT');return new Uint8Array(b)});
 const verified=await timed('verify',async()=>{const b=input(media),bv=(await b.getVideoTracks())[0],ba=(await b.getAudioTracks())[0];need((await b.getTracks()).length===all.length&&bv&&Boolean(u)===Boolean(ba),'OUTPUT_TRACKS');need(await bv.getDisplayWidth()===width&&await bv.getDisplayHeight()===height&&await bv.getRotation()===rotation,'ORIENTATION_CHANGED');need(same(desc(vc),desc(await config(bv)))&&(!u||same(desc(ac),desc(await config(ba)))),'CODEC_CONFIG_CHANGED');const color=await v.getColorSpace(),other=await bv.getColorSpace();need(['primaries','transfer','matrix','fullRange'].every(k=>(color as any)[k]===(other as any)[k]),'COLOR_CHANGED');const [video,audio]=await Promise.all([compare(v,bv),u?compare(u,ba):Promise.resolve(null)]);return {video,audio}});
 return {media,meta:{width,height,rotation,sourceBytes:bytes.length,outputBytes:media.length,packetVerification:verified,ms}};
}
