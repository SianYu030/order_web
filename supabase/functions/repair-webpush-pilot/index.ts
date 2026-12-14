import webpush from "npm:web-push@3.6.7";
const origin="https://sianyu030.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"content-type,x-pilot-token","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
function allowed(input:string){try{const u=new URL(input);return u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&!u.hash&&["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com","push.services.mozilla.com"].includes(u.hostname)&&u.pathname.length>1&&input.length<2048;}catch{return false;}}
async function eq(a:string,b:string){const enc=new TextEncoder();const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);const xa=new Uint8Array(x),ya=new Uint8Array(y);let diff=0;for(let i=0;i<xa.length;i++)diff|=xa[i]^ya[i];return diff===0;}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return json(403,{ok:false,error:"來源不允許"});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return json(405,{ok:false,error:"僅接受 POST"});
 const token=Deno.env.get("REPAIR_PUSH_PILOT_TOKEN")||"",pub=Deno.env.get("REPAIR_PUSH_PILOT_PUBLIC")||"",priv=Deno.env.get("REPAIR_PUSH_PILOT_PRIVATE")||"",subject=Deno.env.get("REPAIR_PUSH_PILOT_SUBJECT")||"";
 if(token.length<32||!pub||!priv||!subject)return json(503,{ok:false,error:"測試後端尚未設定"});
 const sent=req.headers.get("x-pilot-token")||"";if(sent.length>256||!await eq(sent,token))return json(401,{ok:false,error:"測試通行碼不符"});
 try{
  const reader=req.body?.getReader();if(!reader)return json(400,{ok:false,error:"缺少資料"});
  let bytes=0;const parts:Uint8Array[]=[];while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>8192){await reader.cancel();return json(413,{ok:false,error:"資料過大"});}parts.push(value);}
  const merged=new Uint8Array(bytes);let off=0;for(const p of parts){merged.set(p,off);off+=p.length;}
  const data=JSON.parse(new TextDecoder().decode(merged));
  if(data.action==="config")return json(200,{ok:true,publicKey:pub});
  if(data.action!=="test")return json(400,{ok:false,error:"不支援的操作"});
  const s=data.subscription;if(!s||typeof s.endpoint!=="string"||!allowed(s.endpoint)||!/^[-_A-Za-z0-9]{87}$/.test(s.keys?.p256dh||"")||!/^[-_A-Za-z0-9]{22}$/.test(s.keys?.auth||""))return json(400,{ok:false,error:"訂閱格式或推播服務不支援"});
  // Candidate only: add durable rate limit and single-use expiring invitation before deployment.
  if(Deno.env.get("REPAIR_PUSH_PILOT_ENABLE")!=="explicit-test-only")return json(503,{ok:false,error:"遠端發送尚未開放"});
  await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}},JSON.stringify({id:"demo-w8"}),{TTL:60,urgency:"normal",vapidDetails:{subject,publicKey:pub,privateKey:priv},timeout:8000});
  return json(200,{ok:true});
 }catch(e){const status=(e as {statusCode?:number}).statusCode;return json(status===410||status===404?410:502,{ok:false,error:status===410||status===404?"訂閱已失效，請重新啟用":"推播服務未接受或測試資料錯誤"});}
});