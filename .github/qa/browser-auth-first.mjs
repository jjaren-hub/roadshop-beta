import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {createHash} from 'node:crypto';import {chromium} from 'playwright-core';
const root=process.env.EARNKEEP_TEST_URL||'http://127.0.0.1:18749/',server=process.env.EARNKEEP_TEST_URL?null:spawn('python3',['-m','http.server','18749','--bind','127.0.0.1'],{stdio:'ignore'});let browser;
try{
if(server)for(let i=0;i<40;i++){try{if((await fetch(root)).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
const proxy=process.env.EARNKEEP_TEST_PROXY;
browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox'],...(proxy?{proxy:{server:proxy}}:{})});
const uid='11111111-1111-4111-8111-111111111111',wid='22222222-2222-4222-8222-222222222222',user={id:uid,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},identities:[],created_at:'2026-01-01T00:00:00Z'};
const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),token=enc({alg:'HS256'})+'.'+enc({sub:uid,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})+'.fixture',session={access_token:token,refresh_token:'fixture-only',expires_in:3600,token_type:'bearer',user};
for(const [job,label,sub,trade] of [['truck','Truck driver','Lease-purchase operator','Trucking'],['mechanic','Mechanic','Mobile mechanic','Mechanic'],['mechanic','Mechanic','Repair shop','Mechanic'],['general','General independent contractor','','General contractor'],['other','Other self-employed business','','Other business']]){
 const ctx=await browser.newContext({viewport:sub==='Repair shop'||job==='other'?{width:1280,height:820}:{width:390,height:844},colorScheme:sub==='Repair shop'||job==='general'?'dark':'light',serviceWorkers:'block'});let signed=false,expectedChallenge=null,pkceExchanges=0;const errors=[];
 await ctx.route('https://*.supabase.co/**',r=>r.abort());
 await ctx.route('**/cloud/config.js',r=>r.fulfill({contentType:'application/javascript',body:"window.roadshopCloud={url:'https://fixture.supabase.co',key:'sb_publishable_fixture'}"}));
 await ctx.route('https://fixture.supabase.co/**',async r=>{const req=r.request(),url=new URL(req.url()),method=req.method();let result={},status=200;const raw=req.postData();const data=raw?JSON.parse(raw):{};const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 if(method==='OPTIONS')return r.fulfill({status:204,headers});
 if(url.pathname.endsWith('/signup'))result=user;
 else if(url.pathname.endsWith('/token')){if(url.searchParams.get('grant_type')==='pkce'){assert.equal(data.auth_code,'fictional-oauth-code');assert.equal(createHash('sha256').update(data.code_verifier).digest('base64url'),expectedChallenge);pkceExchanges++}signed=true;result=session}
 else if(url.pathname.endsWith('/user')){result=signed?user:{message:'Not signed in'};status=signed?200:401}
 else if(url.pathname.endsWith('/logout')){signed=false;result={}}
 else if(url.pathname.endsWith('/roadshop-commercial'))result=data.action==='status'?{enforcement:false,occupations:['truck','mechanic','general','other'],flags:{scanner:false,reports:true,offline:true},isAdmin:false,plans:[{code:'basic',name:'Basic',amount_cents:499},{code:'pro',name:'Pro',amount_cents:999}].map(p=>({...p,interval:'month',capabilities:{workspaces:1,ocr_pages:0,ai_questions:0}})),trialDays:7,trialEligible:true,checkoutEnabled:false,subscription:{status:'none'}}:data.action==='history'?{invoices:[],more:false}:{ok:true};
 else if(url.pathname.endsWith('/workspaces')||url.pathname.endsWith('/roadshop-document-scan')){errors.push('Forbidden financial network request '+url.pathname);status=403;result={message:'Financial data must stay on this device'}}
 await r.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(result)})});
 const page=await ctx.newPage();page.setDefaultTimeout(10000);
 let offlineFixture=false;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{
  if(msg.type()==='error'&&!msg.text().startsWith('Failed to load resource:'))errors.push(msg.text());
 });
 page.on('response',res=>{
  if(res.url().startsWith(root)&&res.status()>=400)errors.push('App response '+res.status()+' '+new URL(res.url()).pathname);
 });
 page.on('requestfailed',req=>{
  const reason=req.failure()?.errorText;
  if(!offlineFixture&&req.url().startsWith(root)&&reason!=='net::ERR_ABORTED')errors.push('App request failed '+reason+' '+new URL(req.url()).pathname);
 });
 const localSpaces=()=>page.evaluate(owner=>LocalBooks.list(owner),uid);
  async function dashboardNav(){
    await page.locator('#ek-side-panel').waitFor({state:'attached'});const menu=page.locator('.ek-side-toggle');if(await menu.isVisible()&&await menu.getAttribute('aria-expanded')==='false')await menu.click();
    await page.locator('#ek-side-panel').getByRole('link',{name:'Dashboard',exact:true}).click();
  }
  async function section(name){
    const selector=page.locator('.ek-section-select');await selector.waitFor();
    await selector.selectOption({label:name});
    await page.waitForFunction(n=>document.querySelector('.ek-section-select option:checked')?.textContent==='Section: '+n,name);
  }
 await page.goto(root);await page.getByRole('heading',{name:'Know your numbers. Own your success.'}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.locator('script[src*="cloud/"]').count(),0);const getStarted=page.getByRole('link',{name:'Get started'}).first();const subscriptionEntry=(await getStarted.getAttribute('href'))==='subscribe.html';await getStarted.click();if(subscriptionEntry)await page.getByRole('link',{name:'Create account',exact:true}).click();await page.getByRole('heading',{name:'Create your EarnKeep account'}).waitFor();await page.locator('#guest').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(16, 22, 23)');await page.evaluate(()=>RoadTheme.set('light'));assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(16, 22, 23)');assert.equal(await page.evaluate(()=>RoadTheme.get()),'light');await page.reload();await page.locator('#guest').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'dark');assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('button[value=signup]')).backgroundColor),'rgb(192, 233, 120)');
 assert.equal(await page.locator('html').getAttribute('data-layout-mode'),'simple');
 // The detailed workflow suite also covers customers with an explicit Full preference.
 await page.evaluate(()=>localStorage.setItem('earnkeep-layout-mode','full'));
 await page.goto(root+'finance.html');await page.waitForURL(url=>/\/account(?:\.html)?$/.test(url.pathname));await page.locator('#guest').waitFor();
 await page.locator('#email').fill(user.email);await page.locator('#password').fill('fictional-password');if(job==='other'){
   const expectedCallback=new URL(new URL(root).origin==='https://earnkeep.app'?'account':'account.html',root).href;
   const canonicalCallback=new URL('account',root).href;
   if(expectedCallback!==canonicalCallback)await ctx.route(url=>url.origin===new URL(root).origin&&url.pathname===new URL(canonicalCallback).pathname,async route=>{const response=await ctx.request.get(root+'account.html');await route.fulfill({response})});
   const completeOAuth=async callback=>{
     const count=pkceExchanges,oauth=page.waitForRequest(r=>new URL(r.url()).hostname==='fixture.supabase.co'&&new URL(r.url()).pathname.endsWith('/authorize'));
     await page.locator('#google').click();const oauthRequest=await oauth;const params=new URL(oauthRequest.url()).searchParams;assert.equal(params.get('redirect_to'),expectedCallback);expectedChallenge=params.get('code_challenge');assert(expectedChallenge);
     await page.waitForURL(url=>url.hostname==='fixture.supabase.co');await page.goto(callback+'?code=fictional-oauth-code');
     await page.locator('#local-disclosure').waitFor();await page.waitForFunction(()=>!new URL(location.href).searchParams.has('code'));assert.equal(pkceExchanges,count+1);
     assert.equal(await page.evaluate(async()=> (await cloudClient.auth.getSession()).data.session?.user.id),uid);
   };
   await completeOAuth(expectedCallback);
   await page.evaluate(async()=>{const r=await cloudClient.auth.signOut({scope:'local'});if(r.error)throw r.error});
   await page.goto(root+'account.html');await page.locator('#guest').waitFor();await page.locator('#email').fill(user.email);await page.locator('#password').fill('fictional-password');
   await page.locator('button[value=signup]').click();await page.getByText('Check your email for the verification link.').waitFor();await page.getByText('Need help signing in?').click();
   for(const [id,path] of [['reset','recover'],['resend','resend']]){const response=page.waitForResponse(r=>r.url().includes('/auth/v1/'+path)&&r.request().method()==='POST');await page.locator('#'+id).click();const result=await response;assert.equal(result.status(),200);assert.equal(new URL(result.request().url()).searchParams.get('redirect_to'),expectedCallback+(id==='reset'?'?flow=recovery':''));await page.getByText('Check your email for the requested link.').waitFor();}
   await page.locator('#password').fill('fictional-password');await completeOAuth(canonicalCallback);console.log('PASS Google-style PKCE callback exchange, verifier, session and canonical URL');
 }
 if(job!=='other')await page.locator('button[value=login]').click();await page.locator('#local-disclosure').waitFor();await page.locator('#local-disclosure-check').check();await page.locator('#local-disclosure-accept').click();await page.locator('#start-setup').click();
 await page.getByLabel('Occupation',{exact:true}).selectOption(label);if(sub)await page.getByLabel('Type of business',{exact:true}).selectOption(sub);await page.getByLabel('Business name',{exact:true}).fill('Fixture '+trade);
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('heading',{name:'Recurring bills',exact:true}).waitFor();await page.reload();await page.getByRole('heading',{name:'Recurring bills',exact:true}).waitFor();await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('heading',{name:'Operating costs',exact:true}).waitFor();if(job==='mechanic')await page.getByLabel('Shop supply charge ($/job)',{exact:true}).fill('12.50');await page.getByRole('button',{name:'Continue',exact:true}).click();
 const dieselResponse=job==='truck'?page.waitForResponse(r=>r.url()===new URL('data/eia-diesel.json',root).href):null;
 await page.getByRole('button',{name:job==='mechanic'?'Open ledger':'Open dashboard',exact:true}).click();
 if(dieselResponse){
  const response=await dieselResponse;
  assert.equal(response.status(),200);
  const observation=await response.json();
  assert.equal(observation.series,'EMD_EPD2D_PTE_NUS_DPG');
  const widget=page.locator('[data-card-id=eia-diesel]');
  await widget.getByText('USD '+observation.price.toFixed(3)+' / gal',{exact:true}).waitFor();
  await widget.getByText(new RegExp('^Week of '+observation.week)).waitFor();
  assert.equal(await widget.getByText(/Refresh unavailable/).count(),0);
 }
 if(job==='mechanic'){await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();await dashboardNav();}
 await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),'light');assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(244, 246, 242)');await page.evaluate(()=>RoadTheme.set('dark'));assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(16, 22, 23)');assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].job,job);assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].complete,true);
 await page.getByText('Quick shortcuts',{exact:true}).click();
  const shortcut=await page.locator('#content .dashboard-nav a[data-tool=finance]').first().evaluate(a=>({height:a.getBoundingClientRect().height,bg:getComputedStyle(a).backgroundColor,fg:getComputedStyle(a).color}));assert(shortcut.height>=38&&shortcut.height<=48);assert.equal(shortcut.bg,'rgb(192, 233, 120)');assert.equal(shortcut.fg,'rgb(21, 32, 12)');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal((await page.getByRole('link',{name:'Trucking tools',exact:true}).count())>0,job==='truck');assert.equal((await page.getByRole('link',{name:'Mechanic tools',exact:true}).count())>0,job==='mechanic');
 async function businessSettings(){
   const menu=page.locator('.ek-side-toggle');await page.locator('#ek-side-panel').waitFor({state:'attached'});
   if(!await page.locator('#ek-side-panel a[href="workspace.html?settings=1"]').count()){await page.getByRole('button',{name:'Business settings',exact:true}).click();return}
   if(await menu.isVisible() && await menu.getAttribute('aria-expanded')==='false')await menu.click();
   const link=page.getByRole('link',{name:'Current business settings',exact:true});
   assert.equal(await page.locator('#ek-side-group-business a[href*="settings="]').count(),0);
    assert.equal(await page.locator('#ek-side-group-settings a[href="workspace.html?settings=dashboard"]').count(),1);
    assert.equal(await page.locator('#ek-side-group-settings a[href="workspace.html?settings=1"]').count(),1);
    if(!await link.isVisible())await page.getByRole('button',{name:'Settings',exact:true}).click();
   await link.click();
 }
 // Opening settings must not hijack a later plain Dashboard link.
 await businessSettings();
 await page.getByRole('heading',{name:'Business profile',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>state.step),1);
 await page.getByRole('link',{name:'Open ledger',exact:true}).click();
 await dashboardNav();
 await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();
 await businessSettings();
 await page.getByRole('heading',{name:'Business profile',exact:true}).waitFor();
 await page.getByRole('button',{name:'Return to dashboard',exact:true}).click();
 await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();
 await page.reload();await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();
 if(job==='truck'){
   const guide=page.getByText('First-time setup',{exact:true});
   await guide.waitFor();
   await page.getByRole('button',{name:'Resume later'}).click();await page.waitForFunction(()=>!document.querySelector('#first-time-guide').open);await page.reload();await guide.click();
   await page.getByRole('button',{name:'Dismiss guide'}).click();await guide.waitFor({state:'detached'});
   await page.reload();await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();assert.equal(await guide.count(),0);
   if(process.env.EARNKEEP_SCREENSHOT_DIR)await page.screenshot({path:process.env.EARNKEEP_SCREENSHOT_DIR+'/dashboard.png'});
 }
 if(job==='truck'){
   const booksBefore=JSON.stringify((await localSpaces())[0].books);
   await page.evaluate(()=>localStorage.removeItem('earnkeep-layout-mode'));
   await page.goto(root+'workspace.html?tools=1');
   await page.locator('#content').getByRole('link',{name:'App settings',exact:true}).click();
   const layout=page.getByLabel('App layout',{exact:true});
   assert.equal(await layout.inputValue(),'simple');
   await page.goto(root+'workspace.html?home=1');await page.locator('.widget-grid .disclosure-closed').first().waitFor();
   assert.equal(await page.locator('html').getAttribute('data-layout-mode'),'simple');
   const collapsed=page.locator('.widget-grid .disclosure-closed .disclosure-toggle').first();
   const name=await collapsed.getAttribute('aria-label');await collapsed.click();
   assert.equal(await page.getByRole('button',{name,exact:true}).getAttribute('aria-expanded'),'true');
   await page.reload();await page.getByRole('button',{name,exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name,exact:true}).getAttribute('aria-expanded'),'true');
   await page.goto(root+'trucking.html');await page.locator('#truck-controls .ek-section-select').waitFor();
   assert.equal(await page.locator('html').getAttribute('data-layout-mode'),'simple');
   await page.goto(root+'ledger.html?ledger&settings=1');assert.equal(await layout.inputValue(),'simple');
   await layout.selectOption('full');await page.goto(root+'workspace.html?home=1');await page.locator('.widget-grid').waitFor();
   assert.equal(await page.locator('html').getAttribute('data-layout-mode'),'full');
   assert.equal(JSON.stringify((await localSpaces())[0].books),booksBefore);
   console.log('PASS layout switch, reload, module navigation, card expansion and unchanged business books');
 }
 const businessNav=page.getByRole('navigation',{name:'Business navigation'});
 assert.deepEqual(await businessNav.locator('a,button').allTextContents(),['Home','Ledger','Quick Add','Reports','Edit']);
 await page.goto(root+'workspace.html?settings=dashboard');
 if(job==='truck'){
   const wide=page.getByLabel('Wide',{exact:true}).first();await wide.check();await page.evaluate(()=>window.flushWorkspaceDraft());await page.reload();assert(await wide.isChecked());
   const previousWidthControl=await wide.elementHandle();
   await page.getByRole('button',{name:'Reset dashboard layout'}).click();
   await previousWidthControl.waitForElementState('hidden');
   assert.equal(await wide.isChecked(),false);
 }
 await businessNav.getByRole('link',{name:'Edit',exact:true}).click();
 await page.getByRole('link',{name:'All tools and settings',exact:true}).waitFor();
 await page.getByRole('heading',{name:'Customize your navigation'}).waitFor();
 const pins=job==='truck'?['Ledger','Add load','Add Fuel','Add expense']:['Ledger','Quotes','',''];
 const checklist=page.locator('.shortcut-checklist');
 while(await checklist.locator('input:checked').count())await checklist.locator('input:checked').first().uncheck();
 for(const pin of pins.filter(Boolean))await checklist.getByRole('checkbox',{name:pin,exact:true}).check();
 assert.deepEqual(await page.locator('.shortcut-preview > span').allTextContents(),[...pins.filter(Boolean),'Edit']);
 await page.getByRole('button',{name:'Save shortcuts',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('nav.business-tabs')?.firstElementChild?.textContent==='Ledger');
 // Root/app launch is occupation-aware; only completed mechanic workspaces get permanent tabs.
 await page.goto(root+'ledger.html');
 if(job==='mechanic'){
   await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();
   const tabs=page.getByRole('navigation',{name:'Business navigation'});
   assert.equal(await tabs.locator('button, a').count(),3);
   const menu=page.locator('.ek-side-toggle');if(await menu.isVisible())await menu.click();
   const settingsLink=page.getByRole('link',{name:'App settings',exact:true});if(!await settingsLink.isVisible())await page.getByRole('button',{name:'Settings',exact:true}).click();
   await settingsLink.click();await page.getByRole('heading',{name:'Settings & backup',exact:true}).waitFor();await tabs.getByRole('button',{name:'Ledger',exact:true}).click();
   await tabs.getByRole('link',{name:'Quotes',exact:true}).click();await page.getByRole('heading',{name:'Mechanic quotes',exact:true}).waitFor();assert.equal(await tabs.getByRole('link',{name:'Quotes',exact:true}).getAttribute('aria-current'),'page');
   for(const route of ['workspace.html','mechanic.html','finance.html','reports.html','insights.html','tax-planning.html']){
     await page.goto(root+route);await tabs.waitFor();assert.equal(await tabs.locator('a').count(),3);assert.equal(await tabs.getByRole('link',{name:'Ledger',exact:true}).getAttribute('href'),'ledger.html?ledger');assert.equal(await tabs.getByRole('link',{name:'Quotes',exact:true}).getAttribute('href'),'quotes.html');
   }
   await tabs.getByRole('link',{name:'Ledger',exact:true}).click();await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();
 }else{await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();const tabs=page.getByRole('navigation',{name:'Business navigation'});await tabs.waitFor();
   if(job==='truck'){
     assert.equal(await tabs.getByRole('link',{name:'Quotes',exact:true}).count(),0);
     assert.deepEqual(await tabs.locator('a, button').allTextContents(),['Ledger','Add load','Add Fuel','Add expense','Edit']);
     await tabs.getByRole('link',{name:'Add load',exact:true}).click();
     await page.getByRole('heading',{name:'Add load',exact:true}).waitFor();
     await page.locator('#truck-editor').getByRole('button',{name:'Add your first truck',exact:true}).waitFor();
     await tabs.getByRole('link',{name:'Add Fuel',exact:true}).click();
     await page.getByRole('dialog',{name:'Add Fuel',exact:true}).waitFor();
     await page.getByText('Add a truck before recording fuel.',{exact:true}).waitFor();
     await page.getByRole('button',{name:'Cancel',exact:true}).click();
     await tabs.getByRole('link',{name:'Add expense',exact:true}).click();
     await page.getByRole('dialog',{name:'Add expense',exact:true}).waitFor();
     assert.equal(await page.getByLabel('Category (custom allowed)',{exact:true}).inputValue(),'');
     assert.equal(await page.getByLabel('Accounting classification',{exact:true}).inputValue(),'expense');
     await page.getByRole('button',{name:'Cancel',exact:true}).click();
     await tabs.getByRole('link',{name:'Ledger',exact:true}).click();
     await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();
     await tabs.waitFor();
     assert.deepEqual(await tabs.locator('a, button').allTextContents(),['Ledger','Add load','Add Fuel','Add expense','Edit']);
     await page.goto(root+'workspace.html?home=1');await page.getByText('All tools & shortcuts',{exact:true}).click();await page.getByRole('link',{name:'Quotes (optional)',exact:true}).click();
   }else await tabs.getByRole('link',{name:'Quotes',exact:true}).click();
   await page.getByRole('heading',{name:'Quotes',exact:true}).waitFor();assert.equal(await page.locator('#detailedOrder').isVisible(),false);
 }
 await page.goto(root+'finance.html?tab=bills');await page.getByRole('button',{name:'Add recurring bill'}).waitFor();
 await section('Transactions');
 for(const [category,amount] of [['Fixture supplies','40.50'],['Fixture rent','100']]){
   await page.getByRole('button',{name:'Add transaction'}).click();
   await page.getByLabel('Category (custom allowed)').fill(category);await page.getByLabel('Amount ($)',{exact:true}).fill(amount);
   await page.getByRole('button',{name:'Save confirmed transaction'}).click();await page.getByRole('heading',{name:new RegExp(category)}).waitFor();
 }
 const search=page.getByLabel('Search',{exact:true});await search.fill('supplies');await search.press('Tab');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export filtered CSV'}).click();
 const stream=await (await download).createReadStream();let csv='';for await(const part of stream)csv+=part;
 assert(csv.includes('Fixture supplies'));assert(!csv.includes('Fixture rent'));
 await page.locator('.ledger-tap-card').filter({hasText:'Fixture supplies'}).locator('.transaction-detail > summary').click();
 const edit=page.getByRole('button',{name:'Edit',exact:true});await edit.click();
 await page.getByLabel('Amount ($)',{exact:true}).fill('42.50');await page.getByRole('button',{name:'Save confirmed transaction'}).click();
 await page.getByRole('heading',{name:'Fixture supplies · $42.50'}).waitFor();await page.getByRole('button',{name:'Fixture supplies · $42.50',exact:true}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('dialog').getByRole('button',{name:'Delete entry',exact:true}).click();
 await page.getByRole('heading',{name:'Fixture supplies · $42.50',exact:true}).waitFor({state:'detached'});assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.category==='Fixture supplies').length,0);
 // Classic ledger editor: create, tap, change, save and delete a standalone entry.
 await page.goto(root+'?ledger');
 await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();
 const short=page.locator('#inline-entry');
 assert(await short.isVisible());assert.equal(await page.locator('#ledger-report').evaluate(n=>n.open),false);
 await short.getByLabel('Description').fill('Fixture inline expense');
 await short.getByLabel('Type',{exact:true}).selectOption('Expense');
 await short.getByLabel('Amount ($)').fill('12.34');
 await short.getByRole('button',{name:'Add transaction'}).click();
 const inlineRow=page.locator('#rows button').filter({hasText:'Fixture inline expense'});
 await inlineRow.waitFor();await page.reload();await inlineRow.waitFor();
 if(job==='truck'&&process.env.EARNKEEP_LEDGER_SCREENSHOT)await page.screenshot({path:process.env.EARNKEEP_LEDGER_SCREENSHOT});
 await page.locator('#ledger-report > summary').click();assert(await page.locator('#net').isVisible());
 await inlineRow.click();assert.equal(await page.locator('#amount').inputValue(),'12.34');
 await page.locator('#remove').click();await page.locator('#accept').click();await inlineRow.waitFor({state:'detached'});
 await page.locator('#add').click();
 await page.locator('#category').selectOption('');await page.locator('#custom-category').fill('Fixture custom income');await page.locator('#amount').fill('1.11');await page.locator('#saveEntry').click();await page.locator('#editor').waitFor({state:'hidden'});
 await page.locator('#add').click();assert(await page.locator('#category option').allTextContents().then(x=>x.includes('Fixture custom income')));await page.locator('#close').click();
 await page.locator('#rows button').filter({hasText:'Fixture custom income'}).click();assert.equal(await page.locator('#category').inputValue(),'Fixture custom income');await page.locator('#remove').click();await page.locator('#accept').click();await page.locator('#editor').waitFor({state:'hidden'});
 await page.locator('#add').click();const category=await page.locator('#category').inputValue();await page.locator('#amount').fill('1.23');await page.locator('#saveEntry').click();await page.locator('#editor').waitFor({state:'hidden'});const line=page.locator('#rows button').filter({hasText:'$1.23'});await line.click();assert.equal(await page.locator('#category').inputValue(),category);await page.locator('#amount').fill('2.34');await page.locator('#saveEntry').click();await page.locator('#editor').waitFor({state:'hidden'});await page.locator('#rows button').filter({hasText:'$2.34'}).click();await page.locator('#remove').click();await page.locator('#accept').click();await page.locator('#editor').waitFor({state:'hidden'});assert.equal(await page.locator('#rows button').filter({hasText:'$2.34'}).count(),0);
 await page.goto(root+'reports.html');await page.getByRole('cell',{name:'$100.00',exact:true}).first().waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const button=name=>page.getByRole('button',{name,exact:true});
 async function checkQuoteActions(expected){const group=page.getByRole('group',{name:'Add quote charges',exact:true});await group.waitFor();const original=page.viewportSize();for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});const g=await group.evaluate(n=>{const b=n.getBoundingClientRect();return {display:getComputedStyle(n).display,columns:getComputedStyle(n).gridTemplateColumns.split(' ').length,width:b.width,left:b.left,right:b.right,items:[...n.querySelectorAll('button:not([hidden])')].map(x=>{const r=x.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top}})}});assert.equal(g.display,'grid');assert.equal(g.columns,2);assert.equal(g.items.length,expected);assert(g.items.every(x=>x.height>=44&&x.left>=g.left-1&&x.right<=g.right+1));assert(Math.abs(g.items[0].width-g.items[1].width)<1);assert(Math.abs(g.items[0].top-g.items[1].top)<1);if(expected===5){assert(Math.abs(g.items[2].width-g.items[3].width)<1);assert(Math.abs(g.items[2].top-g.items[3].top)<1);assert(Math.abs(g.items[4].width-g.width)<1);assert(g.items[4].top>g.items[3].top)}}await page.setViewportSize(original)}
  async function checkNav(selector){const n=page.locator(selector).first();const select=page.locator('.ek-section-select');await select.waitFor();assert.equal(await n.isVisible(),false);assert(await select.evaluate(x=>x.getBoundingClientRect().height>=44&&document.documentElement.scrollWidth<=innerWidth));assert.equal(await select.locator('option').count(),1+await n.locator('button').count());assert.equal(await select.locator('option:checked').textContent(),'Section: '+await n.locator('button[aria-current=page],button[aria-pressed=true]').textContent());}
 if(job==='truck'){
   await page.goto(root+'backup.html');await page.getByText('Last verified external backup: Never',{exact:true}).waitFor();
   const pw='fictional encrypted backup password';
   await page.getByLabel('Backup password (optional, 12+ characters)',{exact:true}).fill(pw);
   await page.getByLabel('Repeat backup password',{exact:true}).fill(pw);
   const downloading=page.waitForEvent('download');await button('Download complete backup').click();
   const stream=await (await downloading).createReadStream();let backup='';for await(const chunk of stream)backup+=chunk;
   const envelope=JSON.parse(backup);assert.equal(envelope.encrypted,true);assert(!backup.includes('Fixture supplies'));
   await page.getByText('Download requested.',{exact:false}).waitFor();
   await page.getByText('Last verified external backup: Never',{exact:true}).waitFor();
   const results=await page.evaluate(async ({uid,pw,backup})=>{
     const B=EarnKeepBackup,decoded=await B.decode(backup,uid,pw),original=await LocalBooks.list(uid);let wrong=false,other=false,tampered=false,duplicate=false;
     try{await B.decode(backup,uid,'wrong password 123')}catch{wrong=true}
     try{await B.decode(backup,'another-account',pw)}catch{other=true}
     const raw=JSON.parse(await B.encode(decoded.payload));raw.payload=raw.payload.replace('Fixture','Altered');
     try{await B.decode(JSON.stringify(raw),uid)}catch{tampered=true}
     try{await LocalBooks.restore(uid,[{...original[0],id:'different-business-id'}])}catch{duplicate=true}
     return {wrong,other,tampered,duplicate,same:JSON.stringify(original)===JSON.stringify(decoded.payload.workspaces),never:B.age(uid).last===null};
   },{uid,pw,backup});
   assert.deepEqual(results,{wrong:true,other:true,tampered:true,duplicate:true,same:true,never:true});
   await page.getByLabel('Saved backup file',{exact:true}).setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});
   await page.getByLabel('Password if encrypted',{exact:true}).fill(pw);await button('Verify backup file').click();
   await page.getByText('External file integrity verified.',{exact:false}).waitFor();
   await page.getByText('Last verified external backup:',{exact:false}).waitFor();assert(!(await page.getByText('Last verified external backup:',{exact:false}).textContent()).includes('Never'));
   const warnings=await page.evaluate(owner=>{const B=EarnKeepBackup;const now=Date.now(),p=document.createElement('div');B.write(owner,'last',{date:new Date(now-3*86400000).toISOString()});B.reminder(owner,p);const three=p.textContent;B.write(owner,'last',{date:new Date(now-7*86400000).toISOString()});B.reminder(owner,p);return {three,seven:p.textContent,role:p.firstChild.getAttribute('role')}},uid);
   assert.match(warnings.three,/Backup reminder/);assert.match(warnings.seven,/WARNING/);assert.equal(warnings.role,'alert');
   const writeChecks=await page.evaluate(async owner=>{const B=EarnKeepBackup,p=await B.snapshot(owner),before=B.read(owner,'last'),dir={async getFileHandle(){return {async createWritable(){return {async write(){},async close(){}}},async getFile(){return {async text(){return 'damaged external file'}}}}}};let rejected=false;try{await B.writeExternal(owner,dir,p)}catch{rejected=true}return {rejected,unchanged:JSON.stringify(before)===JSON.stringify(B.read(owner,'last'))}},uid);assert.deepEqual(writeChecks,{rejected:true,unchanged:true});
   const alternate='https://earnkeep-migration-fixture.invalid/';
   await ctx.route(alternate+'**',async route=>{const url=new URL(route.request().url());if(url.pathname==='/cloud/config.js')return route.fulfill({contentType:'application/javascript',body:"window.roadshopCloud={url:'https://fixture.supabase.co',key:'sb_publishable_fixture'}"});const response=await ctx.request.get(root+url.pathname.slice(1)+url.search);await route.fulfill({response})});
   await page.goto(alternate+'backup.html');await page.getByText('Sign in online before opening your backups.',{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem('roadshop-auth-v1')),null);
   await page.goto(alternate+'account.html');await page.locator('#guest').waitFor();await page.locator('#email').fill(user.email);await page.locator('#password').fill('fictional-password');await page.locator('button[value=login]').click();
   await page.locator('#local-disclosure').waitFor();await page.locator('#local-disclosure-check').check();await page.locator('#local-disclosure-accept').click();await page.locator('#start-setup').waitFor();
   await page.goto(alternate+'backup.html');await page.getByText('0 businesses (including archived).',{exact:false}).waitFor();
   const restoreSection=page.locator('.card.disclosure-closed').filter({has:page.getByLabel('Backup to restore',{exact:true})}).locator(':scope > .disclosure-heading > button');
   if(await restoreSection.count())await restoreSection.click();
   await page.getByLabel('Backup to restore',{exact:true}).setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});await page.getByLabel('Backup password if encrypted',{exact:true}).fill(pw);
   page.once('dialog',d=>d.accept());await button('Inspect and restore backup').click();await page.getByText('Restored 1 new businesses.',{exact:false}).waitFor();
   assert.equal(await page.evaluate(async owner=>(await LocalBooks.list(owner))[0].books['roadshop-ledger-v1'].length,uid),(await page.evaluate(async ({owner,pw,backup})=>(await EarnKeepBackup.decode(backup,owner,pw)).payload.workspaces[0].books['roadshop-ledger-v1'].length,{owner:uid,pw,backup})));
   await page.getByLabel('Backup to restore',{exact:true}).setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});await page.getByLabel('Backup password if encrypted',{exact:true}).fill(pw);page.once('dialog',d=>d.accept());await button('Inspect and restore backup').click();await page.getByText('Restored 0 new businesses.',{exact:false}).waitFor();
   // Verify current snapshot before deletion; the restored revision differs from the original export.
   if(await button('Toggle Delete all local financial data').getAttribute('aria-expanded')==='false')await button('Toggle Delete all local financial data').click();
   await page.getByLabel('Type DELETE LOCAL DATA to confirm',{exact:true}).fill('DELETE LOCAL DATA');await button('Delete local data').click();await page.getByText('Verify an external backup of the current data first.',{exact:true}).waitFor();
   const verifySection=page.locator('.card.disclosure-closed').filter({has:page.getByLabel('Saved backup file',{exact:true})}).locator(':scope > .disclosure-heading > button');
   if(await verifySection.count())await verifySection.click();
   const fresh=await page.evaluate(async owner=>EarnKeepBackup.encode(await EarnKeepBackup.snapshot(owner)),uid);
   await page.getByLabel('Saved backup file',{exact:true}).setInputFiles({name:'fresh.json',mimeType:'application/json',buffer:Buffer.from(fresh)});await button('Verify backup file').click();await page.getByText('External file integrity verified.',{exact:false}).waitFor();
   if(await button('Toggle Delete all local financial data').getAttribute('aria-expanded')==='false')await button('Toggle Delete all local financial data').click();
   await page.getByLabel('Type DELETE LOCAL DATA to confirm',{exact:true}).fill('DELETE LOCAL DATA');page.once('dialog',d=>d.accept());await button('Delete local data').click();await page.getByText('Local account records deleted.',{exact:false}).waitFor();assert.equal(await page.evaluate(async owner=>(await LocalBooks.list(owner)).length,uid),0);
   await page.goto(root+'workspace.html?home=1');await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();
 }

 // Every occupation must acknowledge the current local tax disclaimer before tools appear.
 await page.goto(root+'tax-planning.html');
 const gate=page.locator('#tax-disclaimer-gate');await gate.waitFor();
 assert.equal(await page.locator('#tax-nav button').count(),0);
 assert(await button('Accept & Continue').isDisabled());
 const ack=gate.getByRole('checkbox');await ack.check();await button('Accept & Continue').click();
 await page.locator('#tax-disclaimer-notice').waitFor();
 await page.getByRole('heading',{name:'Estimated tax center'}).waitFor();
 const key='earnkeep-tax-disclaimer:'+uid;
 const acceptance=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.equal(acceptance.version,'2026-11-26-v1');assert(Number.isFinite(Date.parse(acceptance.acceptedAt)));
 await page.reload();await page.getByRole('heading',{name:'Estimated tax center'}).waitFor();
 await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({version:'old-version',acceptedAt:new Date().toISOString()})),key);
 await page.reload();await gate.waitFor();assert(await button('Accept & Continue').isDisabled());
 await ack.check();await button('Accept & Continue').click();
 await section('Reports & checklist');
 if(job==='truck'){
   for(const name of ['Download accountant summary CSV','Download detailed ledger CSV']){
     const downloading=page.waitForEvent('download');await button(name).click();
     const stream=await (await downloading).createReadStream();let content='';for await(const chunk of stream)content+=chunk;
     for(const paragraph of ["EarnKeep is a financial recordkeeping and estimation tool, not a tax preparation or professional tax advisory service.","Tax estimates, deductions, classifications and calculations are provided for informational purposes only and are not guaranteed to be accurate, complete or applicable to your individual circumstances.","You are responsible for verifying your financial information, determining deduction eligibility and complying with applicable tax laws. Consult a qualified tax professional before filing or making tax-related decisions."])assert(content.includes(paragraph),name+' must include complete disclaimer');
   }
   const downloading=page.waitForEvent('download');await button('Download accountant summary PDF').click();assert.match((await downloading).suggestedFilename(),/^tax-summary-\d{4}\.pdf$/);
 }

 if(sub==='Repair shop'){
   await page.goto(root+'finance.html?tab=ledger');await button('Add transaction').click();
   await page.getByLabel('Category (custom allowed)').fill('Fixture loan');await page.getByLabel('Amount ($)',{exact:true}).fill('10');
   await page.getByText('Split transaction across categories').click();await button('Add split line').click();
   const lines=page.locator('#finance-editor fieldset');
   await lines.nth(0).getByLabel('Split classification').selectOption('principal');await lines.nth(0).getByLabel('Split amount ($)').fill('7.55');
   await lines.nth(1).getByLabel('Split category').fill('Interest');await lines.nth(1).getByLabel('Split classification').selectOption('interest');await lines.nth(1).getByLabel('Split amount ($)').fill('2.44');
   await button('Save confirmed transaction').click();await page.getByText('Allocate the full transaction amount before saving.').waitFor();
   await lines.nth(1).getByLabel('Split amount ($)').fill('2.45');await button('Save confirmed transaction').click();
   const card=page.locator('section.card').filter({has:page.getByRole('heading',{name:'Fixture loan · $10.00',exact:true})});await card.locator('.transaction-detail > summary').click();await card.getByRole('button',{name:'Edit',exact:true}).click();
   assert.equal(await lines.nth(1).getByLabel('Split amount ($)').inputValue(),'2.45');await button('Cancel').click();
   await page.goto(root+'reports.html');await page.getByRole('cell',{name:'$102.45',exact:true}).first().waitFor();
 }
 if(job==='truck'){
   await page.goto(root+'finance.html?tab=reconcile');
   const ledgerBeforeReconciliation=(await localSpaces())[0].books['roadshop-ledger-v1'];
   assert(ledgerBeforeReconciliation.some(r=>r.category==='Fixture rent'&&r.cents===10000));
   const when=await page.evaluate(()=>Q.today());await page.getByLabel('Account or statement name').fill('Fixture checking');
   await page.getByLabel('Opening balance ($)').fill('300');await page.getByLabel('Ending balance ($)').fill('200');await button('Start reconciliation').click();
   assert.equal(await page.locator('#finance-view input[type=file]').count(),0);await page.getByLabel('Statement date',{exact:true}).fill(when);await page.getByLabel('Statement description',{exact:true}).fill('Fixture rent');await page.getByLabel('Signed amount ($)',{exact:true}).fill('-100.00');await button('Add statement line').click();const summary=page.locator('summary').filter({hasText:'Fixture rent'});await summary.click();
   await button('Close statement').click();await page.getByText('Resolve all matches and the ending balance difference before closing.').waitFor();
   await button('Select suggested match').click();assert(await page.getByRole('checkbox',{name:/Fixture rent/}).isChecked());await button('Save match').click();await page.getByText(/Fixture rent · -\$100.00 · Matched/).waitFor();
   page.once('dialog',d=>d.accept());await button('Close statement').click();await button('Reopen statement').waitFor();await page.reload();await button('Fixture checking · '+when.slice(0,7)+' · Closed').click();
   page.once('dialog',d=>d.accept());await button('Reopen statement').click();await button('Close statement').waitFor();
   const current=(await localSpaces())[0].books['roadshop-profile-v2'].reconciliations[0];assert(!current.closed);assert.equal(current.lines[0].matches.length,1);assert.equal(current.history.length,5);
   assert.deepEqual((await localSpaces())[0].books['roadshop-ledger-v1'],ledgerBeforeReconciliation);
 }
 if(job==='truck'){
   await page.goto(root+'trucking.html');await page.locator('#truck-controls .ek-section-select').waitFor();await section('Settlements');assert.equal(await page.getByRole('link',{name:/Scan settlement/i}).count(),0);await button('New manual settlement').waitFor();await button('New manual settlement').click();await button('Add settlement line').waitFor();assert.equal(await page.locator('#truck-editor input[type=file]').count(),1);assert.equal(await page.locator('#truck-editor input[accept*="csv"]').count(),0);await page.locator('#truck-editor input[type=file]').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nfixture\n%%EOF')});await page.getByText('Attached: fixture.pdf',{exact:true}).waitFor();await button('Add settlement line').click();await page.getByLabel('Statement description',{exact:true}).fill('Manual fixture line');assert.equal(await page.getByLabel('Statement description',{exact:true}).inputValue(),'Manual fixture line');await button('Cancel').click();await checkNav('#truck-controls .module-nav');assert.equal(await page.locator('main .workspace-nav.ek-redundant-nav').first().isVisible(),false);assert.deepEqual(await page.locator('.business-tabs a,.business-tabs button').allTextContents(),['Ledger','Add load','Add Fuel','Add expense','Edit']);await section('Trucks');await checkNav('#truck-controls .module-nav');await page.getByLabel('Truck',{exact:true}).fill('Fixture 101');await page.getByLabel('Description / VIN',{exact:true}).fill('Fixture VIN');await page.getByLabel('Starting miles',{exact:true}).fill('123456');assert.equal(await page.getByLabel('Current mileage',{exact:true}).inputValue(),'123456');await button('Save truck').click();
   await page.getByRole('heading',{name:'Fixture 101',exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:'Record actual miles and fuel',exact:true}).count(),0);const fixtureTruck=(await localSpaces())[0].books['roadshop-profile-v2'].trucking.trucks.find(t=>t.name==='Fixture 101');assert.equal(fixtureTruck.startingMiles,123456);assert.equal(fixtureTruck.note,'Fixture VIN');await page.evaluate(async owner=>{const [w]=await LocalBooks.list(owner),profile=w.books['roadshop-profile-v2'];profile.trucking.mileage.push({id:crypto.randomUUID(),truck:'Fixture 101',date:Q.today(),loaded:100,deadhead:10,gallons:0,odometer:123566,note:'Historical fixture'});await LocalBooks.write(owner,w.id,w.revision,{...w.books,'roadshop-profile-v2':profile})},uid);await page.reload();await section('Trucks');
   assert.equal(await button('Delete truck Fixture 101').count(),0);const row=button('Edit truck Fixture 101');assert(await row.evaluate(x=>x.getBoundingClientRect().height<=64));await row.click();await page.getByText(/Deletion protected:/).waitFor();assert(await page.getByLabel('Truck',{exact:true}).evaluate(x=>x.readOnly));await page.getByLabel('Description / VIN',{exact:true}).fill('Updated VIN');await page.getByLabel('Starting miles',{exact:true}).fill('123450');await button('Save changes').click();await row.click();assert.equal(await page.getByLabel('Description / VIN',{exact:true}).inputValue(),'Updated VIN');assert.equal(await page.getByLabel('Starting miles',{exact:true}).inputValue(),'123450');assert.equal(await page.getByLabel('Current mileage',{exact:true}).inputValue(),'123566');assert(await page.getByLabel('Current mileage',{exact:true}).evaluate(x=>x.readOnly));await button('Delete truck Fixture 101').click();await page.getByText(/Truck has linked records:/).waitFor();await button('Cancel').click();
   page.once('dialog',d=>d.accept());await button('Remove mileage record').click();await button('Edit truck Fixture 101').click();assert.equal(await page.getByLabel('Truck',{exact:true}).evaluate(x=>x.readOnly),false);page.once('dialog',d=>d.accept());await button('Delete truck Fixture 101').click();await page.getByText('No trucks added yet.').waitFor();
   const fleetToggle=button('Toggle Add truck');
   await page.getByLabel('Truck',{exact:true}).fill('Unsaved unit');
   await fleetToggle.focus();await page.keyboard.press('Space');
   assert.equal(await fleetToggle.getAttribute('aria-expanded'),'false');
   assert.equal(await page.getByLabel('Truck',{exact:true}).isVisible(),false);
   await fleetToggle.click();assert.equal(await page.getByLabel('Truck',{exact:true}).inputValue(),'Unsaved unit');
   await fleetToggle.click();await page.reload();await section('Trucks');
   assert.equal(await fleetToggle.getAttribute('aria-expanded'),'false');await fleetToggle.click();
   await section('Per diem / IFTA');
   const calendar=page.locator('details[data-card-id=calendar]'),ifta=page.locator('details[data-card-id=ifta]');
   assert(await calendar.evaluate(d=>d.open));assert(!await ifta.evaluate(d=>d.open));
   await ifta.locator('summary').click();assert(await calendar.evaluate(d=>d.open));
   await calendar.getByLabel('Daily rate ($)',{exact:true}).fill('80');await calendar.getByRole('spinbutton',{name:'Deductible percentage',exact:true}).fill('80');const day=calendar.locator('button[data-date]').first();
   for(const [before,after] of [['empty','full'],['full','partial'],['partial','home'],['home','empty']]){
     assert((await day.getAttribute('class')).includes('perdiem-'+before));
     const date=await day.getAttribute('data-date');await day.click();await calendar.locator('[data-date="'+date+'"].perdiem-'+after).waitFor();
     assert((await day.getAttribute('class')).includes('perdiem-'+after));
   }
   await calendar.locator(':scope > summary').click();
   await page.reload();await section('Per diem / IFTA');
   assert(!await calendar.evaluate(d=>d.open));assert(await ifta.evaluate(d=>d.open));
   console.log('PASS card keyboard, drafts, refresh, simultaneous expansion and calendar day cycle');
   const quoteDate=await page.evaluate(()=>Q.today());
   const seedQuotes=[{id:'Q-123456789abc',trade:'Trucking',issued:quoteDate,expires:quoteDate,shop:'Fixture Trucking',contact:'fixture@example.invalid',customer:'Fixture customer',vehicle:'',description:'Paid service',tax:500,items:[{label:'Service',kind:'labor',qty:100,cost:0,rate:5000}],paid:{date:quoteDate}}];await page.evaluate(async ({owner,quotes})=>{const [w]=await LocalBooks.list(owner);await LocalBooks.write(owner,w.id,w.revision,{...w.books,'roadshop-quotes-v1':quotes})},{owner:uid,quotes:seedQuotes});
   await page.goto(root+'trucking.html');await page.getByText('Revenue: $50.00',{exact:true}).waitFor();await page.getByText('Net profit: -$50.00',{exact:true}).waitFor();await page.getByLabel('Reporting period',{exact:true}).selectOption('year');assert.equal(await page.getByLabel('From',{exact:true}).inputValue(),(await page.getByLabel('Through',{exact:true}).inputValue()).slice(0,4)+'-01-01');await page.getByRole('heading',{name:'Fuel costs',exact:true}).waitFor();await page.getByRole('heading',{name:'Settlements in this period',exact:true}).waitFor();await page.getByRole('heading',{name:'Per diem working records',exact:true}).waitFor();await page.getByLabel('Reporting period',{exact:true}).selectOption('week');await page.getByText('Net profit: -$50.00',{exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.id.startsWith('payment-')).length,0);
   await section('Trucks');await page.getByLabel('Truck',{exact:true}).fill('Load fixture truck');await page.getByLabel('Starting miles',{exact:true}).fill('0');await button('Save truck').click();await page.getByRole('heading',{name:'Load fixture truck',exact:true}).waitFor();
   await page.getByRole('navigation',{name:'Business navigation'}).getByRole('link',{name:'Add load',exact:true}).click();await page.getByRole('heading',{name:'Add load',exact:true}).waitFor();
   for(const [label,v] of [['Load number','L-100'],['Pickup city','Salt Lake City'],['Comments (optional)','Pickup #00412\nGate 3'],['Delivery city','Denver'],['Contract loaded miles','1000'],['Contract / expected empty miles','100'],['Estimated total driven miles (optional)','1250'],['Linehaul rate ($/loaded mile)','1.45'],['Fuel surcharge ($/loaded mile)','0.56']])await page.getByLabel(label,{exact:true}).fill(v);
   await page.getByText('Total revenue: $2,010.00',{exact:true}).waitFor();await page.getByLabel('Payment method',{exact:true}).selectOption('flat');await page.getByLabel('Total flat load rate ($, all-in)',{exact:true}).fill('2500');await page.getByText('Total revenue: $2,500.00',{exact:true}).waitFor();assert(!(await page.getByLabel('Linehaul rate ($/loaded mile)',{exact:true}).isVisible()));await page.getByLabel('Payment method',{exact:true}).selectOption('mileage');await page.getByText('Total revenue: $2,010.00',{exact:true}).waitFor();assert(!(await page.getByLabel('Total flat load rate ($, all-in)',{exact:true}).isVisible()));const beforeLoad=(await localSpaces())[0].books['roadshop-ledger-v1'].length;
   const actualLoadDate=await page.getByLabel('Pickup date',{exact:true}).inputValue();const futureLoadDate=new Date(Date.parse(actualLoadDate)+86400000).toISOString().slice(0,10);await page.getByLabel('Delivery date',{exact:true}).fill(futureLoadDate);
   await button('Save load').click();await page.getByRole('heading',{name:'Load L-100 · Planned',exact:true}).waitFor();
   await button('Mark picked up').click();await page.getByRole('heading',{name:'Load L-100 · Picked up',exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].length,beforeLoad);
   page.once('dialog',d=>d.dismiss());await button('Mark delivered').click();await page.getByRole('heading',{name:'Load L-100 · Picked up',exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].length,beforeLoad);
   page.once('dialog',d=>d.accept());await button('Mark delivered').click();await page.getByRole('heading',{name:'Load L-100 · Delivered',exact:true}).waitFor();await page.getByText('Pickup / delivery: '+actualLoadDate+' / '+actualLoadDate,{exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].length,beforeLoad);
   await page.goto(root+'trucking.html?tab=loads');await page.getByRole('heading',{name:'Load L-100 · Delivered',exact:true}).waitFor();await button('Mark paid').click();await page.getByLabel('Payment date',{exact:true}).waitFor();await button('Back to loads').click();await page.getByRole('heading',{name:'Load L-100 · Delivered',exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].length,beforeLoad);await button('Mark paid').click();page.once('dialog',d=>d.dismiss());await button('Confirm payment').click();await button('Confirm payment').waitFor();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].length,beforeLoad);page.once('dialog',d=>d.accept());await button('Confirm payment').click();await page.getByRole('heading',{name:'Load L-100 · Paid',exact:true}).waitFor();assert.equal(await button('Mark paid').count(),0);
   const loadRows=(await localSpaces())[0].books['roadshop-ledger-v1'];assert.equal(loadRows.length,beforeLoad+2);assert.equal(loadRows.filter(r=>r.ref==='L-100').reduce((n,r)=>n+r.cents,0),201000);
   await page.goto(root+'trucking.html?tab=loads');await page.getByRole('heading',{name:'Load L-100 · Paid',exact:true}).waitFor();await button('View load').click();assert(await page.getByLabel('Load stage',{exact:true}).isDisabled());assert.equal(await page.getByLabel('Comments (optional)',{exact:true}).inputValue(),'Pickup #00412\nGate 3');assert.equal(await button('Mark paid').count(),0);
   await page.getByRole('navigation',{name:'Business navigation'}).getByRole('link',{name:'Add Fuel',exact:true}).click();
   const fuelDialog=page.getByRole('dialog',{name:'Add Fuel',exact:true});await fuelDialog.waitFor();
   for(const [label,value] of [['Location','Fixture fuel stop'],['Diesel gallons','100'],['Diesel price ($/gal)','4.259'],['DEF gallons','5'],['DEF price ($/gal)','3.50'],['Truck odometer','750']])await fuelDialog.getByLabel(label,{exact:true}).fill(value);
   await fuelDialog.getByLabel('Load number',{exact:true}).selectOption({label:'L-100'});
   assert.equal(await fuelDialog.getByLabel('Diesel MPG',{exact:true}).inputValue(),'Awaiting additional purchase');assert.equal(await fuelDialog.getByLabel('DEF MPG',{exact:true}).inputValue(),'Awaiting additional purchase');
   await button('Save fuel purchase').click();await fuelDialog.waitFor({state:'detached'});
   const fuelRows=(await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.source==='trucking-fuel');assert.equal(fuelRows.length,2);assert.equal(fuelRows.reduce((n,r)=>n+r.cents,0),44340);assert(fuelRows.every(r=>r.ref==='L-100'&&r.fuel.loadId&&r.fuel.odometer===750));
   await page.goto(root+'trucking.html');await page.getByText('Actual recorded miles: 750',{exact:true}).waitFor();await page.getByText('Total contracted paid miles: 1000',{exact:true}).waitFor();await page.goto(root+'trucking.html?tab=fleet');await button('Edit truck Load fixture truck').click();assert.equal(await page.getByLabel('Current mileage',{exact:true}).inputValue(),'750');
   await page.goto(root+'trucking.html?tab=loads');await button('View load').click();await page.getByText('Total linked fuel expense: $443.40',{exact:true}).waitFor();
   console.log('PASS diesel and DEF purchase, load links, awaiting baseline and truck odometer');
   await page.goto(root+'finance.html?tab=ledger');const dieselCard=page.locator('#finance-view .ledger-tap-card').filter({has:page.getByRole('button',{name:'Diesel · $425.90',exact:true})});const defCard=page.locator('#finance-view .ledger-tap-card').filter({has:page.getByRole('button',{name:'DEF · $17.50',exact:true})});await dieselCard.locator('.transaction-detail > summary').click();await dieselCard.getByRole('button',{name:'Delete entry',exact:true}).waitFor();page.once('dialog',d=>d.dismiss());await dieselCard.getByRole('button',{name:'Delete entry',exact:true}).click();assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.reversalOf===fuelRows.find(r=>r.category==='Diesel').id).length,0);page.once('dialog',d=>d.accept());await dieselCard.getByRole('button',{name:'Delete entry',exact:true}).click();await dieselCard.waitFor({state:'detached'});assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.id===fuelRows.find(r=>r.category==='Diesel').id||r.reversalOf===fuelRows.find(r=>r.category==='Diesel').id).length,0);await defCard.locator('.transaction-detail > summary').click();await defCard.getByRole('button',{name:'Delete entry',exact:true}).waitFor();await page.goto(root+'trucking.html?tab=loads');await button('View load').click();await page.getByText('Total linked fuel expense: $17.50',{exact:true}).waitFor();await page.goto(root+'finance.html?tab=ledger');await defCard.locator('.transaction-detail > summary').click();page.once('dialog',d=>d.accept());await defCard.getByRole('button',{name:'Delete entry',exact:true}).click();await defCard.waitFor({state:'detached'});assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.id===fuelRows.find(r=>r.category==='DEF').id||r.reversalOf===fuelRows.find(r=>r.category==='DEF').id).length,0);await page.goto(root+'trucking.html?tab=fleet');await button('Edit truck Load fixture truck').click();assert.equal(await page.getByLabel('Current mileage',{exact:true}).inputValue(),'0');console.log('PASS permanent fuel deletion, cancellation, independent products and odometer correction');
   await section('Trucks');
   await page.getByLabel('Truck',{exact:true}).fill('Mileage QA truck');
   await page.getByLabel('Starting miles',{exact:true}).fill('100000');
   await button('Save truck').click();
   await page.getByRole('heading',{name:'Mileage QA truck',exact:true}).waitFor();
   await page.getByLabel('Filter by truck',{exact:true}).selectOption('Mileage QA truck');
   await section('Loads');
   await button('New load').click();
   for(const [label,value] of [['Load number','L-1208'],['Pickup city','Fixture origin'],['Delivery city','Fixture destination'],['Contract loaded miles','1208'],['Estimated total driven miles (optional)','1250'],['Linehaul rate ($/loaded mile)','2'],['Fuel surcharge ($/loaded mile)','0']]){
     await page.getByLabel(label,{exact:true}).fill(value);
   }
   await page.getByText('Total revenue: $2,416.00',{exact:true}).waitFor();
   await button('Save load').click();
   await page.getByRole('heading',{name:'Load L-1208 · Planned',exact:true}).waitFor();
   await section('Overview');
   await page.getByText('Actual recorded miles: 0',{exact:true}).waitFor();
   await page.getByText('Total contracted paid miles: 0',{exact:true}).waitFor();
   await section('Loads');
   await button('Mark picked up').click();
   await page.getByRole('heading',{name:'Load L-1208 · Picked up',exact:true}).waitFor();
   await button('Mark delivered').click();
   await page.getByRole('heading',{name:'Load L-1208 · Delivered',exact:true}).waitFor();
   await button('Mark paid').click();
   page.once('dialog',d=>d.accept());
   await button('Confirm payment').click();
   await page.getByRole('heading',{name:'Load L-1208 · Paid',exact:true}).waitFor();
   await page.getByRole('navigation',{name:'Business navigation'}).getByRole('link',{name:'Add Fuel',exact:true}).click();
   const mileageFuel=page.getByRole('dialog',{name:'Add Fuel',exact:true});
   await mileageFuel.getByLabel('Truck',{exact:true}).selectOption({label:'Mileage QA truck'});
   for(const [label,value] of [['Location','Fixture mileage stop'],['Diesel gallons','100'],['Diesel price ($/gal)','4'],['DEF gallons','5'],['DEF price ($/gal)','4'],['Truck odometer','101250']]){
     await mileageFuel.getByLabel(label,{exact:true}).fill(value);
   }
   await mileageFuel.getByLabel('Load number',{exact:true}).selectOption({label:'L-1208'});
   await button('Save fuel purchase').click();
   await mileageFuel.waitFor({state:'detached'});
   await page.goto(root+'trucking.html');
   await page.getByLabel('Filter by truck',{exact:true}).selectOption('Mileage QA truck');
   for(const metric of ['Revenue: $2,416.00','Actual recorded miles: 1250','Total contracted paid miles: 1208','Revenue per actual mile: $1.93','Cost per actual mile: $0.34']){
     await page.getByText(metric,{exact:true}).waitFor();
   }
   const readMiles=async label=>Number((await page.locator('#truck-view p').filter({hasText:new RegExp('^'+label+':')}).textContent()).split(':').at(-1));
   assert.equal(await readMiles('Actual recorded miles')-await readMiles('Total contracted paid miles'),42);
   await page.getByLabel('Filter by truck',{exact:true}).selectOption('Load fixture truck');
   await page.getByText('Actual recorded miles: 0',{exact:true}).waitFor();
   await page.getByText('Total contracted paid miles: 1000',{exact:true}).waitFor();
   console.log('PASS browser mileage: 1,208 paid miles, 1,250 driven miles, $2,416.00 and $1.93 per actual mile');

   await section('Settlements');
   await button('New manual settlement').click();
   for(const [label,value] of [['Carrier','Fixture Carrier'],['Settlement number','QA-SETTLEMENT'],['Statement net payment ($; negative allowed)','90.01']]){
     await page.getByLabel(label,{exact:true}).fill(value);
   }
   for(const [type,extension] of [['image/jpeg','jpg'],['image/png','png']]){
     const encoded=await page.evaluate(type=>document.createElement('canvas').toDataURL(type).split(',')[1],type);
     await page.locator('#truck-editor input[type=file]').setInputFiles({name:'fixture.'+extension,mimeType:type,buffer:Buffer.from(encoded,'base64')});
     await page.getByText('Attached: fixture.'+extension,{exact:true}).waitFor();
   }
   for(const [index,description,amount] of [[1,'Linehaul','100'],[2,'Maintenance escrow','10']]){
     await button('Add settlement line').click();
     const line=page.locator('#truck-editor section.card').filter({has:page.getByRole('heading',{name:'Line '+index,exact:true})});
     await line.getByLabel('Statement description',{exact:true}).fill(description);
     await line.getByRole('button',{name:'Suggest category',exact:true}).click();
     await line.getByLabel('Amount ($, positive)',{exact:true}).fill(amount);
   }
   await button('Reconcile totals').click();
   await page.getByText('Difference: -$0.01',{exact:true}).waitFor();
   await button('Confirm and post to ledger').click();
   await page.getByText('Resolve the reconciliation difference first.',{exact:true}).waitFor();
   await page.getByLabel('Statement net payment ($; negative allowed)',{exact:true}).fill('90.00');
   page.once('dialog',d=>d.accept());
   await button('Confirm and post to ledger').click();
   await page.getByText('Reconciliation difference: $0.00',{exact:true}).waitFor();
   const settlementDownload=page.waitForEvent('download');
   await button('Download original document').click();
   assert.equal((await settlementDownload).suggestedFilename(),'fixture.png');
   const settlementRows=(await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.ref==='QA-SETTLEMENT');
   assert.deepEqual(settlementRows.map(r=>[r.category,r.classification,r.cents]),[['Linehaul','revenue',10000],['Maintenance escrow contribution','escrow_out',1000]]);
   console.log('PASS browser settlement attachments, category suggestions, cent reconciliation and ledger posting');

   await section('Maintenance & escrow');
   await page.getByText('Maintenance escrow: $10.00',{exact:true}).waitFor();
   const movement=page.locator('#truck-view section.card').filter({has:page.getByRole('heading',{name:'Record escrow movement',exact:true})});
   await movement.getByLabel('Movement',{exact:true}).selectOption('release');
   await movement.getByLabel('Amount ($)',{exact:true}).fill('10.01');
   await button('Post escrow movement').click();
   await page.getByText(/Insufficient recorded escrow balance/).waitFor();
   const repair=page.locator('#truck-view section.card').filter({has:page.getByRole('heading',{name:'Maintenance / repair record',exact:true})});
   await repair.getByLabel('Cost ($)',{exact:true}).fill('5');
   await repair.getByLabel('Funding / posting',{exact:true}).selectOption('maintenance');
   await repair.getByLabel('Next service / reminder date',{exact:true}).fill(await repair.getByLabel('Service date',{exact:true}).inputValue());
   await repair.getByLabel('Next service odometer',{exact:true}).fill('1');
   page.once('dialog',d=>d.accept());
   await button('Save maintenance record').click();
   await page.getByText('Maintenance escrow: $5.00',{exact:true}).waitFor();
   await page.getByText('Reminder: DUE',{exact:true}).waitFor();
   await page.getByText('Miles remaining: 1 mi',{exact:true}).waitFor();
   const repairs=(await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.source==='trucking-repair');
   assert.deepEqual(repairs.map(r=>[r.classification,r.cents]),[['expense',500],['escrow_in',500]]);
   console.log('PASS browser maintenance reminder, escrow-funded repair and overdraft protection');

   await section('Per diem / IFTA');
   const iftaEditor=page.locator('details[data-card-id=ifta]');
   if(!await iftaEditor.evaluate(d=>d.open))await iftaEditor.locator(':scope > summary').click();
   await iftaEditor.getByLabel('State / province',{exact:true}).selectOption('UT');
   await iftaEditor.getByLabel('Jurisdiction miles',{exact:true}).fill('120');
   await iftaEditor.getByLabel('Tax-paid US gallons purchased',{exact:true}).fill('10');
   await iftaEditor.getByLabel('Fuel receipt / supporting notes',{exact:true}).fill('Fictional fuel receipt');
   await button('Save IFTA record').click();
   await iftaEditor.getByText('Total recorded miles: 120',{exact:true}).waitFor();
   await iftaEditor.getByRole('button',{name:'Edit record',exact:true}).click();
   await iftaEditor.getByLabel('Jurisdiction miles',{exact:true}).fill('125');
   await iftaEditor.getByRole('button',{name:'Save changes',exact:true}).click();
   await iftaEditor.getByText('Total recorded miles: 125',{exact:true}).waitFor();
   page.once('dialog',d=>d.accept());
   await iftaEditor.getByRole('button',{name:'Remove record',exact:true}).click();
   await iftaEditor.getByText('Total recorded miles: 0',{exact:true}).waitFor();
   console.log('PASS browser IFTA record, edit, quarterly summary and removal');

   await section('Lease & financing');
   await button('Add lease or financing record').click();
   for(const [label,value] of [['Lease / financing name','Fixture lease'],['Payment amount ($)','1199'],['Number of scheduled payments','42'],['Separate buyout / balloon ($)','4313.25']]){
     await page.getByLabel(label,{exact:true}).fill(value);
   }
   await button('Save record').click();
   await page.getByText('Remaining scheduled payments: 42',{exact:true}).waitFor();
   await page.getByText('Separate buyout: $4,313.25',{exact:true}).waitFor();
   await button('Open record').click();
   await page.getByLabel('Accounting treatment',{exact:true}).selectOption('lease');
   await button('Record payment').click();
   await page.getByText('Remaining: 41 payments · $49,159.00',{exact:true}).waitFor();
   const paymentDate=await page.getByLabel('Actual payment date',{exact:true}).inputValue();
   const nextDue=new Date(Date.parse(paymentDate)+7*86400000).toISOString().slice(0,10);
   const schedule=page.locator('#truck-editor section.card').filter({has:page.getByRole('heading',{name:'Change future payment schedule',exact:true})});
   await schedule.getByLabel('First / effective payment date',{exact:true}).fill(nextDue);
   await schedule.getByLabel('Payment amount ($)',{exact:true}).fill('649');
   await schedule.getByLabel('Number of scheduled payments',{exact:true}).fill('2');
   await button('Append schedule change').click();
   await page.getByText('Remaining: 2 payments · $1,298.00',{exact:true}).waitFor();
   await page.getByText('Buyout: $4,313.25',{exact:true}).waitFor();
   assert.deepEqual((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.source==='trucking-lease').map(r=>r.cents),[119900]);
   console.log('PASS browser lease payment, schedule change, separate buyout and ledger integration');

   await section('Calculators');
   const calculator=page.locator('#truck-view section.card').filter({has:page.getByRole('heading',{name:'Load, trip and weekly profit estimates',exact:true})});
   await calculator.getByLabel('Estimate period',{exact:true}).selectOption('trip');
   await calculator.getByLabel('Payment method',{exact:true}).selectOption('flat');
   await calculator.getByLabel('Total flat revenue ($, selected period)',{exact:true}).fill('2500');
   await calculator.getByLabel('Estimated total driven miles (optional)',{exact:true}).fill('1250');
   await calculator.getByLabel('Fuel economy (MPG)',{exact:true}).fill('10');
   await calculator.getByLabel('Diesel price ($/gal)',{exact:true}).fill('4');
   assert(!await calculator.getByLabel('Fuel surcharge ($/loaded mile)',{exact:true}).isVisible());
   await button('Calculate').click();
   await calculator.getByText('Revenue: $2,500.00',{exact:true}).waitFor();
   await calculator.getByText('Gallons: 125.00',{exact:true}).waitFor();
   await calculator.getByText('Fuel cost: $500.00',{exact:true}).waitFor();
   await calculator.getByText(/Break-even flat revenue:/).last().waitFor();
   console.log('PASS browser flat-rate calculator, driven-mile fuel estimate and break-even price');
 }
 if(job==='general'){
   await page.goto(root+'billing.html');
   // Exercise complete backup restore, owner separation and stale revision rejection on the actual device database.
   const localCheck=await page.evaluate(async owner=>{
     const original=(await LocalBooks.list(owner))[0], other='fixture-independent-owner';
     const empty=await LocalBooks.list(other);
     const copied=await LocalBooks.restore(other,[original]);
     const restored=await LocalBooks.read(other,original.id);
     const skipped=await LocalBooks.restore(other,[original]);
     await LocalBooks.write(other,original.id,restored.revision,restored.books);
     let stale=false;try{await LocalBooks.write(other,original.id,restored.revision,{})}catch{stale=true}
     const same=JSON.stringify((await LocalBooks.read(owner,original.id)).books)===JSON.stringify(original.books);
     return {empty:empty.length,copied,skipped,stale,same,restored:JSON.stringify(restored.books)===JSON.stringify(original.books)};
   },uid);
   assert.deepEqual(localCheck,{empty:0,copied:1,skipped:0,stale:true,same:true,restored:true});

   for(const name of ['Basic · $4.99 / month','Pro · $9.99 / month'])await page.getByRole('heading',{name,exact:true}).waitFor();
   const trials=button('Start 7-day trial (test mode)');assert.equal(await trials.count(),2);assert(await trials.first().isDisabled());assert(await trials.last().isDisabled());
   assert(await button('Load test invoice history').isDisabled(),'ordinary beta account must not request Stripe invoice history');
   await page.goto(root+'insights.html');await page.getByRole('heading',{name:'Business insights',exact:true}).waitFor();await button('Calculate answer').waitFor();assert.equal(await page.getByRole('button',{name:'Receipt scanner',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Settlement scanner',exact:true}).count(),0);
   await page.goto(root+'finance.html?tab=ledger');await button('Add transaction').click();
   assert.equal(await page.locator('input[type=file]').count(),0);
   await page.getByLabel('Category (custom allowed)').fill('Materials');await page.getByLabel('Amount ($)',{exact:true}).fill('12.34');await button('Save confirmed transaction').click();await page.getByRole('heading',{name:/Materials/}).waitFor();
   const manualReceipt=(await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.cents===1234);assert.equal(manualReceipt.length,1);assert.equal((manualReceipt[0].receipts||[]).length,0);
   await page.goto(root+'offline.html');const pass='fictional test vault';
   await page.getByLabel('Private passphrase (12+ characters)').fill(pass);await page.getByLabel('Repeat passphrase').fill(pass);await button('Enable offline entry').click();await page.getByText('Offline vault ready').waitFor();offlineFixture=true;await ctx.setOffline(true);
   await page.getByLabel('Category',{exact:true}).fill('Offline tools');await page.getByLabel('Amount ($)').fill('7.89');await button('Save encrypted pending entry').click();await page.getByRole('heading',{name:'Offline tools · $7.89'}).waitFor();await button('Lock vault').click();
   await page.getByLabel('Private passphrase (12+ characters)').fill(pass);await button('Unlock').click();await page.getByRole('heading',{name:'Offline tools · $7.89'}).waitFor();await ctx.setOffline(false);offlineFixture=false;await page.getByText('1 synced; 0 need review').waitFor();
   assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.category==='Offline tools').length,1);
 }
 if(sub==='Mobile mechanic'){
   await page.goto(root+'workspace.html');await businessSettings();
   const logo64=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=240;c.height=60;const x=c.getContext('2d');x.fillStyle='#126432';x.fillRect(0,0,240,60);return c.toDataURL('image/png')});
   await page.locator('input[type=file][accept="image/png,image/jpeg"]').setInputFiles({name:'logo.png',mimeType:'image/png',buffer:Buffer.from(logo64.split(',')[1],'base64')});
   await page.locator('img.business-profile-logo').waitFor();assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].profile.logo,logo64);
   await page.goto(root+'mechanic.html');await page.locator('#mechanic-controls .ek-section-select').waitFor();await checkNav('#mechanic-controls .module-nav');await section('Quotes & work orders');await button('Add customer').click();await page.getByLabel('Customer name').fill('Fixture Motors');await button('Save customer').click();
   await button('Add vehicle for Fixture Motors').click();assert.equal(await page.locator('input[type=file]').count(),0);await page.getByLabel('Year',{exact:true}).fill('2020');await page.getByLabel('Make',{exact:true}).fill('Fixture');await page.getByLabel('Model / equipment').fill('Service truck');await button('Save vehicle').click();await page.getByRole('heading',{name:'2020 Fixture Service truck'}).waitFor();
   await section('Quotes & work orders');await button('New quote').click();await checkQuoteActions(2);await page.getByLabel('Customer',{exact:true}).selectOption({index:1});await page.getByLabel('Vehicle / equipment').selectOption({index:1});
   await page.getByLabel('Job description').fill('Replace filter');await page.getByLabel('Description',{exact:true}).fill('Oil filter');await page.getByLabel('Actual purchase price per part',{exact:false}).fill('20');await page.getByLabel('Part source (private)',{exact:true}).selectOption('purchase');await page.getByLabel('Default parts markup (%)').fill('25');await button('Add shop supply charge').click();await button('Add shop supply charge').click();const supplyLine=page.locator('#mechanic-editor section.card').filter({has:page.getByRole('heading',{name:'Quote line 2',exact:true})});assert.equal(Number(await supplyLine.getByLabel('Unit customer charge override ($; blank uses default)',{exact:true}).inputValue()),12.5);assert.equal(await page.getByLabel('Line type',{exact:true}).count(),2);await supplyLine.getByRole('button',{name:'Remove line',exact:true}).click();await button('Add shop supply charge').click();await button('Save draft quote').click();await page.getByRole('heading',{name:'Quote / work order'}).waitFor();
   await page.getByText('Customer document preview',{exact:true}).click();const sheet=page.locator('.customer-document');await sheet.waitFor();const brand=sheet.locator('.document-logo');await brand.waitFor();assert.equal(await brand.getAttribute('src'),logo64);await brand.evaluate(img=>img.decode());assert(await brand.evaluate(img=>Math.abs(img.getBoundingClientRect().width/img.getBoundingClientRect().height-4)<.1));await page.emulateMedia({media:'print'});assert.equal(await page.getByText('Recorded job profit',{exact:false}).first().isVisible(),false);assert(await brand.isVisible());await page.emulateMedia({media:'screen'});await page.setViewportSize({width:1280,height:820});assert(await brand.evaluate(img=>Math.abs(img.getBoundingClientRect().width/img.getBoundingClientRect().height-4)<.1));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.setViewportSize({width:390,height:844});assert.equal(await sheet.locator('thead th').count(),4);assert((await sheet.innerText()).includes('Fixture Motors'));assert((await sheet.innerText()).includes('Shop supply charge'));assert((await sheet.innerText()).includes('$12.50'));assert((await sheet.innerText()).includes('$37.50'));assert(!(await sheet.innerText()).includes('profit'));const pdf=page.waitForEvent('download');await button('Download quote PDF').click();assert.match((await pdf).suggestedFilename(),/\.pdf$/);
   for(const status of ['sent','approved']){await page.getByLabel('New status').selectOption(status);await page.getByLabel('Approval / rejection evidence or status notes').fill('Customer confirmed in fixture');await button('Apply status').click();await page.getByText('Status: '+status,{exact:true}).waitFor();}
   await page.getByRole('heading',{name:'Actual work and costs'}).waitFor();assert.equal(await page.locator('input[type=file]').count(),0);
   assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.job&&r.category==='Parts purchased').length,0);assert.equal(await page.getByLabel('Actual part purchase total ($)',{exact:true}).inputValue(),'20.00');await page.getByLabel('Part receipt / description').fill('Fictional part receipt');page.once('dialog',d=>d.accept());await button('Record part purchase').click();await page.getByText('Purchase recorded · $20.00',{exact:false}).waitFor();assert.equal(await button('Record part purchase').count(),0);
   await page.getByText('Actual parts cost: $20.00',{exact:true}).waitFor();await page.getByLabel('Actual parts expenses reviewed',{exact:false}).check();const previous=await button('Save parts-cost confirmation').elementHandle();await previous.click();await page.waitForFunction(el=>!el.isConnected,previous);
   await page.getByLabel('New status').selectOption('completed');await button('Apply status').click();await button('Issue invoice').click();await button('Mark as Paid').waitFor();
   assert.equal(await page.locator('.customer-document .document-logo').getAttribute('src'),logo64);const invoiceDownload=page.waitForEvent('download');await button('Download invoice PDF').click();assert.match((await invoiceDownload).suggestedFilename(),/^invoice-.+\.pdf$/);
   await page.evaluate(()=>{const proto=CanvasRenderingContext2D.prototype,original=proto.drawImage;window.__logoDraws=[];proto.drawImage=function(img,...args){if(img instanceof HTMLImageElement&&img.src.startsWith('data:image/'))window.__logoDraws.push(args);return original.call(this,img,...args)};Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{try{const f=data.files[0],pdf=await PDFLib.PDFDocument.load(await f.arrayBuffer());window.__sharedInvoice={name:f.name,type:f.type,pages:pdf.getPageCount(),draws:window.__logoDraws}}finally{proto.drawImage=original;delete navigator.canShare;delete navigator.share}}})});
   await button('Share PDF (device / email app)').click();await page.waitForFunction(()=>!!window.__sharedInvoice);const shared=await page.evaluate(()=>window.__sharedInvoice);assert.match(shared.name,/^invoice-.+\.pdf$/);assert.equal(shared.type,'application/pdf');assert(shared.pages>=1);assert.equal(shared.draws.length,1);assert(Math.abs(shared.draws[0][2]/shared.draws[0][3]-4)<.01);
   page.once('dialog',d=>d.accept());await button('Mark as Paid').click();await page.getByText('Status: paid',{exact:true}).waitFor();
   const jobRows=(await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.job);assert.equal(jobRows.filter(r=>r.cents===2000).length,1);assert.equal(jobRows.filter(r=>r.cents===3750).length,1);assert.equal(jobRows.flatMap(r=>r.splits||[]).filter(s=>s.category==='Shop supplies'&&s.classification==='revenue'&&s.cents===1250).length,1);
   await section('Quotes & work orders');await page.getByText('No jobs in this view yet.').waitFor();await page.getByLabel('Show',{exact:true}).selectOption('history');await page.getByRole('heading',{name:'Fixture Motors · Replace filter'}).waitFor();
   await page.goto(root+'quotes.html');await button('New quick quote').click();await checkQuoteActions(5);
   for(const [key,value] of Object.entries({shop:'Fixture Shop',contact:'fixture@example.invalid',customer:'Fixture Motors',vehicle:'Truck',description:'Quick tire check',markup:'25'}))await page.locator('#'+key).fill(value);
   await page.locator('[data-field=label]').fill('Tire gauge');await page.locator('[data-field=cost]').fill('12');await page.locator('[data-field=partSource]').selectOption('inventory');await button('Add shop supply charge').click();await button('Add shop supply charge').click();const quickSupply=page.locator('[data-kind=supplies]');assert.equal(await quickSupply.count(),1);assert.equal(Number(await quickSupply.locator('[data-field=rate]').inputValue()),12.5);await quickSupply.locator('[data-field=rate]').fill('15');await button('Save and preview').click();await page.locator('.customer-document').waitFor();assert.equal(await page.locator('.customer-document thead th').count(),4);assert.match(await page.locator('.customer-document').innerText(),/Total estimate/);assert.match(await page.locator('.customer-document').innerText(),/Shop supply charge/);assert.match(await page.locator('.customer-document').innerText(),/\$30\.00/);assert.equal(await page.locator('.customer-document .document-logo').getAttribute('src'),logo64);await page.getByText('Already owned · no new purchase expense.',{exact:true}).waitFor();assert.equal(await button('Record part purchase').count(),0);const pdfCheck=await page.evaluate(async()=>{const q={id:'Q-123456789abc',issued:'2026-11-26',expires:'2026-12-26',shop:'Sample Repair',contact:'555-0100',customer:'Sample customer',vehicle:'Truck',description:'Example repair',tax:0,items:[{label:'Labor',qty:100,rate:17500}]};const f=await Q.pdf(q),p=await PDFLib.PDFDocument.load(await f.arrayBuffer());return {pages:p.getPageCount(),width:p.getPage(0).getWidth(),height:p.getPage(0).getHeight()}});assert.deepEqual(pdfCheck,{pages:1,width:612,height:792});await button('All quotes').click();
   await page.getByLabel('Show',{exact:true}).selectOption('all');await page.getByRole('heading',{name:'Fixture Motors · Quick tire check'}).waitFor();await page.getByRole('heading',{name:'Fixture Motors · Replace filter'}).waitFor();
   await page.getByLabel('Search jobs').fill('replace');assert.equal(await button('Open estimate').count(),0);await page.getByRole('link',{name:'Open work order'}).click();await page.getByText('Status: paid',{exact:true}).waitFor();
   await section('Quotes & work orders');await page.getByRole('link',{name:'Open estimate'}).click();await page.getByRole('heading',{name:'Quote preview'}).waitFor();
   assert.equal((await localSpaces())[0].books['roadshop-ledger-v1'].filter(r=>r.job).length,jobRows.length);
   await page.goto(root+'backup.html');await page.getByText('Create a complete backup',{exact:true}).waitFor();const logoBackup=await page.evaluate(async owner=>EarnKeepBackup.encode(await EarnKeepBackup.snapshot(owner)),uid);
   const backedLogo=await page.evaluate(async ({owner,backup})=>(await EarnKeepBackup.decode(backup,owner)).payload.workspaces[0].books['roadshop-profile-v2'].profile.logo,{owner:uid,backup:logoBackup});assert.equal(backedLogo,logo64);
   await page.goto(root+'workspace.html');await businessSettings();const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=60;c.height=240;return c.toDataURL('image/jpeg')});await page.locator('input[type=file][accept="image/png,image/jpeg"]').setInputFiles({name:'logo.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg.split(',')[1],'base64')});await page.waitForFunction(src=>document.querySelector('img.business-profile-logo')?.src===src,jpeg);assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].profile.logo,jpeg);
   const originalWorkspace=(await localSpaces())[0];const quickId=originalWorkspace.books['roadshop-quotes-v1'][0].id;
   await page.goto(root+'quotes.html?quote='+quickId);const portrait=page.locator('.customer-document .document-logo');await portrait.waitFor();assert.equal(await portrait.getAttribute('src'),jpeg);await portrait.evaluate(img=>img.decode());assert(await portrait.evaluate(img=>Math.abs(img.getBoundingClientRect().width/img.getBoundingClientRect().height-.25)<.02));
   await page.goto(root+'workspace.html');await businessSettings();await page.locator('input[type=file][accept="image/png,image/jpeg"]').setInputFiles({name:'invalid.png',mimeType:'image/png',buffer:Buffer.from('not a real PNG')});await page.getByText('Choose a valid PNG or JPEG, at most 4096 pixels on either side.',{exact:true}).waitFor();assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].profile.logo,jpeg);
   await button('Remove logo').click();await page.waitForFunction(()=>!document.querySelector('img.business-profile-logo'));assert.equal((await localSpaces())[0].books['roadshop-profile-v2'].profile.logo,undefined);
   await page.goto(root+'quotes.html?quote='+quickId);await page.locator('.customer-document').waitFor();assert.equal(await page.locator('.customer-document .document-logo').count(),0);
   // Restore the backed-up branding into a separate, fictional workspace with its own quote and no duplicate ledger records.
   await page.goto(root+'backup.html');await page.getByText('Create a complete backup',{exact:true}).waitFor();
   const recovered=await page.evaluate(async ({owner,backup})=>{const saved=(await EarnKeepBackup.decode(backup,owner)).payload.workspaces[0],id=crypto.randomUUID(),profile=saved.books['roadshop-profile-v2'];profile.profile.business='Logo recovery fixture';delete profile.mechanic;const quote={...saved.books['roadshop-quotes-v1'][0],id:'Q-'+crypto.randomUUID().replaceAll('-','').slice(0,12)};const w={...saved,id,name:'Logo recovery fixture',books:{'roadshop-profile-v2':profile,'roadshop-quotes-v1':[quote]}};const count=await LocalBooks.restore(owner,[w]);return {count,id,quote:quote.id,logo:(await LocalBooks.read(owner,id)).books['roadshop-profile-v2'].profile.logo}},{owner:uid,backup:logoBackup});assert.equal(recovered.count,1);assert.equal(recovered.logo,logo64);
    // Account switching opens the Ledger for completed mechanic workspaces, not the Dashboard.
    const switchMechanic=async (name,id)=>{
      await page.goto(root+'account.html?switch=1');
      await Promise.all([page.waitForURL(url=>/\/ledger(?:\.html)?$/.test(url.pathname)),button(name).click()]);
      await page.getByRole('heading',{name:'Ledger',exact:true}).waitFor();
      await page.waitForFunction(expected=>{try{return BookStore.id===expected&&!document.body.hasAttribute('data-auth-pending')}catch{return false}},id);
      assert.deepEqual(await page.evaluate(()=>({id:BookStore.id,owner:BookStore.ownerId,profile:JSON.parse(BookStore.getItem(Planning.key)).profile.business})),{id,owner:uid,profile:name});
      await dashboardNav();
      await page.getByRole('heading',{name,exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>BookStore.id),id);
    };
    await switchMechanic('Logo recovery fixture',recovered.id);
    await page.goto(root+'quotes.html?quote='+recovered.quote);await page.locator('.customer-document .document-logo').waitFor();assert.equal(await page.evaluate(()=>BookStore.id),recovered.id);assert.equal(await page.locator('.customer-document .document-logo').getAttribute('src'),logo64);await page.locator('.customer-document .document-logo').evaluate(img=>img.decode());
    await switchMechanic('Fixture '+trade,originalWorkspace.id);
    await page.goto(root+'quotes.html?quote='+quickId);await page.locator('.customer-document').waitFor();assert.equal(await page.evaluate(()=>BookStore.id),originalWorkspace.id);assert.equal(await page.locator('.customer-document .document-logo').count(),0);
    assert.equal((await localSpaces()).find(w=>w.id===recovered.id).books['roadshop-profile-v2'].profile.logo,logo64);
    assert.equal((await localSpaces()).find(w=>w.id===originalWorkspace.id).books['roadshop-profile-v2'].profile.logo,undefined);
    console.log('PASS restored mechanic logo and workspace isolation');
    await page.getByLabel('Part source (private)',{exact:true}).selectOption('purchase');await button('Save part source').click();await page.getByLabel('Actual part purchase total ($)',{exact:true}).waitFor();assert.equal(await page.getByLabel('Actual part purchase total ($)',{exact:true}).inputValue(),'12.00');page.once('dialog',d=>d.accept());await button('Record part purchase').click();await page.getByText('Purchase recorded · $12.00',{exact:false}).waitFor();assert.equal(await button('Record part purchase').count(),0);const quickRows=(await localSpaces()).find(w=>w.id===originalWorkspace.id).books['roadshop-ledger-v1'].filter(r=>r.job===quickId&&r.category==='Parts purchased');assert.equal(quickRows.length,1);assert.equal(quickRows[0].cents,1200);await page.reload();await page.getByText('Purchase recorded · $12.00',{exact:false}).waitFor();assert.equal(await button('Record part purchase').count(),0);console.log('PASS detailed and quick quote part sourcing and actual purchase posting');
    page.once('dialog',d=>d.accept());await button('Mark paid').click();await page.getByText('Payment recorded in the ledger for '+quickId+'.',{exact:true}).waitFor();await page.goto(root+'ledger.html');const billed=page.locator('#rows button').filter({hasText:quickId}).filter({hasText:'Parts billed'});await billed.click();assert.equal(await page.locator('#remove').innerText(),'Delete mistaken payment');await page.locator('#remove').click();await page.locator('#accept').click();await page.locator('#editor').waitFor({state:'hidden'});assert.equal(await billed.count(),0);assert.equal(await page.locator('#rows button').filter({hasText:quickId}).filter({hasText:'Shop supplies'}).count(),0);const correctedWorkspace=(await localSpaces()).find(w=>w.id===originalWorkspace.id);const correctedQuote=correctedWorkspace.books['roadshop-quotes-v1'].find(q=>q.id===quickId);assert.equal(correctedQuote.paid,undefined);assert.equal(correctedQuote.paymentCorrections.length,1);assert.equal(correctedWorkspace.books['roadshop-ledger-v1'].filter(r=>r.job===quickId&&r.category==='Parts purchased').length,1);await page.goto(root+'quotes.html?quote='+quickId);await button('Mark paid').waitFor();console.log('PASS ledger popup corrects quote receipt without deleting actual part purchase');
    await button('All quotes').click();const quickCard=page.locator('#cards section.card').filter({has:page.getByRole('heading',{name:'Fixture Motors · Quick tire check',exact:true})});page.once('dialog',d=>d.accept());await quickCard.getByRole('button',{name:'Delete quote',exact:true}).click();await page.getByText('Quote archived; accounting history preserved.',{exact:true}).waitFor();assert.equal(await quickCard.count(),0);await page.getByLabel('Show',{exact:true}).selectOption('removed');await quickCard.waitFor();page.once('dialog',d=>d.accept());await quickCard.getByRole('button',{name:'Restore quote',exact:true}).click();await page.getByText('Quote restored.',{exact:true}).waitFor();await quickCard.waitFor();assert.equal((await localSpaces()).find(w=>w.id===originalWorkspace.id).books['roadshop-ledger-v1'].filter(r=>r.job===quickId&&r.category==='Parts purchased').length,1);console.log('PASS quote card archive and restore');

 }
 if(job==='other'){
   const historyToggle=button('Toggle Billing history');
   await page.goto(root+'billing.html');await historyToggle.click();assert.equal(await historyToggle.getAttribute('aria-expanded'),'false');
   const reopened=await ctx.newPage();await reopened.goto(root+'billing.html');
   assert.equal(await reopened.getByRole('button',{name:'Toggle Billing history',exact:true}).getAttribute('aria-expanded'),'false');
   await reopened.close();
   await page.goto(root+'account.html?switch=1');await page.getByRole('heading',{name:'Your account'}).waitFor();await page.locator('#business').fill('Second fixture');await button('Create workspace').click();await page.getByRole('heading',{name:'Business profile'}).waitFor();
   await page.goto(root+'billing.html');assert.equal(await historyToggle.getAttribute('aria-expanded'),'true');
   assert.equal((await localSpaces()).length,2);assert.equal(((await localSpaces())[1].books['roadshop-ledger-v1']||[]).length,0);
   await page.goto(root+'account.html?switch=1');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Remove Second fixture',exact:true}).click();await page.getByText('Business removed. Its records are saved under Archived businesses.').waitFor();assert((await localSpaces())[1].books['roadshop-workspace-archive-v1']);await page.locator('#archive-section summary').click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Restore Second fixture',exact:true}).click();await page.getByText('Business restored.').waitFor();assert(!(await localSpaces())[1].books['roadshop-workspace-archive-v1']);
   await page.goto(root+'account.html?switch=1');await button('Fixture '+trade).click();await page.getByRole('heading',{name:'Fixture '+trade,exact:true}).waitFor();await page.goto(root+'billing.html');assert.equal(await historyToggle.getAttribute('aria-expanded'),'false');await page.goto(root+'reports.html');await page.getByRole('cell',{name:'$100.00',exact:true}).first().waitFor();
 }
 if(job==='truck'){
   const cached=await browser.newContext({storageState:await ctx.storageState({indexedDB:true}),serviceWorkers:'allow',viewport:{width:320,height:780},reducedMotion:'reduce'});
   try{
     await cached.route('https://*.supabase.co/**',r=>r.abort());
     const installed=await cached.newPage();
     await installed.goto(root);
     await installed.evaluate(async()=>{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready});
     await installed.waitForFunction(()=>!!navigator.serviceWorker.controller);
     await cached.setOffline(true);
     // Keep the OS offline signal consistent across navigations on headless
     // Chromium versions that reset it while the transport remains offline.
     await cached.addInitScript(()=>Object.defineProperty(navigator,'onLine',{get:()=>false}));
     await installed.goto(root+'trucking.html');
     await installed.locator('#truck-controls .ek-section-select').selectOption({label:'Trucks'});
     const toggle=installed.getByRole('button',{name:'Toggle Add truck',exact:true});
     for(const [width,theme] of [[320,'light'],[390,'dark'],[1280,'light'],[1280,'dark']]){
       await installed.setViewportSize({width,height:820});
       await installed.evaluate(t=>RoadTheme.set(t),theme);
       assert.equal(await installed.evaluate(()=>document.documentElement.dataset.theme),theme);
       const metrics=await toggle.evaluate(b=>({height:b.getBoundingClientRect().height,fits:document.documentElement.scrollWidth<=innerWidth}));
       assert(metrics.height>=44 && metrics.fits,'Card must fit viewport and keep a 44px touch target at '+width);
     }
     await toggle.click();
     await installed.reload();await installed.locator('#truck-controls .ek-section-select').selectOption({label:'Trucks'});
     assert.equal(await toggle.getAttribute('aria-expanded'),'false');
     console.log('PASS installed app offline reload, card persistence, 320/390/1280px layouts and light/dark themes');
   }finally{await cached.close()}
 }
 await page.goto(root+'admin.html');await page.getByText('Administrator access is required.').waitFor();
 await page.goto(root+'workspace.html?home=1');await page.locator('#ek-side-panel').waitFor({state:'attached'});const logoutMenu=page.locator('.ek-side-toggle');if(await logoutMenu.isVisible()&&await logoutMenu.getAttribute('aria-expanded')==='false')await logoutMenu.click();await page.getByRole('button',{name:'Log out',exact:true}).click();await page.waitForURL(url=>/\/account(?:\.html)?$/.test(url.pathname));await page.locator('#credentials').waitFor();assert.deepEqual(errors,[]);
 await ctx.close();console.log('PASS browser workflows: '+(sub||label));
}
}finally{if(browser)await browser.close();server?.kill()}
