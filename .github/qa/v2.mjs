import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const env=vm.createContext({URL,URLSearchParams,Blob,Response,AbortSignal,Date,console});
const run=src=>vm.runInContext(src,env);
for(const name of ['finance','ledger-filter','drive','campaign-qr'])run(fs.readFileSync('core/'+name+'.js','utf8'));
const filter=run('LedgerFilter'),drive=run('EarnKeepDrive');
let checks=0;
function equal(actual,expected){assert.deepEqual(JSON.parse(JSON.stringify(actual)),expected);checks++}
for(const [period,now,expected] of [
 ['yesterday','2024-03-01',['2024-02-29','2024-02-29']],['week','2027-01-01',['2026-12-28','2027-01-03']],
 ['previous-week','2026-11-30',['2026-11-23','2026-11-29']],['quarter','2026-11-30',['2026-10-01','2026-12-31']],
 ['previous-quarter','2026-01-01',['2025-10-01','2025-12-31']],['previous-month','2024-03-31',['2024-02-01','2024-02-29']],
 ['previous-year','2026-11-30',['2025-01-01','2025-12-31']],['all','2026-11-30',['','']]])equal(filter.bounds(period,now),expected);
const rules={start:'',end:'',search:'',classification:'',category:'',min:null,max:null,sort:'amount-asc'};
const list=Object.freeze(Array.from({length:100000},(_,i)=>Object.freeze({id:'r'+i,date:'2026-11-01',category:'Freight',note:'Trip '+i,type:'Income',cents:i+1})));
const before=performance.now(),selected=filter.select(list,{...rules,min:99998,max:100000,classification:'revenue',category:'Freight',search:'Trip'});
equal(selected.map(r=>r.cents),[99998,99999,100000]);equal(run('Finance').total(selected).income,299997);
console.log('100,000-row combined filter and total in '+Math.round(performance.now()-before)+' ms');
const reversed={...list[0],sign:-1,cents:37};
equal(filter.select([reversed],{...rules,max:-1}).map(r=>r.cents),[37]);
const qr=run("new CampaignQR(0,1)");qr.addData('https://jjaren-hub.github.io/roadshop-beta/account.html?signup=1&campaign=TEST');qr.make();equal(qr.getModuleCount()>21,true);
const owner='11111111-1111-4111-8111-111111111111';
env.google={accounts:{oauth2:{initTokenClient:config=>({requestAccessToken:()=>config.callback({access_token:'fictional',expires_in:3600})}),hasGrantedAllScopes:()=>true,revoke:(_,cb)=>cb({successful:true})}}};
await drive.connect(owner);equal(Boolean(drive.connected(owner)),true);
await assert.rejects(drive.list('different-owner'),/Connect/);checks++;
let i=0;
env.fetch=async()=>Response.json(i++?{files:[{id:'b'}]}:{nextPageToken:'next',files:[{id:'a'}]});
equal((await drive.list(owner)).map(f=>f.id),['a','b']);
env.fetch=async()=>new Response(null,{status:401});await assert.rejects(drive.list(owner),/revoked/);checks++;equal(Boolean(drive.connected(owner)),false);
await drive.connect(owner);env.fetch=async()=>{throw Error('interrupted')};await assert.rejects(drive.upload(owner,'backup','{}'),/interrupted/);checks++;
await drive.disconnect();equal(Boolean(drive.connected(owner)),false);
// Shared quick-backup operation must never upload for the wrong owner or disabled preference.
env.DeviceSession={user:async()=>({id:owner})};
let enabled=false,uploads=0,encodedPassword='',verifiedPassword='';
env.EarnKeepBackup={drivePrefs:()=>({enabled}),snapshot:async()=>({}),encode:async(_,p)=>{encodedPassword=p;return 'fixture-body'},filename:()=>'fixture.json',verify:async(_,__,p)=>{verifiedPassword=p},write:()=>{},setDrivePrefs:()=>{}};
await drive.connect(owner);
await assert.rejects(drive.backup(owner,'',()=>{},true),/disabled/);checks++;
enabled=true;env.DeviceSession.user=async()=>({id:'other'});
await assert.rejects(drive.backup(owner,'',()=>{},true),/Account changed/);checks++;
env.DeviceSession.user=async()=>({id:owner});env.fetch=async()=>{uploads++;throw Error('interrupted')};
await assert.rejects(drive.backup(owner,'',()=>{},true),/interrupted/);checks++;equal(uploads,1);
let releaseUpload;const hold=new Promise(r=>{releaseUpload=r});
env.EarnKeepBackup.snapshot=async()=>{await hold;return {}};
env.fetch=async(url,options)=>{if(options?.method==='POST')return new Response('',{headers:{Location:'https://www.googleapis.com/upload/fixture'}});if(options?.method==='PUT')return Response.json({id:'fixture'});return new Response('fixture-body')};
const first=drive.backup(owner,'test-password-123',()=>{},true);
await assert.rejects(drive.backup(owner,'',()=>{},true),/already running/);checks++;
releaseUpload();await first;equal(encodedPassword,'test-password-123');equal(verifiedPassword,'test-password-123');
await drive.disconnect();
run(fs.readFileSync('core/occupations.js','utf8'));
equal(run("['Detention','Layover','TONU'].every(x=>ledgerCategoryOptions('Trucking').includes(x))"),true);
equal(run("ledgerCategoryOptions('Trucking',['Imported custom','Detention']).filter(x=>['Imported custom','Detention'].includes(x))"),['Detention','Imported custom']);
equal(run("ledgerCategoryOptions('Mechanic').includes('TONU')"),false);
equal(run("entryCategoryOptions('Trucking','Income',[{trade:'Trucking',type:'Income',category:'Custom income'},{trade:'Trucking',type:'Expense',category:'Custom expense'},{trade:'Mechanic',type:'Income',category:'Other trade'}]).filter(x=>x.startsWith('Custom')||x==='Other trade')"),['Custom income']);
equal(run("entryCategoryOptions('Trucking','Income',[{trade:'Trucking',type:'Income',category:'Detention'}]).filter(x=>x==='Detention').length"),1);
console.log('PASS '+checks+' V2 assertions. Google transport and consent in this suite are simulated.');
