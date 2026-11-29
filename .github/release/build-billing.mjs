// Build the production binding from the provider-tested billing implementation.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const output = process.argv[2];
assert(output, 'Pass a new billing output directory');
const source = new URL('../billing-beta/', import.meta.url);
const read = name => readFile(new URL(name, source), 'utf8');
const productionURL = 'https://rkxfwkwxdxudzcbufcox.supabase.co';
const price = 'price_1UgO5iPsiF1luf0LkC9mV0pl';
const replace = (body, existing, next) => {
  assert(body.includes(existing), 'Billing source contract drift: ' + existing);
  return body.replace(existing, next);
};
async function write(name, body) {
  assert(!/rwwaejqsgtrmpzwcrfpb|ROADSHOP_STRIPE_TEST_|earnkeep_subscription_beta|\.github\.io/.test(body), 'Beta binding in ' + name);
  const path = join(output, name);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
}
await mkdir(output);

let shared = await read('shared.ts');
shared = shared.slice(shared.indexOf('export const UUID='));
shared = `const env=(key:string)=>Deno.env.get(key)||'';
export const app='https://earnkeep.app/';
export const base=env('SUPABASE_URL');
export const anon=env('SUPABASE_ANON_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY');
export const fixedPrice='${price}';
const stripeKey=env('ROADSHOP_STRIPE_LIVE_KEY');
export const productionProject=base==='${productionURL}';
export const liveEnabled=()=>productionProject&&env('ROADSHOP_STRIPE_LIVE_ENABLED')==='true'
  &&/^(sk|rk)_live_/.test(stripeKey);
export const checkoutReady=()=>liveEnabled()&&(
  env('ROADSHOP_STRIPE_TAX_COVERAGE_VERIFIED')==='true'||
  env('ROADSHOP_STRIPE_ALLOW_TAX_UNCOVERED_SALES')==='true'
);
export function requireBillingLive(mode:unknown){
  if(mode!=='live'||!liveEnabled())throw Error('CHECKOUT_DISABLED');
}
export function portalConfig(){
  const id=env('ROADSHOP_STRIPE_LIVE_PORTAL_CONFIGURATION');
  if(!/^bpc_[A-Za-z0-9]+$/.test(id))throw Error('CHECKOUT_DISABLED');
  return id;
}
` + shared.replaceAll('rs_beta_', 'rs_live_').replaceAll("livemode!==false","livemode!==true")
  .replaceAll("livemode===false","livemode===true").replaceAll('requireManaged(subscription,false)','requireManaged(subscription,true)');
shared = replace(shared,"if(!testEnabled())throw Error('TEST_DISABLED');","if(!liveEnabled())throw Error('CHECKOUT_DISABLED');");
shared = replace(shared,"if(j.livemode===true||j.data?.some((x:any)=>x.livemode===true))throw Error('LIVE_DENIED');","if(j.livemode===false||j.data?.some((x:any)=>x.livemode===false))throw Error('TEST_DENIED');");
shared = replace(shared,"if(params)validateStripeWrite(path,params);","if(params){validateStripeWrite(path,params);if(path==='checkout/sessions'&&!checkoutReady())throw Error('CHECKOUT_DISABLED');}");
shared = replace(shared,"!/^price_[A-Za-z0-9_]+$/.test(params['line_items[0][price]']||'')","params['line_items[0][price]']!==fixedPrice");
shared = replace(shared,"const params=new URLSearchParams({customer,status:'all',limit:'100','expand[]':'data.test_clock'});","const params=new URLSearchParams({customer,status:'all',limit:'100'});");
shared = replace(shared,"if(subscription&&(!plan||","if(subscription&&(price!==fixedPrice||!plan||");
shared = replace(shared,"  if(clock&&(clock.livemode!==true||clock.status!=='ready'||!iso(clock.frozen_time)))throw Error('MANUAL_REVIEW');","  if(clock)throw Error('MANUAL_REVIEW');");
shared = replace(shared,"p_test_clock_at:iso(clock?.frozen_time)","p_test_clock_at:null");
await write('shared.ts', shared.replaceAll('beta_snapshot_revision','live_snapshot_revision')
  .replace('Checkout disabled during beta','Billing is currently unavailable')
  .replace("LIVE_DENIED:[503,'Live billing is blocked']","TEST_DENIED:[503,'Sandbox response rejected']"));

let commercial = await read('roadshop-commercial/index.ts');
commercial = commercial.replace('testEnabled,billingEligible,requireBillingBeta','liveEnabled,checkoutReady,requireBillingLive,fixedPrice,portalConfig')
  .replaceAll('isolatedBeta','productionProject').replaceAll('rs_beta_','rs_live_')
  .replaceAll('requireBillingBeta(u,b.mode)','requireBillingLive(b.mode)')
  .replaceAll('price.livemode!==false','price.livemode!==true').replaceAll('requireManaged(session,false)','requireManaged(session,true)');
