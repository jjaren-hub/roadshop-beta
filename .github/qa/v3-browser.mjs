import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const root=process.env.EARNKEEP_TEST_URL;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
try {
 for(const width of [360,768,1280]){
  const p=await browser.newPage({viewport:{width,height:800}});
  const external=[];p.on('request',r=>{if(!r.url().startsWith(root))external.push(r.url());});
  await p.goto(root+'demo.html');
  const frame=p.frameLocator('iframe');
  for(const key of ['truck','mechanic','general']){
   await frame.locator('#industry').selectOption(key);
   const before=await frame.locator('#metrics').innerText();
   await frame.getByLabel('Description').fill('Fixture income');await frame.getByLabel('Amount ($)').fill('125.00');
   await frame.getByRole('button',{name:'Add transaction'}).click();
   assert.notEqual(await frame.locator('#metrics').innerText(),before);
   await frame.getByRole('button',{name:'Reset this demo'}).click();
   assert.equal(await frame.locator('#metrics').innerText(),before);
  }
  assert.equal(await frame.locator('body').evaluate(()=>{try{return !!localStorage}catch{return false}}),false);
  assert.equal(await frame.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(external,[]);
  await p.goto(root);await p.getByRole('link',{name:'Explore Live Demo'}).waitFor();
  await p.locator('.privacy-card').getByText('Your personal Google Drive',{exact:true}).waitFor();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(await p.evaluate(()=>[new Date(2026,10,30),new Date(2026,11,1),new Date(2027,0,1)].map(seasonalBanner)),['earnkeep-banner.webp','holiday.webp','earnkeep-banner.webp']);
  await p.close();
 }
 console.log('PASS V3 demo interactions, origin isolation, reset, layout and December transitions');
} finally {await browser.close();}
