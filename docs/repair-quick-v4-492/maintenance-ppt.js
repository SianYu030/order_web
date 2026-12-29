/* V78: complete order details and compact shared statistics slides; PNG remains overview. */
(function(){
"use strict";
const W=1920,S=2;let H=1080;const M=36, INK="#173b5a", BLUE="#145ca7", MUTED="#526c82", LINE="#d6e3ef";
const palette=["#146bd2","#20a5df","#39a574","#f5a623","#9e72dd","#8d9aa9"];
const tones=[["#e5f1fd","#145da8"],["#e2f5e8","#1b714c"],["#fff3df","#a3590d"],["#ffeded","#bc3f3f"],["#f1ecfa","#6844a0"],["#e2f7f2","#13776e"],["#fff8e8","#986014"],["#ffeded","#bc3f3f"]];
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
 if(showCount&&section.rows.length>limit)txt(c,"另 "+(section.rows.length-limit)+" 件",x+w-15,y+15,17,MUTED,false,"right");
 if(!section.rows.length){txt(c,"目前沒有符合條件的紀錄。",x+15,y+60,22,MUTED);return}
 const headY=y+45, inner=w-24, rowH=Math.floor((h-53-31)/limit), sizes=ratios.map(r=>r*inner);
 let cx=x+12;rect(c,cx,headY,inner,30,"#e7f0f8");
 section.headers.forEach((v,i)=>{txt(c,fit(c,v,sizes[i]-10,16,true),cx+5,headY+6,16,INK,true);cx+=sizes[i]});
 section.rows.slice(0,limit).forEach((row,r)=>{
  const yy=headY+30+r*rowH;rect(c,x+12,yy,inner,rowH,r%2?"#ffffff":"#f6f9fc");
  cx=x+12;row.forEach((v,i)=>{const n=Math.max(1,Math.min(2,Math.floor((rowH-5)/21)));clippedText(c,i===1&&/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v).slice(2).replaceAll("-","/"):string(v),cx+5,yy+4,sizes[i]-10,17,i===0?BLUE:INK,i===0,n,21);cx+=sizes[i]});line(c,x+12,yy+rowH,x+w-12,yy+rowH);
 });
}
function summary(m,compactPpt=false){
 const {canvas,c}=makeCanvas();header(c,m,m.title,m.scope+" ｜ 維修總覽");
 const width=(W-2*M-12*(m.kpis.length-1))/m.kpis.length;
 m.kpis.forEach((k,i)=>{const x=M+i*(width+12),[bg,fg]=tones[i];rect(c,x,110,width,compactPpt?132:116,bg,LINE,10);
 txt(c,fit(c,k[0],width-16,23,true),x+width/2,121,23,fg,true,"center");
 let size=41;while(size>24&&fit(c,k[1],width-16,size,true)!==String(k[1]))size--;txt(c,fit(c,k[1],width-16,size,true),x+width/2,151,size,fg,true,"center");
 if(compactPpt){const notes=wrap(c,k[2],width-16,17);notes.slice(0,2).forEach((v,j)=>txt(c,j===1&&notes.length>2?fit(c,v+"…",width-16,17):v,x+width/2,199+j*19,17,fg,false,"center"));}else txt(c,fit(c,k[2],width-16,17),x+width/2,201,17,fg,false,"center");
 });
 let y=compactPpt?257:241;const h=compactPpt?371:282,gap=12,cw=compactPpt?(W-2*M-gap)/2:(W-2*M-gap*3)/4;
 let x=M;panel(c,x,y,cw,h,"各廠區報修件數");
 const all=m.depts, bars=all.length>7?[...all.slice(0,6),["其他廠區合計",all.slice(6).reduce((n,a)=>n+a[1],0)]]:all;
 const max=Math.max(1,...bars.map(a=>a[1])), dy=Math.min(compactPpt?62:47,Math.floor((h-57)/Math.max(1,bars.length)));
 if(!bars.length)txt(c,"本月無設備報修",x+14,y+65,22,MUTED);
 bars.forEach(([d,n],i)=>{const yy=y+45+i*dy;txt(c,fit(c,d,cw-90,18,true),x+14,yy,18,INK,true);txt(c,n+" 件",x+cw-14,yy,18,INK,true,"right");rect(c,x+14,yy+22,cw-28,6,"#e3edf7",null,3);if(n)rect(c,x+14,yy+22,(cw-28)*n/max,6,"#197ad2",null,3)});
 x+=cw+gap;panel(c,x,y,cw,h,"維修類型占比");
 const total=m.types.reduce((n,a)=>n+a[1],0), cx=x+(compactPpt?170:105),cy=y+(compactPpt?191:146);
 if(!total)txt(c,"本月無維修類型資料",x+14,y+65,22,MUTED);
 else if(compactPpt){
  m.types.forEach(([label,n],i)=>{const yy=y+48+i*48;txt(c,fit(c,label,cw-160,20,true),x+14,yy,20,INK,true);txt(c,n+" 件 / "+(n/total*100).toFixed(1)+"%",x+cw-14,yy,20,INK,true,"right");rect(c,x+14,yy+26,cw-28,9,"#e3edf7",null,3);if(n)rect(c,x+14,yy+26,(cw-28)*n/total,9,palette[i%palette.length],null,3);});
 }else{let angle=-Math.PI/2;m.types.forEach(([label,n],i)=>{const end=angle+n/total*Math.PI*2;c.beginPath();c.arc(cx,cy,72,angle,end);c.arc(cx,cy,47,end,angle,true);c.closePath();c.fillStyle=palette[i%palette.length];c.fill();angle=end});
 txt(c,total+" 件",cx,cy-13,23,BLUE,true,"center");
 m.types.forEach(([label,n],i)=>{let yy=y+58+i*30;rect(c,x+(compactPpt?292:197),yy+4,12,12,palette[i%palette.length]);txt(c,fit(c,label,cw-(compactPpt?380:284),18),x+(compactPpt?311:216),yy,18,INK);txt(c,(n/total*100).toFixed(1)+"%",x+cw-14,yy,18,INK,false,"right")});}
 if(compactPpt){x=M;y+=h+gap;}else x+=cw+gap;panel(c,x,y,cw,h,"各設備報修件數");
 if(!m.top.length)txt(c,"本月無機台排名資料",x+14,y+65,22,MUTED);
 m.top.slice(0,5).forEach((a,i)=>{const yy=y+48+i*(compactPpt?54:39);txt(c,fit(c,a.dept+" ｜ "+a.machine,cw-82,19,true),x+14,yy,19,INK,true);txt(c,a.count+" 件",x+cw-14,yy,19,BLUE,true,"right");line(c,x+14,yy+28,x+cw-14,yy+28)});
 if(m.top.length){const total=m.topTotal||m.top.length;txt(c,fit(c,total>5?"共 "+total+" 台；其餘見完整明細":m.topNote||"同件數不分名次",cw-28,16),x+14,y+h-25,16,MUTED);}
 x+=cw+gap;panel(c,x,y,cw,h,"近六個月報修趨勢");
 const left=x+29,right=x+cw-25,top=y+73,bottom=y+h-48,highest=Math.max(1,...m.trend.map(a=>a[1]));
 [0,.5,1].forEach(f=>line(c,left,bottom-f*(bottom-top),right,bottom-f*(bottom-top),LINE,1));
 const points=m.trend.map((a,i)=>[left+(right-left)*i/Math.max(1,m.trend.length-1),bottom-a[1]/highest*(bottom-top)]);
 points.forEach((p,i)=>{if(i)line(c,...points[i-1],...p,"#197ad2",3);c.beginPath();c.arc(p[0],p[1],5,0,Math.PI*2);c.fillStyle="#197ad2";c.fill();txt(c,m.trend[i][1],p[0],p[1]-23,18,BLUE,true,"center");txt(c,m.trend[i][0],p[0],bottom+13,17,MUTED,false,"center")});
 if(!compactPpt){const half=(W-2*M-gap)/2;
 tablePreview(c,m.sections[0],M,539,half,288,4,[.19,.11,.075,.16,.29,.095,.08]);
 tablePreview(c,m.sections[1],M+half+gap,539,half,288,4,[.19,.12,.09,.18,.25,.10,.07]);
 const special=m.sections[2], specialTitle=special.shortTitle+(m.specialSummary?" ｜ "+m.specialSummary:"");
 tablePreview(c,{...special,shortTitle:specialTitle},M,840,W-2*M,183,3,[.14,.09,.08,.43,.12,.14]);}
 footer(c,m,m.sections.some(s=>s.rows.length)?"16:9 總覽 ｜ PPT 後續頁為完整明細":"16:9 總覽");return canvas;
}

