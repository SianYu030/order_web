/* Server-side timing write core. Route adapters must derive auth, order epoch,
   state and completion checks from the authoritative backend, never request data.
   withLockedOrder must atomically append the event and advance the order version. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../../docs/repair-quick-v4-492/repair-time-v58.js'));
  else root.RepairTimeWriteV58=factory(root.RepairTimeV58);
})(globalThis,function(time){
  'use strict';
  const allowed=new Set(['start','pause','waitParts','outsource','observe','stopMachine','restoreMachine','confirmRepair','close']);
  const detailKinds=new Set(['waitParts','outsource','observe']);
  function fail(code){throw Error(code)}
  function required(value,code){if(!value)fail(code)}
  function make({withLockedOrder,clock}){
    required(typeof withLockedOrder==='function'&&typeof clock==='function','SERVER_CONFIG_REQUIRED');
    return function apply({command,actor}){
      required(actor&&typeof actor.id==='string'&&actor.id,'AUTH_REQUIRED');
      const c=command||{};
      required(typeof c.orderNo==='string'&&/^MR\d{10,12}$/.test(c.orderNo),'INVALID_ORDER');
      required(typeof c.epoch==='string'&&c.epoch&&c.epoch.length<=128,'INVALID_EPOCH');
      required(typeof c.eventId==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(c.eventId),'INVALID_EVENT_ID');
      required(Number.isSafeInteger(c.version)&&c.version>=0,'INVALID_VERSION');
      required(allowed.has(c.kind),'INVALID_ACTION');
      const detail=detailKinds.has(c.kind)&&typeof c.detail==='string'?c.detail.trim():'';
      if(detailKinds.has(c.kind))required(detail&&detail.length<=500,'FOLLOWUP_REQUIRED');
      const impact=c.kind==='stopMachine'?c.impact:null;
      if(c.kind==='stopMachine')required(impact==='machine'||impact==='line','INVALID_IMPACT');
      const signature=JSON.stringify([c.kind,detail,impact]);
      return withLockedOrder(c.orderNo,actor,function(order,commit){
        required(order&&order.canWrite===true,'FORBIDDEN');
        required(c.epoch===order.epoch,'STALE_ORDER_GENERATION');
        required(Array.isArray(order.events)&&order.events.length,'TIMELINE_UNAVAILABLE');
        const prev=order.events.find(x=>x.id===c.eventId);
        if(prev){
          required(prev.actorId===actor.id&&prev.signature===signature,'EVENT_ID_CONFLICT');
          return {duplicate:true,version:order.version,status:time.ledger(order.events,time.instant(clock())).status};
        }
        required(c.version===order.version,'STALE_VERSION');
        const at=time.instant(clock());
        const e={id:c.eventId,kind:c.kind,at,actorId:actor.id,signature};
        if(detail)e.detail=detail;
        if(impact)e.impact=impact;
        if(c.kind==='confirmRepair'){
          e.verified=order.repairVerified===true;
          e.outsourceCompleted=order.outsourceCompleted===true;
        }
        if(c.kind==='close')e.fieldsVerified=order.fieldsVerified===true;
        const state=time.ledger([...order.events,e],at);
        commit({event:e,nextVersion:order.version+1,status:state.status});
        return {duplicate:false,version:order.version+1,status:state.status,activeWork:state.activeWork,activeDown:state.activeDown};
      });
    };
  }
  return Object.freeze({make});
});
