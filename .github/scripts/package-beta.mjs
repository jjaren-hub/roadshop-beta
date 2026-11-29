// Materialize only the tested public beta shell into a new output directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';

const output=process.argv[2];
assert(output,'Pass a new output directory');
const environment=process.argv[3]||'beta';
assert(['beta','production'].includes(environment),'Unknown environment');
const production=environment==='production';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const worker=await readFile('sw.js','utf8');
const assets=JSON.parse(worker.match(/const files = (\[[^\n]+\]);/)[1].replaceAll("'",'"'));
const paths=[...new Set(['sw.js','data/eia-diesel.json',...assets.map(asset=>asset.slice(2).split('?')[0]||'index.html')])].filter(path=>!production||!path.startsWith('subscription-preview.')).sort();
assert((await readFile('cloud/config.js','utf8')).includes('rwwaejqsgtrmpzwcrfpb.supabase.co'),'Expected dedicated beta configuration');
execFileSync('git',['diff','--quiet','HEAD','--',...paths]);
await mkdir(output);
const hashes={};
for(const path of paths){
  assert(/^[\w./-]+$/.test(path)&&!path.startsWith('/')&&!path.includes('..'));
  let bytes=await readFile(path);
  if(production)bytes=Buffer.from(await productionAsset(path,bytes));
  if(['sw.js','quote-update.js'].includes(path)){
    const original=bytes.toString();
    const stamped=path==='sw.js'?original.replace(/const CACHE = 'roadshop-earnkeep-beta-[^']+';/,"const CACHE = 'roadshop-earnkeep-"+environment+"-"+revision+"';"):
      original.replace(/const build='[^']+';/,"const build='"+revision+"';");
    assert(stamped!==original,'Missing beta build marker in '+path);
    bytes=Buffer.from(stamped);
  }
  const destination=join(output,path);
  await mkdir(dirname(destination),{recursive:true});
  await writeFile(destination,bytes);
  hashes[path]=createHash('sha256').update(bytes).digest('hex');
}
if(production){
  const headers=await readFile(new URL('../release/headers.production',import.meta.url));
  await writeFile(join(output,'_headers'),headers);
  hashes._headers=createHash('sha256').update(headers).digest('hex');
}
await writeFile(join(output,'release.json'),JSON.stringify({environment,revision,sha256:hashes},null,2)+'\n');
console.log('Packaged '+paths.length+' '+environment+' assets at '+revision);


