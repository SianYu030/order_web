import decode,{init} from 'npm:@jsquash/jpeg@1.6.0/decode.js';
import jpeg from 'npm:jpeg-js@0.4.4';
const need=(v:unknown,c:string)=>{if(!v)throw Error(c)};
let once:Promise<void>|null=null;
function initDecoder(){
 if(once)return once;
 once=(async()=>{
  if(typeof (globalThis as any).ImageData==='undefined'){
   (globalThis as any).ImageData=class{constructor(public data:Uint8ClampedArray,public width:number,public height:number){need(data.length===width*height*4,'INVALID_IMAGE_DATA')}};
  }
  const r=await fetch('https://cdn.jsdelivr.net/npm/@jsquash/jpeg@1.6.0/codec/dec/mozjpeg_dec.wasm',{redirect:'error',signal:AbortSignal.timeout(5000)});
  need(r.ok,'JPEG_WASM_HTTP');const b=new Uint8Array(await r.arrayBuffer());
  need(b.length===166470&&btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',b))))==='p8SxIWmBfnef9K8TeYE5OukklE4WetG9lXR8kZkWLT4=','JPEG_WASM_HASH');
  await init(await WebAssembly.compile(b));
 })();
 return once;
}
function inspect(b:Uint8Array){
 need(b.length>=100&&b.length<=15*1048576&&b[0]===255&&b[1]===216,'JPEG_HEADER');
 let p=2,w=0,h=0,o=1,seen=false;
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
 while(p+4<=b.length){
  need(b[p++]===255,'JPEG_MARKER');while(b[p]===255)p++;
  const m=b[p++];if(m===0xda||m===0xd9)break;
  need(p+2<=b.length,'JPEG_HEADER');const n=d.getUint16(p);need(n>=2&&p+n<=b.length,'JPEG_HEADER');
  if([0xc0,0xc1,0xc2].includes(m)){need(n>=8&&!w&&b[p+2]===8,'JPEG_SOF');h=d.getUint16(p+3);w=d.getUint16(p+5);}
  if(m===225&&n>=16&&String.fromCharCode(...b.slice(p+2,p+8))==='Exif\0\0'){
   const a=p+8,end=p+n,le=d.getUint16(a)===0x4949;need(le||d.getUint16(a)===0x4d4d,'EXIF_ENDIAN');need(d.getUint16(a+2,le)===42,'EXIF_MAGIC');
   const f=a+d.getUint32(a+4,le);need(f>=a+8&&f+2<=end,'EXIF_IFD');const k=d.getUint16(f,le);need(k<=256&&f+2+12*k<=end,'EXIF_IFD');
   for(let i=0;i<k;i++){const q=f+2+12*i;if(d.getUint16(q,le)!==274)continue;need(d.getUint16(q+2,le)===3&&d.getUint32(q+4,le)===1,'EXIF_ORIENTATION');const x=d.getUint16(q+8,le);need(x>=1&&x<=8&&(!seen||x===o),'EXIF_ORIENTATION');o=x;seen=true}
  }
  p+=n;
 }
 need(w>0&&h>0&&w*h<=16e6,'JPEG_DIMENSIONS');return {w,h,o};
}
export function sourcePixel(x:number,y:number,w:number,h:number,o:number){
 switch(o){case 1:return[x,y];case 2:return[w-1-x,y];case 3:return[w-1-x,h-1-y];case 4:return[x,h-1-y];case 5:return[y,x];case 6:return[y,h-1-x];case 7:return[w-1-y,h-1-x];case 8:return[w-1-y,x];default:throw Error('EXIF_ORIENTATION')}
}
export async function prepareCloudPhotoV27(bytes:Uint8Array){
 const t=performance.now(),{w,h,o}=inspect(bytes);await initDecoder();const initAt=performance.now();
 const a=await decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{preserveOrientation:false});
 need(a.width===w&&a.height===h&&a.data.length===w*h*4,'JPEG_DECODED_SIZE');
 const decoded=performance.now(),sw=o>=5?h:w,sh=o>=5?w:h,ratio=Math.min(1,1600/Math.max(sw,sh)),dw=Math.round(sw*ratio),dh=Math.round(sh*ratio),rgba=new Uint8Array(dw*dh*4);
 for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){
  const fx=Math.max(0,Math.min(sw-1,(x+.5)*sw/dw-.5)),fy=Math.max(0,Math.min(sh-1,(y+.5)*sh/dh-.5)),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(x0+1,sw-1),y1=Math.min(y0+1,sh-1),tx=fx-x0,ty=fy-y0;
  const [ax,ay]=sourcePixel(x0,y0,w,h,o),[bx,by]=sourcePixel(x1,y0,w,h,o),[cx,cy]=sourcePixel(x0,y1,w,h,o),[dx,dy]=sourcePixel(x1,y1,w,h,o),i=(y*dw+x)*4,aa=(ay*w+ax)*4,bb=(by*w+bx)*4,cc=(cy*w+cx)*4,dd=(dy*w+dx)*4;
  for(let c=0;c<3;c++)rgba[i+c]=Math.round((a.data[aa+c]*(1-tx)+a.data[bb+c]*tx)*(1-ty)+(a.data[cc+c]*(1-tx)+a.data[dd+c]*tx)*ty);rgba[i+3]=255;
 }
 const resized=performance.now();let out:Uint8Array|null=null,quality=88;
 for(const q of [88,84,80]){const j=new Uint8Array(jpeg.encode({data:rgba,width:dw,height:dh},q).data);if(j.length>=100&&j.length<=1048576){out=j;quality=q;break}}
 need(out,'PHOTO_LIMIT');const back=inspect(out!);need(back.w===dw&&back.h===dh&&back.o===1,'PHOTO_OUTPUT_HEADER');
 const verify=await decode(out!.buffer,{preserveOrientation:false});need(verify.width===dw&&verify.height===dh,'PHOTO_OUTPUT_VERIFY');
 return {media:out!,meta:{width:dw,height:dh,sourceWidth:w,sourceHeight:h,orientation:o,quality,sourceBytes:bytes.length,outputBytes:out!.length,initMs:Math.round(initAt-t),decodeMs:Math.round(decoded-initAt),resizeMs:Math.round(resized-decoded),encodeVerifyMs:Math.round(performance.now()-resized),totalMs:Math.round(performance.now()-t)}};
}