commercial = replace(commercial,"&enabled=eq.true&order=amount_cents","&enabled=eq.true&code=eq.basic&order=amount_cents");
commercial = replace(commercial,"promo=await first('rs_promotional_access?select=plan,until_at&user_id=eq.'+id)","promo=null");
commercial = replace(commercial,"promo:promo&&Date.parse(promo.until_at)>Date.now()?promo:null,trialEligible:billingEligible(u)&&","promo,trialEligible:");
commercial = replace(commercial,"checkoutEnabled:billingEligible(u)&&!!c.checkout_enabled&&testEnabled(),checkoutMode:'test'","checkoutEnabled:!!c.checkout_enabled&&checkoutReady(),billingEnabled:liveEnabled(),checkoutMode:'live'");
commercial = replace(commercial,"if(!c.checkout_enabled)throw Error('CHECKOUT_DISABLED');","if(!c.checkout_enabled||!checkoutReady())throw Error('CHECKOUT_DISABLED');");
commercial = replace(commercial,"const price=await stripe('prices/'+encodeURIComponent(r.price));","if(r.price!==fixedPrice)throw Error('UNKNOWN_PRICE');const price=await stripe('prices/'+encodeURIComponent(r.price));");
commercial = replace(commercial,"allow_promotion_codes:String(!!r.promotion)","allow_promotion_codes:'false'");
commercial = replace(commercial,"{customer:s.customer_id,return_url:","{customer:s.customer_id,configuration:portalConfig(),return_url:");
commercial = replace(commercial,"if(a==='adminPromo'){","if(a==='adminPromo')throw Error('INVALID_REQUEST');\nif(false){");
commercial = commercial.replace(/^if\(false\)\{.*\n/m,'');
await write('roadshop-commercial/index.ts', commercial.replaceAll('beta_snapshot_revision','live_snapshot_revision'));

let webhook = (await read('roadshop-stripe-webhook/index.ts'))
  .replaceAll('testEnabled','liveEnabled').replaceAll('ROADSHOP_STRIPE_TEST_WEBHOOK_SECRET','ROADSHOP_STRIPE_LIVE_WEBHOOK_SECRET')
  .replaceAll('livemode!==false','livemode!==true').replace('Test webhook disabled','Live webhook disabled')
  .replace('Live event rejected','Test event rejected');
await write('roadshop-stripe-webhook/index.ts', webhook);

let initial = (await read('01-billing.sql')).replaceAll('rs_beta_','rs_live_')
  .replaceAll('beta_snapshot_revision','live_snapshot_revision');
const proof = (await read('02-managed-proof.sql')).replaceAll('rs_beta_','rs_live_')
  .replaceAll('beta_snapshot_revision','live_snapshot_revision');
let writePolicy = (await read('03-managed-write.sql')).replaceAll('beta_snapshot_revision','live_snapshot_revision');
initial = replace(initial,"where id = p_user and not is_anonymous\n      and raw_app_meta_data -> 'earnkeep_subscription_beta' = 'true'::jsonb;","where id = p_user and not is_anonymous;");
initial = replace(initial,"if not config.checkout_enabled or plan.stripe_price is null then",`if not config.checkout_enabled or plan.stripe_price is distinct from '${price}' then`);
const guard = `do $$
begin
  if not exists (select 1 from public.rs_billing_config where singleton and not checkout_enabled and not enforce_subscription)
    or exists (select 1 from public.rs_subscriptions where customer_id is not null or subscription_id is not null)
    then raise exception 'Production billing baseline changed; reconcile before migration';
  end if;
end;
$$;`;
initial = initial.replace('begin;',()=> 'begin;\n'+guard);
writePolicy = replace(writePolicy,`    (not c.enforce_subscription and
      (u.raw_app_meta_data->'earnkeep_subscription_beta') is distinct from 'true'::jsonb)`,'    not c.enforce_subscription');
writePolicy = replace(writePolicy,"          > coalesce(s.test_clock_at,now())","          > now()");
writePolicy = replace(writePolicy,"    or exists (select 1 from public.rs_promotional_access p where p.user_id=u.id and p.until_at>now())\n","");
writePolicy = writePolicy.replace(/-- Leave shared[^\n]*\n-- beta users[^\n]*\n/,'');
for (const [name, body] of [['01-ledger',initial],['02-proof',proof],['03-write-policy',writePolicy]]) {
  await write('migrations/'+name+'.sql', body);
}
console.log('Prepared production-bound functions and three gated migrations');
