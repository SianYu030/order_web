// V13 conservative media eligibility, shared by browser and edge. No network or writes.
// Metadata eligibility is NOT proof of successful decoder playback.
(function(root){
"use strict";
const LIMITS=Object.freeze({video:25*1048576,image:1048576,preview:1048576,longEdge:1920,maxTracks:4,maxBoxes:4096});
function guard(fn){try{return {ok:true,...fn()}}catch(e){return {ok:false,reason:e instanceof Error?e.message:"INVALID_MEDIA"}}}
function need(c,s){if(!c)throw Error(s)}
function ascii(b,p,n){need(p>=0&&p+n<=b.length,"TRUNCATED");return String.fromCharCode(...b.subarray(p,p+n))}
function mp4(bytes){
 return guard(()=>{
  need(bytes instanceof Uint8Array&&bytes.length>=32&&bytes.length<=LIMITS.video,"VIDEO_SIZE");
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let boxCount=0;
  const u32=p=>{need(p+4<=bytes.length,"TRUNCATED");return d.getUint32(p)};
  const u16=p=>{need(p+2<=bytes.length,"TRUNCATED");return d.getUint16(p)};
  function boxes(start,end){let out=[];for(let p=start;p<end;){need(++boxCount<=LIMITS.maxBoxes&&p+8<=end,"BOX_LIMIT_OR_TRUNCATED");let n=u32(p),head=8;const type=ascii(bytes,p+4,4);if(n===1){need(p+16<=end&&u32(p+8)===0,"BOX_SIZE");n=u32(p+12);head=16}if(n===0)n=end-p;need(n>=head&&p+n<=end,"BOX_SIZE");out.push({type,start:p,p:p+head,end:p+n});p+=n}return out}
  function one(a,t){const found=a.filter(x=>x.type===t);need(found.length===1,"BOX_"+t);return found[0]}
  const top=boxes(0,bytes.length),ftyp=one(top,"ftyp"),moov=one(top,"moov"),mdat=one(top,"mdat");
  need(ftyp.start===0&&ftyp.end-ftyp.p>=8&&moov.start<mdat.start&&!top.some(x=>x.type==="moof"),"NOT_FASTSTART_MP4");
  const brand=ascii(bytes,ftyp.p,4);need(["isom","iso2","mp41","mp42","avc1","M4V "].includes(brand),"MP4_BRAND");
  const mc=boxes(moov.p,moov.end);need(!mc.some(x=>x.type==="mvex"),"FRAGMENTED_MP4");
  const tracks=mc.filter(x=>x.type==="trak");need(tracks.length>0&&tracks.length<=LIMITS.maxTracks,"TRACK_COUNT");
  let video=null,audio=0;
  for(const t of tracks){
   const tc=boxes(t.p,t.end),tk=one(tc,"tkhd"),md=one(tc,"mdia"),m=boxes(md.p,md.end),handler=one(m,"hdlr");
   need(handler.p+12<=handler.end,"HANDLER");
   const kind=ascii(bytes,handler.p+8,4);
   need(kind==="vide"||kind==="soun","UNSUPPORTED_TRACK");
   const minf=one(m,"minf"),stbl=one(boxes(minf.p,minf.end),"stbl"),stsd=one(boxes(stbl.p,stbl.end),"stsd");
   need(stsd.p+8<=stsd.end&&u32(stsd.p+4)===1,"SAMPLE_DESCRIPTION");
   const entry=one(boxes(stsd.p+8,stsd.end),kind==="vide"?"avc1":"mp4a");
   if(kind==="vide"){
    need(!video&&entry.p+78<=entry.end,"VIDEO_TRACK");
    const width=u16(entry.p+24),height=u16(entry.p+26);
    need(width>0&&height>0&&Math.max(width,height)<=1920&&Math.min(width,height)<=1080,"VIDEO_DIMENSIONS");
    const avc=one(boxes(entry.p+78,entry.end),"avcC");need(avc.end-avc.p>=7&&bytes[avc.p]===1&&[66,77,100].includes(bytes[avc.p+1]),"H264_PROFILE");
    const version=bytes[tk.p],matrix=tk.p+(version===0?40:version===1?52:100000);
    need(matrix+44<=tk.end,"TRACK_MATRIX");
    const expected=[65536,0,0,0,65536,0,0,0,1073741824];need(expected.every((v,i)=>d.getInt32(matrix+i*4)===v),"ROTATED_OR_TRANSFORMED_VIDEO");
    video={width,height,codec:"avc1",profile:bytes[avc.p+1]};
   }else{audio++;need(audio===1&&entry.p+28<=entry.end,"AUDIO_TRACK");one(boxes(entry.p+28,entry.end),"esds")}
  }
  need(video,"NO_VIDEO");return {...video,audio:audio?"mp4a":null,bytes:bytes.length,fastStart:true};
 })
}
function jpeg(bytes,max=LIMITS.image){
 return guard(()=>{
  need(bytes instanceof Uint8Array&&bytes.length>=16&&bytes.length<=max&&bytes[0]===255&&bytes[1]===216&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217,"JPEG_SIZE_OR_HEADER");
  let p=2,n=0;while(p+4<=bytes.length&&n++<1024){need(bytes[p++]===255,"JPEG_MARKER");while(bytes[p]===255)p++;const m=bytes[p++];need(m!==0xda&&m!==0xd9&&p+2<=bytes.length,"JPEG_NO_FRAME");const len=(bytes[p]<<8)|bytes[p+1];need(len>=2&&p+len<=bytes.length,"JPEG_SEGMENT");if([0xc0,0xc1,0xc2].includes(m)){need(len>=8&&bytes[p+2]===8,"JPEG_PRECISION");const height=(bytes[p+3]<<8)|bytes[p+4],width=(bytes[p+5]<<8)|bytes[p+6];need(width>0&&height>0&&Math.max(width,height)<=LIMITS.longEdge,"JPEG_DIMENSIONS");return {width,height,bytes:bytes.length,mime:"image/jpeg"}}p+=len}
  throw Error("JPEG_NO_FRAME");
 })
}
function ratioMatch(a,b){return Boolean(a?.ok&&b?.ok&&Math.abs(a.width/a.height-b.width/b.height)/(a.width/a.height)<=0.025)}
const api=Object.freeze({mp4,jpeg,ratioMatch,limits:LIMITS});root.repairV13MediaGuard=api;
})(globalThis);
