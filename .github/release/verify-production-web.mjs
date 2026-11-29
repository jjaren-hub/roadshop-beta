import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
const root = process.argv[2];
assert(root, 'Provide the packaged web directory');
const read = file => readFile(join(root,file), 'utf8');
const manifest = JSON.parse(await read('release.json'));
const {revision,sha256} = manifest;
assert.equal(manifest.environment,'production');
assert.match(revision,/^[a-f0-9]{40}$/);
const actual = (await readdir(root,{recursive:true,withFileTypes:true}))
  .filter(entry=>entry.isFile()).map(entry=>join(entry.parentPath,entry.name).slice(root.length+1))
  .filter(name=>name!=='release.json').sort();
assert.deepEqual(actual,Object.keys(sha256).sort());
for(const path of actual){
  const bytes=await readFile(join(root,path));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256[path],path);
  assert(!path.startsWith('subscription-preview.'));
  if(/\.(js|html|css)$/.test(path))assert.doesNotMatch(bytes.toString(),/rwwaejqsgtrmpzwcrfpb|cs_test_|subscription-preview\.|earnkeep_subscription_beta|whsec_[A-Za-z0-9]{15,}|(?:sk|rk)_(?:test|live)_[A-Za-z0-9]{15,}/);
}
assert((await read('sw.js')).includes('roadshop-earnkeep-production-'+revision));
assert((await read('quote-update.js')).includes("const build='"+revision+"'"));
assert((await read('_headers')).includes('https://rkxfwkwxdxudzcbufcox.supabase.co'));
console.log('PASS '+actual.length+' production asset hashes, build identifiers, CSP and simulation exclusion');

const user={id:'fictional-user'};
const endpoint={status:'active',plan:'basic',paidThrough:new Date(Date.now()+60000).toISOString()};
let status={enforcement:false,checkoutEnabled:false,checkoutMode:'live',subscription:null};
let nextUrl,signOut;
const cloudClient={
  auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}}),
    onAuthStateChange:fn=>{signOut=fn}},
  functions:{invoke:async(action,{body})=>{
    assert.equal(action,'roadshop-commercial');
    if(body.action==='status')return {data:status};
    assert.equal(body.mode,'live');
    return {data:{url:nextUrl}};
  }}
};
const window={location:{origin:'https://earnkeep.app'},cloudClient};
const navigator={onLine:true};
runInNewContext(await read('cloud/commercial.js'),{window,cloudClient,navigator,URL,setTimeout,clearTimeout});
const policy=window.RoadCommercial;
assert.equal(await policy.canWrite(user),true);
status={...status,enforcement:true};
assert.equal(await policy.canWrite(user),false);
status={...status,promo:{permanent:true,expiresAt:null}};
assert.equal(await policy.canWrite(user),true);
status={...status,promo:{permanent:false,expiresAt:new Date(Date.now()+60000).toISOString()}};
assert.equal(await policy.canWrite(user),true);
status={...status,promo:{permanent:false,expiresAt:new Date(Date.now()-60000).toISOString()}};
assert.equal(await policy.canWrite(user),false);
status={...status,promo:null,subscription:endpoint};
assert.equal(await policy.canWrite(user),true);
status={...status,subscription:{...endpoint,paidThrough:null}};
assert.equal(await policy.canWrite(user),false);
status={...status,subscription:{...endpoint,status:'canceled'}};
assert.equal(await policy.canWrite(user),false);
status={...status,subscription:endpoint};
navigator.onLine=false;
assert.equal(await policy.canWrite(user),false);
navigator.onLine=true;
window.location.origin='https://wrong.invalid';
assert.equal(await policy.canWrite(user),false);
window.location.origin='https://earnkeep.app';
status={...status,billingEnabled:true,subscription:{...endpoint,hasCustomer:true}};
nextUrl='https://billing.stripe.com/p/session/live_fixture';
assert.equal(await policy.billingSession('portal',user.id),nextUrl);
nextUrl='https://billing.stripe.com/p/session/test_fixture';
await assert.rejects(()=>policy.billingSession('portal',user.id),/verified billing session/);
status={...status,checkoutEnabled:false,subscription:{status:'none'}};
await assert.rejects(()=>policy.billingSession('checkout',user.id,'basic'),/unavailable/);
status={...status,checkoutEnabled:true,plans:[{code:'basic',interval:'month',amount_cents:499}]};
nextUrl='https://checkout.stripe.com/c/pay/cs_live_fixture';
assert.equal(await policy.billingSession('checkout',user.id,'basic'),nextUrl);
nextUrl='https://checkout.stripe.com/c/pay/cs_test_fixture';
await assert.rejects(()=>policy.billingSession('checkout',user.id,'basic'),/verified billing session/);
signOut('SIGNED_OUT',null);
assert.equal(policy.status,null);
console.log('PASS 16 packaged production billing client assertions');
