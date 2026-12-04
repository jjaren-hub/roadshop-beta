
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
 const context=await browser.newContext({viewport:{width:Number(process.env.EARNKEEP_QA_WIDTH||390),height:844},isMobile:!process.env.EARNKEEP_QA_WIDTH,hasTouch:!process.env.EARNKEEP_QA_WIDTH,serviceWorkers:'block'});
 // These detailed editing and billing workflows exercise the saved Full layout.
 await context.addInitScript(()=>{if(!localStorage.getItem('earnkeep-layout-mode'))localStorage.setItem('earnkeep-layout-mode','full')});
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

 const network=new Map();
 await context.route(new URL(root).origin+'/**',async route=>{
   const url=route.request().url();if(route.request().method()!=='GET')throw Error('Unexpected request '+url);
   if(!network.has(url))network.set(url,(async()=>{
     const r=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(25000)});
     const headers=Object.fromEntries(r.headers);delete headers['content-encoding'];delete headers['content-length'];delete headers['transfer-encoding'];
     return {status:r.status,headers,body:Buffer.from(await r.arrayBuffer())};
   })());
   await route.fulfill(await network.get(url));
 });
 const page=await context.newPage();
 page.setDefaultTimeout(45000);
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

 await go('trucking.html?tab=fleet');
 async function expand(name){
  const toggle=button('Toggle '+name);
  if(await toggle.count()&&await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
 }
 await expand('Add truck');await label('Truck').fill('Unit 83036');await label('Starting miles').fill('100');await button('Save truck').click();
 await page.getByText('Unit 83036',{exact:true}).last().waitFor({state:'attached'});
 await go('trucking.html?tab=maintenance');
 await expand('Recorded escrow balances');await button('Create escrow account').click();
 await label('Account name').fill('Security escrow');await label('Opening balance ($)').fill('125');await button('Save account').click();
 await expand('Recorded escrow balances');await page.getByText(/Security escrow · \$125.00/).waitFor();
 await button('Create escrow account').click();await label('Account name').fill('Additional carrier escrow');await label('Opening balance ($)').fill('25');await button('Save account').click();
 await expand('Record escrow movement');await label('Escrow account').selectOption({label:'Security escrow'});await label('Movement').selectOption('Transfer');await label('Destination escrow').selectOption({label:'Additional carrier escrow'});await label('Amount ($)').fill('20');
 page.on('dialog',d=>d.accept());await button('Post escrow movement').click();
 await expand('Recorded escrow balances');await page.getByText(/Security escrow · \$105.00/).waitFor();
 await go('trucking.html?tab=settlements');await button('New manual settlement').click();await label('Truck').selectOption('Unit 83036');await label('Carrier').fill('Carrier');await label('Settlement number').fill('S-42');await page.getByLabel(/Statement net payment/).fill('-10');await button('Add settlement line').click();
 await label('Category').fill('Escrow deduction');await label('Accounting classification').selectOption('escrow_out');await label('Settlement escrow account').selectOption({label:'Additional carrier escrow'});await label('Amount ($, positive)').fill('10');await button('Confirm and post to ledger').click();
 await page.getByRole('heading',{name:'Carrier · S-42'}).waitFor();
 await go('workspace.html');const summary=page.locator('summary').filter({hasText:'Escrow accounts'});await summary.click();await page.getByRole('link',{name:/Additional carrier escrow · \$55.00/}).click();
 await page.locator('details[open]').filter({hasText:'Additional carrier escrow'}).getByText(/Escrow deduction/).waitFor({state:'attached'});
 assert.deepEqual(errors,[]);assert.deepEqual(realDataRequests,[]);
 console.log('PASS escrow account creation, opening balances, transfer, settlement mapping, dashboard and account history');
}finally{if(browser)await browser.close();server?.kill()}