async function productionAsset(path,bytes){
  if(path==='cloud/config.js')return readFile(new URL('../release/cloud-config.production.js',import.meta.url));
  if(!/\.(?:js|html|css|webmanifest)$/.test(path))return bytes;
  let source=bytes.toString();
  if(path==='sw.js')source=source.replace(/'\.\/subscription-preview\.[a-z]+',/g,'');
  if(path.endsWith('.html'))source=source
    .replace(/\s*(?:· )?<a href="subscription-preview.html">[^<]*<\/a>/g,'')
    .replace('<p></p>','')
    .replace(' Beta checkout is test-only.','')
    .replace('<p>Beta preview: no live payments through this page. Test checkout is available only when configured.</p>','')
    .replace('Secure test checkout','Secure checkout');
  if(path==='cloud/commercial.js'){
    const start=source.indexOf('const isBeta='),end=source.indexOf('async function call(',start);
    assert(start>=0&&end>start,'Billing profile markers missing');
    source=source.slice(0,start)+
      "const enrolled=user=>Boolean(user?.id&&!user.is_anonymous);\n"+
      source.slice(end);
    source=source.replace('if(!enrolled(user))return true;', "if(!enrolled(user)||window.location?.origin!=='https://earnkeep.app')return false;");
    source=source.replace('return await current()&&(paidAccess(status.subscription)||Date.parse(status.promo?.until_at)>Date.now());',
      'return await current()&&access(status);');
    source=source.replace('function access(s){return !s?.enforcement||paidAccess(s.subscription)||Date.parse(s.promo?.until_at)>Date.now()}',
      String.raw`function access(s){
 return s?.enforcement===false||paidAccess(s?.subscription)||
   s?.promo?.permanent===true||Date.parse(s?.promo?.expiresAt)>Date.now();
}`);
    source=source.replace("const until=Object.hasOwn(subscription,'paidThrough')?paidThrough:periodEnd;",'const until=paidThrough;');
    source=source.replace("(info.checkoutMode===undefined||info.checkoutMode==='test')","info.checkoutMode==='live'");
    source=source.replace("if(!testEnabled(data.user,info))","if(action==='checkout'?!testEnabled(data.user,info):!enrolled(data.user)||info.billingEnabled!==true||info.checkoutMode!=='live')");
    source=source.replaceAll('cs_test_','cs_live_').replaceAll('test_[A-Za-z0-9_-]','live_[A-Za-z0-9_-]').replaceAll('result.livemode!==true','result.livemode!==false');
    source=source.replaceAll('verified test session','verified billing session').replace('Stripe test mode is not configured for this beta account.','Subscription billing is unavailable.');
    source=source.replace('readOnly,isBeta,enrolled','readOnly,enrolled');
  }
  if(['cloud/commercial.js','commercial.js','subscribe.js'].includes(path)){
    source=source.replaceAll("mode:'test'","mode:'live'").replaceAll('testEnabled','checkoutEnabled').replaceAll('testSession','billingSession')
      .replaceAll(' (test mode)','').replaceAll('-day test trial','-day trial')
      .replaceAll('Test checkout is unavailable for this beta account.','Checkout is currently unavailable.')
      .replaceAll('Checkout is in test mode.','Checkout is hosted by Stripe.')
      .replaceAll('Open Stripe TEST checkout? No real payment will be charged.','Continue to secure Stripe Checkout?')
      .replaceAll('Open Stripe TEST checkout? Do not enter real payment details.','Continue to secure Stripe Checkout?')
      .replaceAll('Load test invoice history','Load invoice history').replace('MRR (test mode; excludes discounts)','MRR (excludes discounts)')
      .replace("el(c,'p',C.enrolled(viewer)?'Beta subscription write-access rules apply to this account. Exports remain available.':'Beta access is free for this account.');",'');
  }
  if(path==='commercial.js')source=source.replace("if(enabled)await C.call('refresh'","if(info.billingEnabled)await C.call('refresh'")
    .replace('portal.disabled=!enabled','portal.disabled=!info.billingEnabled')
    .replace('invoices.disabled=!enabled','invoices.disabled=!info.billingEnabled')
    .replace('resume.disabled=!enabled','resume.disabled=!info.billingEnabled')
    .replace('async function administration(){',String.raw`function freeAccessAdmin(){
 const c=card(root,'Free access');
 el(c,'p','Grant editing access to a confirmed EarnKeep account. Grants do not change any existing Stripe subscription.');
 const email=field(c,'Account email','','email');email.required=true;email.maxLength=254;
 const duration=field(c,'Access duration','permanent','text',[['permanent','Permanent'],['date','Through a date']]);
 const dateField=el(c,'div');
 const through=field(dateField,'Last day of access (UTC)','','date');through.required=true;through.min=new Date().toISOString().slice(0,10);
 const toggleDate=()=>{dateField.hidden=duration.value!=='date'};
 duration.onchange=toggleDate;toggleDate();
 const result=el(c,'p');result.setAttribute('role','status');
 async function change(operation){
  result.textContent='';
  if(!email.reportValidity())return;
  const account=email.value.trim();
  const dated=operation==='grant'&&duration.value==='date';
  if(dated&&!through.reportValidity())return;
  const throughDate=dated?through.value:null;
  if(operation==='grant'&&!confirm('Grant '+(dated?'free access through '+throughDate+' (UTC)':'permanent free access')+' to '+account+'?'))return;
  if(operation==='revoke'&&!confirm('Revoke free access for '+account+'?'))return;
  const updated=await C.call('adminFreeAccess',{email:account,operation,throughDate});
  const access=updated.access;
  const description=access?(access.permanent?'Permanent free access':'Free access through '+access.throughDate+' (UTC)'):'No active free access';
  result.textContent=updated.email+' · '+description;
 }
 btn(c,'Check access',()=>change('check'));
 btn(c,'Grant free access',()=>change('grant')).className='primary';
 btn(c,'Revoke free access',()=>change('revoke'));
}
async function administration(){`)
    .replace(/^const p=card\(root,'Promotional access'\);.*$/m,'freeAccessAdmin();')
    .replace("if(info.promo)metric(c,'Promotional access until',new Date(info.promo.until_at).toLocaleDateString());",
      "if(info.promo)metric(c,'Free access',info.promo.permanent?'Permanent':'Through '+new Date(Date.parse(info.promo.expiresAt)-86400000).toISOString().slice(0,10)+' (UTC)');")
    .replace("if(!enabled)el(p,'p','Checkout is currently unavailable.');",
      "if(info.promo)el(p,'p','Free access is active for your account.');else if(!enabled)el(p,'p','Checkout is currently unavailable.');");
  assert(!/rwwaejqsgtrmpzwcrfpb|earnkeep_subscription_beta|subscription-preview\.|cs_test_|roadshop-beta\//.test(source),'Beta surface in '+path);
  return source;
}
