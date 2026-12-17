"use strict";
// No caching or interception of repair requests. Notifications only.
self.addEventListener("push",event=>{
 event.waitUntil((async()=>{
 let p;try{p=event.data.json()}catch{return}
 if(!p||p.type!=="repair-order"||typeof p.orderNo!=="string"||typeof p.epoch!=="string")return;
 if(!/^MR20\d{8}$/.test(p.orderNo)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(p.epoch))return;
 const body=String(p.body||"").slice(0,3000);
 await self.registration.showNotification("設備維修中心｜設備報修",{body,icon:"./repair-app-icon.svg",tag:p.orderNo+":"+p.epoch,data:{orderNo:p.orderNo,epoch:p.epoch}});
 })());
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{const d=event.notification.data||{};const u=new URL("./",self.registration.scope);u.searchParams.set("mr",String(d.orderNo||""));u.searchParams.set("epoch",String(d.epoch||""));await clients.openWindow(u.href)})());
});