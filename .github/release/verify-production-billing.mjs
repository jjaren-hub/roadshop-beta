import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [bundle, pglite] = process.argv.slice(2);
assert(bundle && pglite);
const { PGlite } = await import(pathToFileURL(resolve(pglite)));
const db = new PGlite();
const project='https://rkxfwkwxdxudzcbufcox.supabase.co';
const id='10000000-0000-4000-8000-000000000001';
const variables = new Map([['SUPABASE_URL',project],['ROADSHOP_STRIPE_LIVE_KEY','rk_live_fixture_only']]);
const routes=[];
globalThis.Deno={env:{get:key=>variables.get(key)},serve:handler=>routes.push(handler)};
let stripeCalls=0;
globalThis.fetch=async url=>{
  if (url==='https://api.stripe.com/v1/checkout/sessions') {
    ++stripeCalls;
    return Response.json({livemode:false});
  }
  throw Error('Unexpected network request');
};
const load = module => import(pathToFileURL(resolve(bundle,'shared.ts'))+'?'+module);
let checks=0;
function check(actual,expected,label){assert.deepEqual(actual,expected,label);checks++;}
async function rejects(action,error){await assert.rejects(action,error);checks++;}
try{
  const live=await load('main');
  check(live.liveEnabled(),false,'defaults locked');
  variables.set('ROADSHOP_STRIPE_LIVE_ENABLED','true');
  check(live.liveEnabled(),true,'live runtime switch');
  check(live.checkoutReady(),false,'no verified territory');
  const params={
    mode:'subscription',payment_method_collection:'always','line_items[0][price]':live.fixedPrice,
    'line_items[0][quantity]':'1','managed_payments[enabled]':'true'
  };
  await rejects(()=>live.stripe('checkout/sessions',params),/CHECKOUT_DISABLED/);
  check(stripeCalls,0,'launch gate blocks outbound request');
  variables.set('ROADSHOP_STRIPE_US_ONLY_VERIFIED','true');
  check(live.checkoutReady(),false,'legacy territory flag does not authorize covered-country launch');
  variables.delete('ROADSHOP_STRIPE_US_ONLY_VERIFIED');
  variables.set('ROADSHOP_STRIPE_ALLOW_TAX_UNCOVERED_SALES','false');
  check(live.checkoutReady(),false,'temporary exception defaults to closed');
  variables.set('ROADSHOP_STRIPE_ALLOW_TAX_UNCOVERED_SALES','true');
  check(live.checkoutReady(),true,'approved temporary exception permits Managed Payments checkout');
  variables.delete('ROADSHOP_STRIPE_LIVE_ENABLED');
  check(live.checkoutReady(),false,'temporary exception cannot enable a disabled live runtime');
  variables.set('ROADSHOP_STRIPE_LIVE_ENABLED','true');
  variables.delete('ROADSHOP_STRIPE_ALLOW_TAX_UNCOVERED_SALES');
  check(live.checkoutReady(),false,'removing the temporary exception restores the coverage requirement');
  variables.set('ROADSHOP_STRIPE_TAX_COVERAGE_VERIFIED','true');
  check(live.checkoutReady(),true,'verified tax coverage permits checkout when live runtime is enabled');
  await rejects(()=>live.stripe('charges',{}),/MANAGED_REQUIRED/);
  await rejects(()=>live.stripe('checkout/sessions',{...params,'managed_payments[enabled]':'false'}),/MANAGED_REQUIRED/);
  await rejects(()=>live.stripe('checkout/sessions',{...params,'line_items[0][price]':'price_unknown'}),/MANAGED_REQUIRED/);
  await rejects(()=>live.stripe('checkout/sessions',params),/TEST_DENIED/);
  check(stripeCalls,1,'only the valid request reached fictional Stripe');
  variables.set('SUPABASE_URL','https://rwwaejqsgtrmpzwcrfpb.supabase.co');
  check((await load('wrong-environment')).liveEnabled(),false,'beta project denied');
  variables.set('SUPABASE_URL',project);
  variables.delete('ROADSHOP_STRIPE_LIVE_KEY');
  variables.set('ROADSHOP_STRIPE_TEST_KEY','rk_test_fixture_only');
  check((await load('no-live-key')).liveEnabled(),false,'Sandbox credential unavailable');
  variables.set('ROADSHOP_STRIPE_LIVE_KEY','rk_test_fixture_only');
  check((await load('wrong-credential')).liveEnabled(),false,'test key denied');
  variables.delete('ROADSHOP_STRIPE_LIVE_ENABLED');
  check(live.checkoutReady(),false,'verified tax coverage alone cannot enable checkout');
  await import(pathToFileURL(resolve(bundle,'roadshop-commercial/index.ts')));
  await import(pathToFileURL(resolve(bundle,'roadshop-stripe-webhook/index.ts')));
  check((await routes[0](new Request(project,{method:'POST',headers:{Origin:'https://jjaren-hub.github.io'}}))).status,403,'beta origin denied');
  check((await routes[0](new Request(project,{method:'POST',headers:{Origin:'https://earnkeep.app'}}))).status,401,'missing auth denied');
  check((await routes[1](new Request(project,{method:'POST'}))).status,503,'webhook disabled by default');

  await db.exec(await readFile(new URL('../billing-beta/fixture.sql',import.meta.url),'utf8'));
  await db.exec(`
    alter table auth.users add column email text, add column email_confirmed_at timestamptz;
    alter table public.rs_promotional_access
      add primary key (user_id), add column plan text not null, add column reason text not null;
    create table public.rs_admins(user_id uuid primary key);
    create table public.rs_admin_audit(actor uuid, action text);
    grant usage on schema roadshop_private to service_role;
    grant select on public.rs_admins to service_role;
    grant select,insert,update,delete on public.rs_promotional_access to service_role;
    grant insert on public.rs_admin_audit to service_role;
  `);
  const migrationPath=resolve(bundle,'migrations');
  const files=(await readdir(migrationPath)).sort();
  const first=await readFile(resolve(migrationPath,files[0]),'utf8');
  await rejects(()=>db.exec(first),/Production billing baseline changed/);
  await db.exec('rollback');
  await db.exec('update public.rs_billing_config set checkout_enabled=false');
  for(const file of files)await db.exec(await readFile(resolve(migrationPath,file),'utf8'));
  const result=await db.query("select checkout_enabled,enforce_subscription from public.rs_billing_config where singleton");
  check(result.rows,[{checkout_enabled:false,enforce_subscription:false}],'migration leaves both controls off');
  const grants=await db.query(`select bool_and(not has_function_privilege('anon',oid,'EXECUTE')
    and not has_function_privilege('authenticated',oid,'EXECUTE')
    and has_function_privilege('service_role',oid,'EXECUTE')) as restricted, count(*)::int as count
    from pg_proc where pronamespace='public'::regnamespace and proname like 'rs_live_%'`);
  check(grants.rows,[{restricted:true,count:5}],'live RPCs remain service-only');

  await db.query(`insert into auth.users (id,created_at,is_anonymous,raw_app_meta_data,email,email_confirmed_at)
    values ($1,now(),false,'{}','driver@example.test',now())`,[id]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  async function writeAllowed(expected){
    check((await db.query('select roadshop_private.can_write() as allowed')).rows[0].allowed,expected,'write authorization');
  }
  await writeAllowed(true);
  await db.exec('update public.rs_billing_config set enforce_subscription=true');
  await writeAllowed(false);
  await db.query(`insert into public.rs_subscriptions(user_id,subscription_id,plan,status,paid_through,live_snapshot_revision)
    values($1,'sub_fixture','basic','active',now()+interval '1 hour',5)`,[id]);
  await writeAllowed(false);
  await db.exec('update public.rs_subscriptions set managed_verified_revision=5');
  await writeAllowed(true);
  await db.exec('update public.rs_subscriptions set paid_through=now()');
  await writeAllowed(false);
  await db.exec("update public.rs_subscriptions set status='trialing',trial_end=now()+interval '1 hour'");
  await writeAllowed(true);
  await db.exec("update public.rs_subscriptions set status='canceled'");
  await writeAllowed(false);
  await rejects(()=>db.query("select public.rs_live_checkout_reserve($1,'basic')",[id]),/CHECKOUT_DISABLED/);
  const adminId='10000000-0000-4000-8000-000000000002';
  await db.query('insert into public.rs_admins values ($1)',[adminId]);
  const manage=(actor,operation,email='driver@example.test',date=null)=>
    db.query('select public.rs_admin_free_access($1,$2,$3,$4) as result',[actor,operation,email,date])
      .then(r=>r.rows[0].result.access);
  const security=await db.query(`
    select
      not has_function_privilege('authenticated','public.rs_admin_free_access(uuid,text,text,date)','execute') as client_blocked,
      not has_function_privilege('authenticated','roadshop_private.resolve_free_access_account(text)','execute') as private_blocked
  `);
  check(security.rows,[{client_blocked:true,private_blocked:true}],'clients cannot execute the grant or email lookup');
  await db.exec('set role service_role');
  try{
    await rejects(()=>manage(id,'grant'),/ADMIN_DENIED/);
    await rejects(()=>manage(adminId,'grant','unknown@example.test'),/CONFIRMED_ACCOUNT_REQUIRED/);
    await rejects(()=>manage(adminId,'grant','driver@example.test','2000-01-01'),/INVALID_ACCESS_DATE/);
    check(await manage(adminId,'grant','Driver@Example.test'),{permanent:true,throughDate:null},'permanent access bound to an exact confirmed email');
  }finally{await db.exec('reset role');}
  await writeAllowed(true);
  await db.exec("update public.rs_promotional_access set until_at=now()-interval '1 second'");
  await writeAllowed(false);
  await db.exec('set role service_role');
  try{
    check(await manage(adminId,'check'),null,'expired grants are inactive');
    const date='2099-12-31';
    check(await manage(adminId,'grant','driver@example.test',date),{permanent:false,throughDate:date},'dated grant through the selected UTC day');
  }finally{await db.exec('reset role');}
  await writeAllowed(true);
  await db.exec('set role service_role');
  try{check(await manage(adminId,'revoke'),null,'revoke removes free access');}
  finally{await db.exec('reset role');}
  await writeAllowed(false);
  console.log('PASS '+checks+' production environment, rollout and entitlement assertions');
}finally{await db.close();}
