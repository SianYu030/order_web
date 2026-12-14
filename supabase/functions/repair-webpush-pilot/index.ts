import webpush from "npm:web-push@3.6.7";
const origin="https://sianyu030.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type,x-pilot-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const table="repair_webpush_pilot_invites_v2";
const url=Deno.env.get("SUPABASE_URL")||"", key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
async function hash(s:string){return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("");}
function allowed(input:string){try{const u=new URL(input);return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com","push.services.mozilla.com"].includes(u.hostname)&&u.pathname.length>1&&input.length<2048;}catch{return false;}}
async function db(method:string,params:Record<string,string>,body?:unknown){
 const q=new URLSearchParams(params);
 const r=await fetch(url+"/rest/v1/"+table+"?"+q,{method,headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=representation"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
 if(!r.ok)throw Error("database unavailable");return await r.json();
}
async function readBody(req:Request){const reader=req.body?.getReader();if(!reader)throw Error("bad body");let size=0;const parts:Uint8Array[]=[];while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>8192){await reader.cancel();throw Error("too large");}parts.push(value);}const merged=new Uint8Array(size);let pos=0;for(const part of parts){merged.set(part,pos);pos+=part.length;}return JSON.parse(new TextDecoder().decode(merged));}
Deno.serve(async req=>{
 if(req.method==="GET"&&new URL(req.url).pathname.endsWith("/health")){
  try{if(!url||!key)throw Error();await db("GET",{select:"token_hash",limit:"0"});return json(200,{ok:true,version:"pilot-v2",syntheticOnly:true});}catch{return json(503,{ok:false,error:"測試資料庫尚未連線"});}
 }
 if(req.headers.get("origin")!==origin)return json(403,{ok:false,error:"來源不允許"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json(405,{ok:false,error:"僅接受 POST"});
 if(!url||!key)return json(503,{ok:false,error:"後端尚未設定"});
 const token=req.headers.get("x-pilot-token")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return json(401,{ok:false,error:"測試邀請碼格式錯誤"});
 try{
  const tokenHash=await hash(token);const now=new Date().toISOString();
  const filter={token_hash:"eq."+tokenHash,expires_at:"gt."+now};
  let row=(await db("GET",{...filter,select:"*"}))[0];if(!row)return json(401,{ok:false,error:"邀請碼不存在或已過期"});
  const data=await readBody(req);
  if(data.action==="config"){
    if(!row.public_key){const pair=webpush.generateVAPIDKeys();await db("PATCH",{...filter,public_key:"is.null"},{public_key:pair.publicKey,private_key:pair.privateKey});row=(await db("GET",{...filter,select:"*"}))[0];}
    if(!row?.public_key)return json(503,{ok:false,error:"金鑰尚未建立"});
    return json(200,{ok:true,publicKey:row.public_key,remaining:3-row.attempts,expiresAt:row.expires_at});
  }
  if(data.action!=="test")return json(400,{ok:false,error:"不支援的操作"});
  if(!row.public_key||!row.private_key)return json(409,{ok:false,error:"請先連線測試後端"});
  const s=data.subscription;if(!s||typeof s.endpoint!=="string"||!allowed(s.endpoint)||!/^[-_A-Za-z0-9]{87}$/.test(s.keys?.p256dh||"")||!/^[-_A-Za-z0-9]{22}$/.test(s.keys?.auth||""))return json(400,{ok:false,error:"訂閱格式或推播服務不支援"});
  const fingerprint=await hash(JSON.stringify([s.endpoint,s.keys.p256dh,s.keys.auth]));
  if(row.subscription_hash&&row.subscription_hash!==fingerprint)return json(403,{ok:false,error:"邀請碼已綁定其他裝置"});
  if(row.attempts>=3)return json(429,{ok:false,error:"測試次數已用完"});
  if(row.last_attempt_at&&Date.now()-Date.parse(row.last_attempt_at)<10000)return json(429,{ok:false,error:"請間隔10秒再測試"});
  const claimed=await db("PATCH",{...filter,attempts:"eq."+row.attempts,subscription_hash:row.subscription_hash?"eq."+fingerprint:"is.null"},{attempts:row.attempts+1,subscription_hash:fingerprint,last_attempt_at:now});
  if(claimed.length!==1)return json(409,{ok:false,error:"另一個請求已取得發送權，請稍後再試"});
  // Only a fixed synthetic notification, no caller-supplied title, message, URL or real data.
  try{await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}},JSON.stringify({id:"demo-w8"}),{TTL:60,urgency:"normal",vapidDetails:{subject:"https://sianyu030.github.io/order_web/",publicKey:row.public_key,privateKey:row.private_key},timeout:8000});}
  catch(e){const status=(e as {statusCode?:number}).statusCode;return json(status===410||status===404?410:502,{ok:false,error:status===410||status===404?"訂閱已失效":"推播服務未接受測試訊息"});}
  try{await db("PATCH",{token_hash:"eq."+tokenHash},{last_accepted_at:new Date().toISOString()});}catch{}
  return json(200,{ok:true,remaining:2-row.attempts});
 }catch{return json(503,{ok:false,error:"測試請求未完成，請確認後端紀錄"});}
});