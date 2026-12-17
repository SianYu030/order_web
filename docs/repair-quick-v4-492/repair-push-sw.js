"use strict";
// No caching or interception of repair requests. Notifications only.
self.addEventListener("push",event=>{
 event.waitUntil((async()=>{
 let p;try{p=event.data.json()}catch{return}
 if(!p||p.type!=="repair-order"||typeof p.orderNo!=="string"||typeof p.epoch!=="string")return;
 if(!/^MR[0-9]{8,20}$/.test(p.orderNo)||!p.epoch||p.epoch.length>100)return;
 const body=String(p.body||"").slice(0,3000);
 await self.registration.showNotification("設備維修中心｜設備報修",{body,icon:"./repair-app-icon.svg",tag:p.orderNo+":"+p.epoch,data:{orderNo:p.orderNo,epoch:p.epoch}});
 })());
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{const d=event.notification.data||{};const u=new URL("./",self.registration.scope);u.searchParams.set("orderNo",String(d.orderNo||""));u.searchParams.set("photoEpoch",String(d.epoch||""));await clients.openWindow(u.href)})());
});