// All rows and all wrapped cell lines are retained. Oversized rows continue on the next page.
function monthlyCompact(section){return section.shortTitle==="本月設備維修工單完整明細"&&section.headers.length===10;}
function detailCell(section,v,i){
 const raw=string(v);if(!monthlyCompact(section))return raw;
 if(i===4){const at=raw.lastIndexOf("\n");return at<0?raw:raw.slice(0,at)+" ｜ "+raw.slice(at+1);}
 if(i>=7)return raw.replace(/^(\d{4}[/-]\d{1,2}[/-]\d{1,2})\s*/, "$1\n");
 return raw;
}
function detailGeometry(section){
 const inner=W-2*M-24;
 const compact=monthlyCompact(section);const weights=compact?[.105,.04,.105,.06,.30,.065,.07,.085,.085,.085]:section.ratios;
 if(weights.length!==section.headers.length||weights.some(n=>!Number.isFinite(n)||n<=0))throw Error("明細欄寬設定錯誤");
 const total=weights.reduce((a,b)=>a+b,0);
 return {sizes:weights.map(n=>inner*n/total),inner,size:22,lh:compact?24:30,pad:compact?4:16,top:172,bottom:970};
}
function planDetails(c,section){
 const g=detailGeometry(section),pages=[];let page=[],used=0;
 const capacity=g.bottom-g.top;
 function flush(){if(page.length){pages.push(page);page=[];used=0;}}
 section.rows.forEach((row,index)=>{
  if(row.length!==g.sizes.length)throw Error("明細欄位數量不一致");
  const cells=row.map((v,i)=>wrap(c,detailCell(section,v,i),g.sizes[i]-18,g.size,i===0));
  const lines=Math.max(...cells.map(a=>a.length),1);let offset=0;
  while(offset<lines){
   let take=Math.floor((capacity-used-g.pad)/g.lh);
   if(take<1){flush();continue}
   if(offset===0&&lines<=Math.floor((capacity-g.pad)/g.lh)&&take<lines&&used){flush();continue}
   take=Math.min(take,lines-offset);
   const height=take*g.lh+g.pad;
   page.push({index,offset,take,height,cells:cells.map(a=>a.slice(offset,offset+take))});
   used+=height;offset+=take;
   if(offset<lines)flush();
  }
 });flush();return pages;
}
function renderDetail(c,m,section,rows,page,total){
 const g=detailGeometry(section),x=M+12;
 header(c,m,m.title,m.scope+" ｜ 完整工單明細");
 panel(c,M,110,W-2*M,903,section.shortTitle+"（"+section.rows.length+" 筆）",section.color);
 txt(c,"第 "+page+" / "+total+" 頁",W-M-14,124,21,MUTED,true,"right");
 rect(c,x,146,g.inner,26,"#e7f0f8");
 let xx=x;section.headers.forEach((v,i)=>{txt(c,fit(c,v,g.sizes[i]-18,20,true),xx+9,149,20,INK,true);xx+=g.sizes[i]});
 let y=g.top;
 for(const row of rows){
  rect(c,x,y,g.inner,row.height,row.index%2?"#fff":"#f6f9fc");
  xx=x;
  row.cells.forEach((lines,i)=>{
   if(i===0&&row.offset&&lines.length===0)txt(c,fit(c,"↳ 續第 "+(row.index+1)+" 筆",g.sizes[i]-18,18),xx+9,y+8,18,MUTED);
   lines.forEach((v,k)=>txt(c,v,xx+9,y+g.pad/2+k*g.lh,g.size,i===0?BLUE:INK,i===0));
   xx+=g.sizes[i];
  });
  y+=row.height;line(c,x,y,x+g.inner,y);
 }
 // Notes are informational; the complete table content is never shortened.
 clippedText(c,section.note||"",M+14,978,W-2*M-28,17,MUTED,false,2,20);
 footer(c,m,"完整明細 ｜ "+section.shortTitle+" "+page+"/"+total);
}

