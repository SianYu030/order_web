// Read-only deployment contract: GitHub Pages serves docs/overtime/, not overtime/.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const assets=[
  "index.html","app.js","style.css","overtime-client.js",
  "supervisor-auth.js","supervisor/index.html","admin/index.html","bridge-admin.js"
];
for(const asset of assets){
  const source=readFileSync("overtime/"+asset,"utf8");
  const published=readFileSync("docs/overtime/"+asset,"utf8");
  assert.equal(published,source,"GitHub Pages docs/overtime/"+asset+" is not synced with overtime/"+asset);
}
const html=readFileSync("docs/overtime/index.html","utf8");
const app=readFileSync("docs/overtime/app.js","utf8");
const appVersion=html.match(/app\.js\?v=(\d+\.\d+\.\d+)/)?.[1];
const cssVersion=html.match(/style\.css\?v=(\d+\.\d+\.\d+)/)?.[1];
assert(appVersion&&appVersion===cssVersion,"published employee JS and CSS versions must align");
assert(html.includes('id="ownHistoryForm"')&&html.includes('data-view="history"'),"employee lookup must be published");
// Owner-approved public read-only lookup; mutation still requires original receipt.
const lookup=app.slice(app.indexOf("async function refreshHistory()"),app.indexOf("var person = chosenPerson(), p = dateParts();",app.indexOf("async function refreshHistory()")));
assert(lookup.includes('OvertimeApi.call("history_by_employee",{employee_id:code})'),"work number lookup must query the backend directly");
assert(!lookup.includes("localReceipts()")&&!lookup.includes("OvertimeApi.receipt("),"read-only lookup must work without local receipts");
assert(app.includes("tokenRecord.receipt_token")&&app.includes("OvertimeApi.cancel(id,token)"),"cancellation must still use original receipt");
const client=readFileSync("docs/overtime/overtime-client.js","utf8");
assert(client.includes('call("cancel",{id,receipt_token})'),"cancel API must keep receipt token");
const endpoint=client.match(/const URL="([^"]+)"/)?.[1];
assert(endpoint,"backend endpoint must exist");
const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://sianyu030.github.io"},body:JSON.stringify({action:"history_by_employee",employee_id:"3283"})});
assert.equal(response.status,200,"employee-code query must return HTTP 200");
const result=await response.json();
assert(result.ok&&Array.isArray(result.records),"employee-code query must return records");
assert(result.records.length>0,"known employee lookup must return existing records without browser receipts");
for(const row of result.records){
  assert.deepEqual(Object.keys(row).sort(),["date","hours","id","status"],"lookup must not expose names, reasons, or credentials");
  assert(/^\d{4}-\d{2}-\d{2}$/.test(row.date)&&Number.isFinite(row.hours)&&typeof row.status==="string","lookup result format");
}
console.log("PASS live read-only employee lookup; record count:",result.records.length);
console.log("PASS 8 GitHub Pages files match source; employee lookup and cache versions verified");
