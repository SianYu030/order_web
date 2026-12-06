/* Apps Script adapter for an isolated append-only event sheet.
   Header: key | version | eventJson | status. No automatic sheet creation.
   resolveOrder must read the authorized current order under the same lock.
   It returns its immutable epoch and verified V58 report event. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.RepairTimeStoreGasV58=factory();
})(globalThis,function(){
  'use strict';
  function fail(code){throw Error(code)}
  function make({sheet,lockService,spreadsheetApp,resolveOrder}){
    if(!sheet||!lockService||!spreadsheetApp||typeof resolveOrder!=='function')fail('SERVER_CONFIG_REQUIRED');
    return function withLockedOrder(orderNo,actor,update){
      const lock=lockService.getScriptLock();
      if(!lock.tryLock(5000))fail('TIMELINE_BUSY');
      try{
        const order=resolveOrder(orderNo,actor);
        if(!order||order.canWrite!==true)fail('FORBIDDEN');
        const seed=order.reportEvent;
        if(!order.epoch||!seed||seed.kind!=='report')fail('TIMELINE_UNAVAILABLE');
        const header=sheet.getRange(1,1,1,4).getValues()[0];
        if(JSON.stringify(header)!=='["key","version","eventJson","status"]')fail('TIMELINE_SCHEMA_INVALID');
        const key=JSON.stringify([orderNo,order.epoch]);
        const last=sheet.getLastRow();
        const hits=last>1?sheet.getRange(2,1,last-1,1).createTextFinder(key)
          .matchCase(true).matchEntireCell(true).useRegularExpression(false).findAll():[];
        const events=[seed];
        for(const cell of hits.sort((a,b)=>a.getRow()-b.getRow())){
          const row=sheet.getRange(cell.getRow(),2,1,2).getValues()[0];
          if(row[0]!==events.length)fail('TIMELINE_VERSION_INVALID');
          let event;
          try{event=JSON.parse(row[1])}catch(_){fail('TIMELINE_EVENT_INVALID')}
          if(!event||event.kind==='report')fail('TIMELINE_EVENT_INVALID');
          events.push(event);
        }
        const version=events.length-1;
        let committed=false;
        return update({...order,version,events},change=>{
          if(committed||change.nextVersion!==version+1)fail('TIMELINE_VERSION_INVALID');
          // User input is only inside JSON, so it never becomes a Sheets formula.
          sheet.appendRow([key,change.nextVersion,JSON.stringify(change.event),change.status]);
          committed=true;
          spreadsheetApp.flush();
        });
      }finally{lock.releaseLock()}
    };
  }
  return Object.freeze({make});
});