// The order number alone is insufficient because MR numbers may be reused.
// Match a multiset of the actual fields, and retain differing original hours.
function uncoveredCompleted(section,full){
 if(!full)return section.rows;
 const used=new Set(),dateKey=v=>{const x=String(v||"").match(/(20\d{2})[/-](\d{1,2})[/-](\d{1,2})/);return x?x[1]+"-"+x[2].padStart(2,"0")+"-"+x[3].padStart(2,"0"):"";};
 const minutes=v=>{const x=String(v||"").match(/(?:(\d+)\s*時\s*)?(\d+)\s*分/);return x?Number(x[1]||0)*60+Number(x[2]):NaN;};
 return section.rows.filter(row=>{
  const i=full.rows.findIndex((r,j)=>{
   if(used.has(j)||String(r[0])!==String(row[0])||String(r[1])!==String(row[2])||String(r[2])!==String(row[3])||!["已完成","結案","已結案"].includes(String(r[3]).trim()))return false;
   if(String(r[4])!==string(row[4])+"\n"+string(row[5]))return false;
   if(dateKey(row[1])&&dateKey(row[1])!==dateKey(r[7]))return false;
   const n=Number(row[6]),m=minutes(r[6]);
   return row[6]==="未登錄"||Number.isFinite(n)&&Number.isFinite(m)&&Math.abs(n*60-m)<=3.01;
  });
  if(i<0)return true;used.add(i);return false;
 });
}

