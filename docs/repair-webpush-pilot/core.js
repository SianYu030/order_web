function validOrder(mr,epoch){return /^MR20\d{8}$/.test(mr)&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(epoch)}
function filterEvents(events,dept,unread){return events.filter(e=>(dept==="全部"||e.dept===dept)&&(!unread||!e.read))}
function markRead(events,id){return events.map(e=>e.id===id?{...e,read:true}:e)}
export {validOrder,filterEvents,markRead};
