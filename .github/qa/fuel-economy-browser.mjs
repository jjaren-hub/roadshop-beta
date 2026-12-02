import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const root=process.env.EARNKEEP_TEST_URL||'http://127.0.0.1:18752/';
const server=process.env.EARNKEEP_TEST_URL?null:spawn('python3',['-m','http.server','18752','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 if(server)for(let i=0;i<40;i++){
  try{if((await fetch(root)).ok)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 const proxy=process.env.EARNKEEP_TEST_PROXY;
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 // These detailed editing and billing workflows exercise the saved Full layout.
 await context.addInitScript(()=>localStorage.setItem('earnkeep-layout-mode','full'));
 const owner=randomUUID();
 const user={id:owner,email:'fuel-hotfix@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},identities:[],created_at:'2026-01-01T00:00:00Z'};
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const session={access_token:encode({alg:'HS256'})+'.'+encode({sub:owner,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})+'.fixture',refresh_token:'fixture-only',expires_in:3600,token_type:'bearer',user};
 const realDataRequests=[];
 // Serve the actual application assets. Keep this fixture's sign-in and all
 // network access to Supabase isolated at the browser context boundary.
 await context.route('https://*.supabase.co/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  let status=200,body;
  if(path.endsWith('/token'))body=session;
  else if(path.endsWith('/user'))body=user;
  else if(path.endsWith('/logout'))body={};
  else if(path.endsWith('/roadshop-commercial')){
   const action=request.postDataJSON().action;
   body=action==='status'?{
    enforcement:false,occupations:['truck','mechanic','general','other'],flags:{reports:true,offline:true},
    plans:[{code:'basic',name:'Basic',amount_cents:499,interval:'month',capabilities:{workspaces:1}}],
    trialDays:7,checkoutEnabled:false,subscription:{status:'none'}
   }:{ok:true};
  }else{realDataRequests.push(path);status=403;body={message:'Fixture data is local'};}
  return route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
 });
 const page=await context.newPage();
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
 const label=(name,scope=page)=>scope.getByLabel(name,{exact:true});
 const text=value=>page.getByText(value,{exact:true}).waitFor();
 const go=path=>page.goto(new URL(path,root).href);
 const ledger=()=>page.evaluate(async owner=>(await LocalBooks.list(owner))[0].books['roadshop-ledger-v1'],owner);
 await go('account.html');
 await page.locator('#email').fill(user.email);
 await page.locator('#password').fill('fictional-test-only');
 await page.locator('button[value=login]').click();
 await page.locator('#local-disclosure-check').check();
 await page.locator('#local-disclosure-accept').click();
 await page.locator('#start-setup').click();
 await label('Occupation').selectOption({label:'Truck driver'});
 await label('Type of business').selectOption({label:'Lease-purchase operator'});
 await label('Business name').fill('Fuel Economy QA Fixture');
 await button('Continue').click();
 await button('Continue').click();
 await button('Continue').click();
 await button('Open dashboard').click();
 await page.getByRole('heading',{name:'Fuel Economy QA Fixture',exact:true}).waitFor();
 const today=await page.evaluate(()=>Q.today());
 const dateBefore=days=>new Date(Date.parse(today)-days*86400000).toISOString().slice(0,10);
 const [open,partialDay,end]=[dateBefore(12),dateBefore(4),today];
 await go('trucking.html?tab=fleet');
 for(const [name,starting] of [['Quarter tank QA','500000'],['Empty tank QA','99990'],['Full tank QA','70000']]){
  await label('Truck').fill(name);
  await label('Starting miles').fill(starting);
  await button('Save truck').click();
  await page.getByRole('heading',{name,exact:true}).waitFor();
 }
 async function addFuel({truck,date,location,odometer='',diesel='',def='',dieselFull=false,defFull=false,expected={},invalid=false}){
  await go('finance.html?tab=ledger&add=fuel');
  const dialog=page.getByRole('dialog',{name:'Add Fuel',exact:true});
  await dialog.waitFor();
  assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth&&document.documentElement.scrollWidth<=innerWidth));
  assert(await label('Diesel filled to full?',dialog).evaluate(e=>e.closest('label').getBoundingClientRect().height>=44));
  assert(!(await label('Diesel filled to full?',dialog).isChecked()));
  assert(!(await label('DEF filled to full?',dialog).isChecked()));
  await label('Truck',dialog).selectOption({label:truck});
  for(const [field,value] of [['Date',date],['Location',location],['Truck odometer',odometer],['Diesel gallons',diesel],['Diesel price ($/gal)',diesel?'4':''],['DEF gallons',def],['DEF price ($/gal)',def?'3':'']]){
   await label(field,dialog).fill(value);
  }
  if(dieselFull)await label('Diesel filled to full?',dialog).check();
  if(defFull)await label('DEF filled to full?',dialog).check();
  for(const [fuel,value] of Object.entries(expected))assert.equal(await label(fuel+' MPG',dialog).inputValue(),value);
  await button('Save fuel purchase',dialog).click();
  if(invalid){
   await dialog.getByText('Enter a valid whole truck odometer reading or leave it blank.',{exact:true}).waitFor();
   await label('Truck odometer',dialog).fill('');
   await button('Save fuel purchase',dialog).click();
  }
  await dialog.waitFor({state:'detached'});
 }
 await addFuel({truck:'Quarter tank QA',date:open,location:'A opening',odometer:'500050',diesel:'150',dieselFull:true,def:'5',expected:{Diesel:'Insufficient data',DEF:'Awaiting baseline'}});
 await addFuel({truck:'Quarter tank QA',date:partialDay,location:'DEF opening',odometer:'500350',def:'7',defFull:true,expected:{DEF:'Insufficient data'}});
 await addFuel({truck:'Quarter tank QA',date:end,location:'A close',odometer:'501250',diesel:'160',dieselFull:true,expected:{Diesel:'7.50 MPG'}});
 await addFuel({truck:'Quarter tank QA',date:end,location:'DEF close (recorded out of order)',odometer:'500950',def:'6',defFull:true,expected:{DEF:'100.00 MPG'}});
 await addFuel({truck:'Empty tank QA',date:open,location:'B opening',odometer:'100000',diesel:'110',dieselFull:true});
 await addFuel({truck:'Empty tank QA',date:partialDay,location:'B partial two (recorded first)',odometer:'100500',diesel:'40'});
 await addFuel({truck:'Empty tank QA',date:partialDay,location:'B partial one',odometer:'100300',diesel:'50'});
 await addFuel({truck:'Empty tank QA',date:end,location:'B close',odometer:'100900',diesel:'60',dieselFull:true,expected:{Diesel:'6.00 MPG'}});
 await addFuel({truck:'Full tank QA',date:end,location:'Full tank truck, unconfirmed fill',odometer:'70050',diesel:'10',expected:{Diesel:'Awaiting baseline'}});
 await addFuel({truck:'Full tank QA',date:end,location:'Full tank truck, missing odometer',odometer:'-1',diesel:'12',invalid:true});
 const saved=await ledger();
 assert.equal(saved.length,11);
 assert.equal(saved.filter(r=>r.fuel.filledToFull).length,6);
 assert.equal(saved.reduce((sum,r)=>sum+r.cents,0),242200);
 await go('trucking.html');
 await label('From').fill(end);await label('Through').fill(end);await button('Apply date range').click();
 await text('Average diesel MPG: 6.77 MPG');
 await text('Average DEF MPG: 100.00 MPG');
 await label('Filter by truck').selectOption({label:'Quarter tank QA'});
 await text('Average diesel MPG: 7.50 MPG');
 await label('Filter by truck').selectOption({label:'Empty tank QA'});
 await text('Average diesel MPG: 6.00 MPG');
 await label('Filter by truck').selectOption({label:'Full tank QA'});
 await text('Average diesel MPG: Awaiting baseline');
 await go('workspace.html');
 const fleet=page.locator('[data-card-id="fleet-fuel-economy"]');
 await fleet.getByText('6.77 MPG',{exact:false}).waitFor();
 await go('reports.html');
 await text('Fuel economy: 6.77 MPG');
 console.log('PASS mobile fuel form and results in fleet, truck and reports (7.50 and 6.00 MPG)');

 await go('finance.html?tab=ledger');
 await button('Clear all filters').click();
 assert.match(await page.getByText(/Filtered totals/).textContent(),/11 transactions.*Expenses \$2,422\.00/);
 const pendingDownload=page.waitForEvent('download');
 await button('Export complete ledger CSV').click();
 const download=await pendingDownload;
 const csv=await readFile(await download.path(),'utf8');
 assert.equal(csv.split('\n').length,saved.length+1);
 assert.equal(csv.split('\n')[0],'id,date,trade,classification,category,amount,party,method,ref,note,vehicle,equipment,settlement,job,source,externalId,sign,billKey,reversalOf,splits');
 for(const row of saved)assert(csv.includes('"'+row.id+'","'+row.date+'","Trucking","expense","'+row.category+'","'+(row.cents/100).toFixed(2)+'"'));
 assert.equal(await page.evaluate(()=>Finance.total(JSON.parse(BookStore.getItem('roadshop-ledger-v1'))).expense),242200);
 console.log('PASS all 11 expenses in ledger totals and unchanged CSV schema, amounts and row count');

 const partialCard=page.locator('.ledger-tap-card').filter({hasText:'B partial one'});
 await partialCard.locator('.transaction-detail > summary').click();
 await button('Edit fuel purchase',partialCard).click();
 const edit=page.getByRole('dialog',{name:'Edit fuel purchase',exact:true});
 await label('Diesel gallons',edit).fill('60');
 await button('Save fuel changes',edit).click();
 await edit.waitFor({state:'detached'});
 const closingCard=page.locator('.ledger-tap-card').filter({hasText:'B close'});
 await closingCard.locator('.transaction-detail > summary').click();
 await closingCard.getByText(/5\.63 MPG/).waitFor();
 const corrected=page.locator('.ledger-tap-card').filter({hasText:'B partial one'});
 page.once('dialog',dialog=>dialog.accept());
 await corrected.locator('.transaction-detail > summary').click();
 await button('Delete entry',corrected).click();
 await closingCard.locator('.transaction-detail > summary').click();
 await closingCard.getByText(/9\.00 MPG/).waitFor();
 const final=await ledger();
 const originalPartial=saved.find(r=>r.party==='B partial one');
 assert.deepEqual(final,saved.filter(r=>r.id!==originalPartial.id));
 assert.deepEqual(errors,[]);
 assert.deepEqual(realDataRequests,[]);
 console.log('PASS edit and delete recalculate the closing fill; all other fixture rows remain byte-identical');
 await context.close();
}finally{
 await browser?.close();
 server?.kill();
}