// V78: combine small statistics, preserve every row and wrapped cell.
const compactStatsTitles=new Set(["停機及維修工時","工單時間區段明細","各設備報修件數","各廠區報修件數完整統計"]);
const STAT_TOP=110,STAT_BOTTOM=1013,STAT_GAP=12,STAT_W=W-2*M,STAT_HALF=(STAT_W-STAT_GAP)/2;
function statBlocks(c,section,width){
 const inner=width-24,sum=section.ratios.reduce((n,x)=>n+x,0),sizes=section.ratios.map(n=>inner*n/sum);
 if(sizes.length!==section.headers.length||sizes.some(x=>!Number.isFinite(x)||x<=18))throw Error("統計欄寬設定錯誤");
 const size=22,lh=26,capacity=STAT_BOTTOM-STAT_TOP;
 const headerCells=section.headers.map((v,i)=>wrap(c,v,sizes[i]-16,20,true));
 const headH=Math.max(...headerCells.map(a=>a.length))*24+8;
 const noteLines=section.note?wrap(c,section.note,inner-8,17):[];
 const noteH=noteLines.length?noteLines.length*22+8:0,fixed=38+headH+noteH+8;
 if(capacity-fixed<lh+6)throw Error("統計頁備註過長");
 const blocks=[];let rows=[],used=fixed;
 function flush(){if(rows.length){blocks.push({section,width,inner,sizes,headerCells,headH,noteLines,rows,height:used,size,lh});rows=[];used=fixed;}}
 section.rows.forEach((row,index)=>{
  if(row.length!==sizes.length)throw Error("統計欄位數量不一致");
  const cells=row.map((v,i)=>wrap(c,string(v),sizes[i]-16,size,i===0));
  const count=Math.max(1,...cells.map(a=>a.length));let offset=0;
  while(offset<count){
   let take=Math.floor((capacity-used-6)/lh);
   if(take<1){flush();continue;}
   if(offset===0&&count<=Math.floor((capacity-fixed-6)/lh)&&take<count&&rows.length){flush();continue;}
   take=Math.min(take,count-offset);const height=take*lh+6;
   rows.push({index,offset,take,height,cells:cells.map(a=>a.slice(offset,offset+take))});used+=height;offset+=take;
   if(offset<count)flush();
  }
 });flush();return blocks.map((b,i)=>({...b,part:i+1,total:blocks.length}));
}
function compactStatPages(c,sections){
 const full=[],half=[];
 const nonempty=sections.filter(s=>s.rows.length),narrowCount=nonempty.filter(s=>s.headers.length<=4).length;
 for(const section of nonempty){const wide=section.headers.length>4||(narrowCount===1&&statBlocks(c,section,STAT_W).length===1);(wide?full:half).push(...statBlocks(c,section,wide?STAT_W:STAT_HALF));}
 const shelves=full.map(b=>[b]);for(let i=0;i<half.length;i+=2)shelves.push(half.slice(i,i+2));
 const pages=[];let page=[],y=STAT_TOP;
 for(const shelf of shelves){
  const height=Math.max(...shelf.map(b=>b.height));
  if(y+height>STAT_BOTTOM&&page.length){pages.push(page);page=[];y=STAT_TOP;}
  for(const [i,b] of shelf.entries())page.push({...b,x:M+i*(STAT_HALF+STAT_GAP),y});
  y+=height+STAT_GAP;
 }
 if(page.length)pages.push(page);return pages;
}
function renderCompactStats(c,m,blocks,page,total){
 header(c,m,m.title,m.scope+" ｜ 工時與設備統計");
 for(const b of blocks){
  const x=b.x+12,label=b.section.shortTitle+"（"+b.section.rows.length+" 筆）"+(b.total>1?" "+b.part+"/"+b.total:"");
  panel(c,b.x,b.y,b.width,b.height,label,b.section.color);
  let y=b.y+38,xx=x;
  rect(c,x,y,b.inner,b.headH,"#e7f0f8");
  b.headerCells.forEach((lines,i)=>{lines.forEach((s,k)=>txt(c,s,xx+8,y+4+k*24,20,INK,true));xx+=b.sizes[i]});y+=b.headH;
  for(const row of b.rows){
   rect(c,x,y,b.inner,row.height,row.index%2?"#fff":"#f6f9fc");xx=x;
   row.cells.forEach((lines,i)=>{if(i===0&&row.offset&&!lines.length)txt(c,fit(c,"↳ 續第 "+(row.index+1)+" 筆",b.sizes[i]-16,18),xx+8,y+3,18,MUTED);lines.forEach((s,k)=>txt(c,s,xx+8,y+3+k*b.lh,b.size,i===0?BLUE:INK,i===0));xx+=b.sizes[i]});y+=row.height;line(c,x,y,x+b.inner,y);
  }
  b.noteLines.forEach((s,k)=>txt(c,s,x+4,y+5+k*22,17,MUTED));
 }
 footer(c,m,"工時與設備統計 ｜ "+page+"/"+total);
}

