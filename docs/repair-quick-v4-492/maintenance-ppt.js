/* V44: offline client-side 16:9 PNG and image-based PowerPoint export. */
(function(){
"use strict";
const W=1920,H=1080,S=2, M=36, INK="#173b5a", BLUE="#145ca7", MUTED="#526c82", LINE="#d6e3ef";
const palette=["#146bd2","#20a5df","#39a574","#f5a623","#9e72dd","#8d9aa9"];
const tones=[["#e5f1fd","#145da8"],["#e2f5e8","#1b714c"],["#fff3df","#a3590d"],["#ffeded","#bc3f3f"],["#f1ecfa","#6844a0"],["#e2f7f2","#13776e"],["#fff8e8","#986014"]];
const string=v=>v==null||v===""?"未登錄":String(v);
function makeCanvas(){
 const canvas=document.createElement("canvas");canvas.width=W*S;canvas.height=H*S;
 const c=canvas.getContext("2d");if(!c)throw Error("此瀏覽器無法產生簡報圖片");
 c.scale(S,S);c.textBaseline="top";c.fillStyle="#f4f7fa";c.fillRect(0,0,W,H);
 return {canvas,c};
}
function font(c,size,bold=false){c.font=(bold?"700 ":"400 ")+size+'px "Microsoft JhengHei","Noto Sans TC","PingFang TC",sans-serif';}
function rect(c,x,y,w,h,fill,stroke=null,r=0){
 c.beginPath();if(r&&c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);
 c.fillStyle=fill;c.fill();if(stroke){c.lineWidth=1.5;c.strokeStyle=stroke;c.stroke();}
}
function line(c,x,y,x2,y2,color=LINE,width=1){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function txt(c,v,x,y,size=22,color=INK,bold=false,align="left"){
 font(c,size,bold);c.fillStyle=color;c.textAlign=align;c.fillText(String(v??""),x,y);c.textAlign="left";
}
function fit(c,v,max,size=22,bold=false){font(c,size,bold);let s=String(v??"");if(c.measureText(s).width<=max)return s;const a=Array.from(s);while(a.length&&c.measureText(a.join("")+"…").width>max)a.pop();return a.join("")+"…"}
function wrap(c,v,max,size=22,bold=false){
 font(c,size,bold);const lines=[];
 for(const p of String(v??"").replace(/\r/g,"").split("\n")){
  let s="";for(const ch of Array.from(p)){if(s&&c.measureText(s+ch).width>max){lines.push(s);s=ch}else s+=ch}lines.push(s);
 }return lines.length?lines:[""];
}
function clippedText(c,v,x,y,w,size=20,color=INK,bold=false,maxLines=1,lh=size+4){
 const lines=wrap(c,v,w,size,bold);for(let i=0;i<Math.min(lines.length,maxLines);i++){let s=lines[i];if(i===maxLines-1&&lines.length>maxLines)s=fit(c,s+"…",w,size,bold);txt(c,s,x,y+i*lh,size,color,bold)}
}
function header(c,m,title,sub){
 txt(c,"大成鋼 ｜ 正道系統櫥櫃部 ｜ 機修課",M,22,18,MUTED,true);
 txt(c,fit(c,title,1250,42,true),M,46,42,BLUE,true);
 txt(c,fit(c,sub,580,22,true),W-M,48,22,MUTED,true,"right");
 line(c,M,95,W-M,95,BLUE,2);
}
function footer(c,m,extra=""){
 line(c,M,1035,W-M,1035,LINE,1);
 txt(c,fit(c,"資料來源：正式機修維修單及歷史維修資料 ｜ 同步："+m.stamp,1330,17),M,1046,17,MUTED);
 txt(c,fit(c,extra,510,17),W-M,1046,17,MUTED,false,"right");
}
function panel(c,x,y,w,h,title,color=BLUE){
 rect(c,x,y,w,h,"#ffffff",LINE,10);txt(c,fit(c,title,w-26,23,true),x+14,y+13,23,color,true);
}
function tablePreview(c,section,x,y,w,h,limit,ratios,showCount=true){
 const color=section.color;panel(c,x,y,w,h,fit(c,section.shortTitle+"（"+section.rows.length+" 件）",w-(section.rows.length>limit?155:26),23,true),color);
 if(showCount&&section.rows.length>limit)txt(c,"摘要前 "+limit+" 件",x+w-15,y+15,17,MUTED,false,"right");
 if(!section.rows.length){txt(c,"目前沒有符合條件的紀錄。",x+15,y+60,22,MUTED);return}
 const headY=y+45, inner=w-24, rowH=Math.floor((h-53-31)/limit), sizes=ratios.map(r=>r*inner);
 let cx=x+12;rect(c,cx,headY,inner,30,"#e7f0f8");
 section.headers.forEach((v,i)=>{txt(c,fit(c,v,sizes[i]-10,16,true),cx+5,headY+6,16,INK,true);cx+=sizes[i]});
 section.rows.slice(0,limit).forEach((row,r)=>{
  const yy=headY+30+r*rowH;rect(c,x+12,yy,inner,rowH,r%2?"#ffffff":"#f6f9fc");
  cx=x+12;row.forEach((v,i)=>{const n=Math.max(1,Math.min(2,Math.floor((rowH-5)/21)));clippedText(c,string(v),cx+5,yy+4,sizes[i]-10,17,i===0?BLUE:INK,i===0,n,21);cx+=sizes[i]});line(c,x+12,yy+rowH,x+w-12,yy+rowH);
 });
}
function summary(m){
 const {canvas,c}=makeCanvas();header(c,m,m.title,m.scope+" ｜ 維修總覽");
 const width=(W-2*M-12*6)/7;
 m.kpis.forEach((k,i)=>{const x=M+i*(width+12),[bg,fg]=tones[i];rect(c,x,110,width,116,bg,LINE,10);
 txt(c,fit(c,k[0],width-16,23,true),x+width/2,121,23,fg,true,"center");
 txt(c,fit(c,k[1],width-16,41,true),x+width/2,151,41,fg,true,"center");
 txt(c,fit(c,k[2],width-16,17),x+width/2,201,17,fg,false,"center");
 });
 const y=241,h=282,gap=12,cw=(W-2*M-gap*3)/4;
 let x=M;panel(c,x,y,cw,h,"各廠區報修件數");
 const all=m.depts, bars=all.length>7?[...all.slice(0,6),["其他廠區合計",all.slice(6).reduce((n,a)=>n+a[1],0)]]:all;
 const max=Math.max(1,...bars.map(a=>a[1])), dy=Math.min(47,Math.floor(225/Math.max(1,bars.length)));
 if(!bars.length)txt(c,"本月無設備報修",x+14,y+65,22,MUTED);
 bars.forEach(([d,n],i)=>{const yy=y+45+i*dy;txt(c,fit(c,d,cw-90,18,true),x+14,yy,18,INK,true);txt(c,n+" 件",x+cw-14,yy,18,INK,true,"right");rect(c,x+14,yy+22,cw-28,6,"#e3edf7",null,3);if(n)rect(c,x+14,yy+22,(cw-28)*n/max,6,"#197ad2",null,3)});
 x+=cw+gap;panel(c,x,y,cw,h,"維修類型占比");
 const total=m.types.reduce((n,a)=>n+a[1],0), cx=x+105,cy=y+146;
 if(!total)txt(c,"本月無維修類型資料",x+14,y+65,22,MUTED);
 else{let angle=-Math.PI/2;m.types.forEach(([label,n],i)=>{const end=angle+n/total*Math.PI*2;c.beginPath();c.arc(cx,cy,72,angle,end);c.arc(cx,cy,47,end,angle,true);c.closePath();c.fillStyle=palette[i%palette.length];c.fill();angle=end});
 txt(c,total+" 件",cx,cy-13,23,BLUE,true,"center");
 m.types.forEach(([label,n],i)=>{let yy=y+58+i*30;rect(c,x+197,yy+4,12,12,palette[i%palette.length]);txt(c,fit(c,label,cw-284,18),x+216,yy,18,INK);txt(c,(n/total*100).toFixed(1)+"%",x+cw-14,yy,18,INK,false,"right")});}
 x+=cw+gap;panel(c,x,y,cw,h,"廠別／設備維修排行 Top 5");
 if(!m.top.length)txt(c,"本月無機台排名資料",x+14,y+65,22,MUTED);
 m.top.forEach((a,i)=>{const yy=y+50+i*43;txt(c,fit(c,(i+1)+". "+a.dept+" ｜ "+a.machine,cw-82,19,true),x+14,yy,19,INK,true);txt(c,a.count+" 件",x+cw-14,yy,19,BLUE,true,"right");line(c,x+14,yy+30,x+cw-14,yy+30)});
 x+=cw+gap;panel(c,x,y,cw,h,"近六個月報修趨勢");
 const left=x+29,right=x+cw-25,top=y+73,bottom=y+h-48,highest=Math.max(1,...m.trend.map(a=>a[1]));
 [0,.5,1].forEach(f=>line(c,left,bottom-f*(bottom-top),right,bottom-f*(bottom-top),LINE,1));
 const points=m.trend.map((a,i)=>[left+(right-left)*i/Math.max(1,m.trend.length-1),bottom-a[1]/highest*(bottom-top)]);
 points.forEach((p,i)=>{if(i)line(c,...points[i-1],...p,"#197ad2",3);c.beginPath();c.arc(p[0],p[1],5,0,Math.PI*2);c.fillStyle="#197ad2";c.fill();txt(c,m.trend[i][1],p[0],p[1]-23,18,BLUE,true,"center");txt(c,m.trend[i][0],p[0],bottom+13,17,MUTED,false,"center")});
 const half=(W-2*M-gap)/2;
 tablePreview(c,m.sections[0],M,539,half,288,4,[.19,.11,.075,.16,.29,.095,.08]);
 tablePreview(c,m.sections[1],M+half+gap,539,half,288,4,[.19,.12,.09,.18,.25,.10,.07]);
 const special=m.sections[2], specialTitle=special.shortTitle+(m.specialSummary?" ｜ "+m.specialSummary:"");
 tablePreview(c,{...special,shortTitle:specialTitle},M,840,W-2*M,183,2,[.14,.09,.08,.43,.12,.14]);
 footer(c,m,"16:9 簡報總覽 ｜ 完整明細另頁");return canvas;
}
function detailPages(m){
 const {canvas,c}=makeCanvas();const pages=[];const inner=W-2*M-24, size=23, lh=30, top=157, bottom=1020, maxLines=Math.floor((bottom-top-16)/lh);
 for(const section of m.sections){
  if(!section.rows.length)continue;
  const ratios=section.ratios, widths=ratios.map(r=>r*inner);
  let page={section,rows:[],height:0};const newPage=()=>{if(page.rows.length)pages.push(page);page={section,rows:[],height:0}};
  section.rows.forEach(row=>{
   const lines=row.map((v,i)=>wrap(c,string(v),widths[i]-18,size,i===0));
   const n=Math.max(...lines.map(a=>a.length));let offset=0;
   while(offset<n){
    let room=Math.floor((bottom-top-page.height-14)/lh);if(room<1){newPage();room=maxLines}
    const count=Math.min(n-offset,room), height=count*lh+14;
    page.rows.push({lines:lines.map(a=>a.slice(offset,offset+count)),height});page.height+=height;offset+=count;
    if(offset<n)newPage();
   }
  });newPage();
 }
 canvas.width=1;canvas.height=1;
 return pages;
}
function detailCanvas(m,page,index,total){
 const {canvas,c}=makeCanvas(),s=page.section;header(c,m,m.title+" ｜ "+s.shortTitle,m.scope);
 txt(c,fit(c,s.note||"",W-2*M,18),M,103,18,MUTED);
 const inner=W-2*M-24, widths=s.ratios.map(r=>r*inner);let x=M+12,y=157;
 rect(c,M+12,119+8,inner,30,"#e5eff8");
 s.headers.forEach((v,i)=>{txt(c,fit(c,v,widths[i]-18,20,true),x+9,132,20,INK,true);x+=widths[i]});
 page.rows.forEach((r,i)=>{rect(c,M+12,y,inner,r.height,i%2?"#ffffff":"#f7fafd");x=M+12;
 r.lines.forEach((lines,j)=>{lines.forEach((l,k)=>txt(c,l,x+9,y+7+k*30,23,j===0?BLUE:INK,j===0));x+=widths[j]});line(c,M+12,y+r.height,W-M-12,y+r.height);y+=r.height});
 footer(c,m,"完整明細 ｜ 第 "+index+" / "+total+" 頁");return canvas;
}
const xml=s=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s;
const P="http://schemas.openxmlformats.org/presentationml/2006/main", A="http://schemas.openxmlformats.org/drawingml/2006/main", R="http://schemas.openxmlformats.org/officeDocument/2006/relationships", PK="http://schemas.openxmlformats.org/package/2006/relationships", CT="http://schemas.openxmlformats.org/package/2006/content-types";
const ns=' xmlns:a="'+A+'" xmlns:r="'+R+'" xmlns:p="'+P+'"';
const cx=12192000,cy=6858000;
const rels=arr=>xml('<Relationships xmlns="'+PK+'">'+arr.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+R+'/'+type+'" Target="'+target+'"/>').join("")+'</Relationships>');
const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const clrMap='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
const override='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
function deckEntries(images){
 const entries=[],put=(name,data)=>entries.push({name,data});
 const overrides=[["/ppt/presentation.xml","presentation.main"],["/ppt/slideMasters/slideMaster1.xml","slideMaster"],["/ppt/slideLayouts/slideLayout1.xml","slideLayout"]].concat(images.map((_,i)=>["/ppt/slides/slide"+(i+1)+".xml","slide"]));
 put("[Content_Types].xml",xml('<Types xmlns="'+CT+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+overrides.map(([p,t])=>'<Override PartName="'+p+'" ContentType="application/vnd.openxmlformats-officedocument.presentationml.'+t+'+xml"/>').join("")+'</Types>'));
 put("_rels/.rels",rels([["rId1","officeDocument","ppt/presentation.xml"]]));
 put("ppt/presentation.xml",xml('<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+images.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join("")+'</p:sldIdLst><p:sldSz cx="'+cx+'" cy="'+cy+'" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>'));
 put("ppt/_rels/presentation.xml.rels",rels([["rId1","slideMaster","slideMasters/slideMaster1.xml"],...images.map((_,i)=>["rId"+(i+2),"slide","slides/slide"+(i+1)+".xml"])]));
 put("ppt/slideMasters/slideMaster1.xml",xml('<p:sldMaster'+ns+'><p:cSld><p:spTree>'+group+'</p:spTree></p:cSld>'+clrMap+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>'));
 put("ppt/slideMasters/_rels/slideMaster1.xml.rels",rels([["rId1","slideLayout","../slideLayouts/slideLayout1.xml"],["rId2","theme","../theme/theme1.xml"]]));
 put("ppt/slideLayouts/slideLayout1.xml",xml('<p:sldLayout'+ns+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+group+'</p:spTree></p:cSld>'+override+'</p:sldLayout>'));
 put("ppt/slideLayouts/_rels/slideLayout1.xml.rels",rels([["rId1","slideMaster","../slideMasters/slideMaster1.xml"]]));
 const themeColors=[["dk1","173B5A"],["lt1","FFFFFF"],["dk2","526C82"],["lt2","F4F7FA"],["accent1","146BD2"],["accent2","39A574"],["accent3","F5A623"],["accent4","BC3F3F"],["accent5","9E72DD"],["accent6","20A5DF"],["hlink","145CA7"],["folHlink","6844A0"]];
 const solid='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', fontSet='<a:latin typeface="Arial"/><a:ea typeface="Microsoft JhengHei"/><a:cs typeface="Arial"/>';
 put("ppt/theme/theme1.xml",xml('<a:theme xmlns:a="'+A+'" name="Maintenance"><a:themeElements><a:clrScheme name="Maintenance">'+themeColors.map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join("")+'</a:clrScheme><a:fontScheme name="Maintenance"><a:majorFont>'+fontSet+'</a:majorFont><a:minorFont>'+fontSet+'</a:minorFont></a:fontScheme><a:fmtScheme name="Maintenance"><a:fillStyleLst>'+solid.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+[9525,25400,38100].map(w=>'<a:ln w="'+w+'">'+solid+'<a:prstDash val="solid"/></a:ln>').join("")+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+solid.repeat(3)+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>'));
 images.forEach((bytes,i)=>{const n=i+1;
  put("ppt/media/image"+n+".png",bytes);
  const pic='<p:pic><p:nvPicPr><p:cNvPr id="2" name="Report '+n+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  put("ppt/slides/slide"+n+".xml",xml('<p:sld'+ns+'><p:cSld><p:spTree>'+group+pic+'</p:spTree></p:cSld>'+override+'</p:sld>'));
  put("ppt/slides/_rels/slide"+n+".xml.rels",rels([["rId1","slideLayout","../slideLayouts/slideLayout1.xml"],["rId2","image","../media/image"+n+".png"]]));
 });return entries;
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function zipParts(entries){
 const encoder=new TextEncoder(),parts=[],central=[];let offset=0,centralSize=0;
 if(entries.length>65535)throw Error("簡報頁數過多");
 for(const e of entries){
  const name=encoder.encode(e.name),bytes=typeof e.data==="string"?encoder.encode(e.data):e.data,n=bytes.length,crc=crc32(bytes);
  if(offset+n>0xffffffff)throw Error("簡報檔案過大");
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(10,0,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,n,true);l.setUint32(22,n,true);l.setUint16(26,name.length,true);local.set(name,30);
  const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(12,0,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,n,true);d.setUint32(24,n,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);
  parts.push(local,bytes);central.push(dir);centralSize+=dir.length;offset+=local.length+n;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return [...parts,...central,end];
}
function png(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("無法產生 PNG 圖片")),"image/png"))}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.style.display="none";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
let active=null;
function close(){if(active){active.cancelled=true;active.el.remove();active=null}}
function open(m,authorized){
 if(!authorized())throw Error("請先重新登入維修工作台");close();
 const el=document.createElement("div");el.style.cssText="position:fixed;inset:0;z-index:13000;background:#102737aa;display:flex;align-items:center;justify-content:center;padding:10px";
 const box=document.createElement("section");box.setAttribute("role","dialog");box.setAttribute("aria-label","PPT 簡報匯出");box.style.cssText="width:min(1100px,100%);max-height:95vh;overflow:auto;background:#fff;border-radius:14px;padding:16px;box-sizing:border-box";
 const head=document.createElement("div");head.style.cssText="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px";
 const title=document.createElement("strong");title.textContent="PPT 簡報匯出（16:9）";title.style.cssText="font-size:19px;color:#145ca7;margin-right:auto";
 function button(label,color){const b=document.createElement("button");b.type="button";b.textContent=label;b.style.cssText="border:0;border-radius:8px;padding:11px 15px;color:white;background:"+color+";font-weight:700;cursor:pointer";return b}
 const ppt=button("下載完整 PPTX","#185e9e"),image=button("下載總覽 PNG（4K）","#21684e"),exit=button("關閉","#657789");
 head.append(title,ppt,image,exit);box.append(head);const status=document.createElement("div");status.setAttribute("role","status");status.style.cssText="font-size:13px;color:#526c82;margin:8px 0";status.textContent="總覽圖片 3840 × 2160，直接插入 16:9 投影片。PPTX 另含完整明細，內容為圖片。";box.append(status);
 const preview=summary(m);preview.style.cssText="width:100%;height:auto;display:block;border:1px solid #d6e3ef";box.append(preview);el.append(box);document.body.append(el);
 const session={el,cancelled:false};active=session;exit.onclick=close;
 const check=()=>{if(session.cancelled||!authorized())throw Error("已取消匯出或登入失效")};
 async function run(kind){
  ppt.disabled=image.disabled=true;try{check();status.textContent="正在產生 4K 簡報…";
   if(document.fonts?.ready)await document.fonts.ready;check();
   const first=summary(m),firstBlob=await png(first);first.width=1;first.height=1;check();
   if(kind==="png"){download(firstBlob,m.fileName+"_總覽_16x9.png");status.textContent="已送出 PNG 下載。";return}
   const pages=detailPages(m),images=[new Uint8Array(await firstBlob.arrayBuffer())];let bytes=images[0].length;
   for(let i=0;i<pages.length;i++){check();status.textContent="正在產生明細 "+(i+1)+" / "+pages.length+"…";const canvas=detailCanvas(m,pages[i],i+2,pages.length+1),blob=await png(canvas);canvas.width=1;canvas.height=1;const data=new Uint8Array(await blob.arrayBuffer());bytes+=data.length;if(bytes>300*1024*1024)throw Error("簡報超過 300 MB，請縮小廠別或設備範圍後匯出");images.push(data)}
   check();const file=new Blob(zipParts(deckEntries(images)),{type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"});download(file,m.fileName+"_16x9.pptx");status.textContent="已送出 PPTX 下載，共 "+images.length+" 頁。";
  }catch(e){if(!session.cancelled)status.textContent="匯出未完成："+(e.message||e)}finally{ppt.disabled=image.disabled=false}
 }
 ppt.onclick=()=>run("pptx");image.onclick=()=>run("png");
}
window.maintenancePpt={open,close};
})();