const xml=s=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+s;
const P="http://schemas.openxmlformats.org/presentationml/2006/main", A="http://schemas.openxmlformats.org/drawingml/2006/main", R="http://schemas.openxmlformats.org/officeDocument/2006/relationships", PK="http://schemas.openxmlformats.org/package/2006/relationships", CT="http://schemas.openxmlformats.org/package/2006/content-types";
const ns=' xmlns:a="'+A+'" xmlns:r="'+R+'" xmlns:p="'+P+'"';
let cx=12192000,cy=6858000;
const rels=arr=>xml('<Relationships xmlns="'+PK+'">'+arr.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+R+'/'+type+'" Target="'+target+'"/>').join("")+'</Relationships>');
const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const clrMap='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
const override='<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
function deckEntries(images){
 const entries=[],put=(name,data)=>entries.push({name,data});
 const overrides=[["/ppt/presentation.xml","presentation.main"],["/ppt/slideMasters/slideMaster1.xml","slideMaster"],["/ppt/slideLayouts/slideLayout1.xml","slideLayout"]].concat(images.map((_,i)=>["/ppt/slides/slide"+(i+1)+".xml","slide"]));
 put("[Content_Types].xml",xml('<Types xmlns="'+CT+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+overrides.map(([p,t])=>'<Override PartName="'+p+'" ContentType="application/vnd.openxmlformats-officedocument.presentationml.'+t+'+xml"/>').join("")+'</Types>'));
 put("_rels/.rels",rels([["rId1","officeDocument","ppt/presentation.xml"]]));
 put("ppt/presentation.xml",xml('<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+images.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join("")+'</p:sldIdLst><p:sldSz cx="'+cx+'" cy="'+cy+'" type="custom"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>'));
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
function close(){if(active){active.cancelled=true;active=null}}
async function open(m,authorized,format="pptx"){
 if(!["pptx","png"].includes(format))throw Error("不支援的匯出格式");
 if(!authorized())throw Error("請先重新登入維修工作台");
 if(active)throw Error("正在匯出，請勿重複操作");
 const session={cancelled:false};active=session;const a4=m.paper==="A4";H=a4?1357.5:1080;cx=a4?10692000:12192000;cy=a4?7560000:6858000;
 const check=()=>{if(session.cancelled||!authorized())throw Error("已取消匯出或登入失效")};
 let canvas;
 try{
  if(document.fonts?.ready)await document.fonts.ready;check();
  canvas=summary(m,format==="pptx");const image=await png(canvas);check();
  if(format==="png"&&!a4){download(image,m.fileName+"_總覽_16x9.png");return}
  const images=[new Uint8Array(await image.arrayBuffer())];check();
  canvas.width=1;canvas.height=1;
  const detailSections=[...m.sections].sort((a,b)=>Number(b.shortTitle==="本月設備維修工單完整明細")-Number(a.shortTitle==="本月設備維修工單完整明細"));
  for(let section of detailSections){
   if(!section.rows.length||compactStatsTitles.has(section.shortTitle))continue;
   // Only suppress completed rows individually proven to be represented by the
   // complete monthly detail; preserve unmatched or differing original records.
   if(section===m.sections[0]){
    const full=detailSections.find(x=>x.shortTitle==="本月設備維修工單完整明細");
    const leftovers=uncoveredCompleted(section,full);
    if(!leftovers.length)continue;
    if(leftovers.length!==section.rows.length)section={...section,rows:leftovers,note:(section.note||"")+"；其餘已完成工單已列在本月完整明細。"};
   }
   let frame=makeCanvas();canvas=frame.canvas;
   const pages=planDetails(frame.c,section);canvas.width=1;canvas.height=1;
   for(const [i,rows] of pages.entries()){
    check();frame=makeCanvas();canvas=frame.canvas;renderDetail(frame.c,m,section,rows,i+1,pages.length);
    const b=await png(canvas);check();images.push(new Uint8Array(await b.arrayBuffer()));canvas.width=1;canvas.height=1;
   }
  }
  let statFrame=makeCanvas();canvas=statFrame.canvas;const statPages=compactStatPages(statFrame.c,detailSections.filter(s=>compactStatsTitles.has(s.shortTitle)));canvas.width=1;canvas.height=1;
  for(const [i,blocks] of statPages.entries()){check();statFrame=makeCanvas();canvas=statFrame.canvas;renderCompactStats(statFrame.c,m,blocks,i+1,statPages.length);const b=await png(canvas);check();images.push(new Uint8Array(await b.arrayBuffer()));canvas.width=1;canvas.height=1;}
  check();if(format==="png"){const entries=images.map((data,i)=>({name:"page_"+String(i+1).padStart(3,"0")+".png",data}));download(new Blob(zipParts(entries),{type:"application/zip"}),m.fileName+"_A4_PNG.zip");return}const file=new Blob(zipParts(deckEntries(images)),{type:"application/vnd.openxmlformats-officedocument.presentationml.presentation"});
  download(file,m.fileName+(a4?"_A4":"_16x9")+".pptx");
 }finally{if(canvas){canvas.width=1;canvas.height=1}if(active===session)active=null}
}
window.maintenancePpt={open,close};
})();

