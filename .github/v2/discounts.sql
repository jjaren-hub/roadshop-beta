alter table roadshop_private.v2_campaign add column stripe_coupon text check(stripe_coupon is null or (stripe_coupon ~ '^[A-Za-z0-9_-]{1,64}$' and trial_days=7));
alter table roadshop_private.v2_redemption add column stripe_coupon text;
create or replace function roadshop_private.v2_claim(uid uuid, promo text) returns void language plpgsql security definer set search_path='' as $$
declare c roadshop_private.v2_campaign; identity_key text;
begin
 if promo is null or promo !~ '^[A-Z0-9_-]{3,32}$' then return; end if;
 select encode(sha256(convert_to(lower(trim(u.email)),'UTF8')),'hex') into identity_key
 from auth.users u where u.id=uid and u.email_confirmed_at is not null and not u.is_anonymous
 and u.created_at>=now()-interval '1 day';
 if identity_key is null or exists(select 1 from public.rs_subscriptions where user_id=uid and (trial_used or subscription_id is not null or attempt_until>now())) then return; end if;
 select * into c from roadshop_private.v2_campaign where code=promo and active
 and starts<=(select created_at from auth.users where id=uid) and now()>=starts and now()<ends and used<capacity for update;
 if not found then return; end if;
 insert into roadshop_private.v2_redemption(user_id,identity_hash,campaign,trial_days,stripe_coupon)
 values(uid,identity_key,c.id,c.trial_days,c.stripe_coupon) on conflict do nothing;
 if found then update roadshop_private.v2_campaign set used=used+1 where id=c.id; end if;
end $$;
create or replace function public.v2_campaign_admin(p_action text,p_data jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rs_admins where user_id=auth.uid()) then raise insufficient_privilege;end if;
 if p_action='create' then
 insert into roadshop_private.v2_campaign(code,name,description,starts,ends,capacity,trial_days,stripe_coupon)
 values(upper(trim(p_data->>'code')),trim(p_data->>'name'),coalesce(p_data->>'description',''),(p_data->>'starts')::timestamptz,(p_data->>'ends')::timestamptz,(p_data->>'capacity')::int,(p_data->>'trial_days')::int,nullif(trim(p_data->>'stripe_coupon'),''));
 elsif p_action='toggle' then update roadshop_private.v2_campaign set active=(p_data->>'active')::boolean where id=(p_data->>'id')::uuid;
 elsif p_action<>'list' then raise exception 'Unknown action'; end if;
 return coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'visits',(select coalesce(sum(visits),0) from roadshop_private.v2_visits where campaign=c.id),
 'trials',(select count(trial_at) from roadshop_private.v2_redemption where campaign=c.id),
 'paid',(select count(paid_at) from roadshop_private.v2_redemption where campaign=c.id)) order by c.starts desc)
 from roadshop_private.v2_campaign c),'[]'::jsonb);
end $$;
CREATE OR REPLACE FUNCTION public.rs_beta_checkout_reserve(p_user uuid, p_plan text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  config public.rs_billing_config%rowtype;
  plan public.rs_plans%rowtype;
  subscription public.rs_subscriptions%rowtype;
  born timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text, 9));
  select created_at into born from auth.users
    where id = p_user and not is_anonymous
      and raw_app_meta_data -> 'earnkeep_subscription_beta' = 'true'::jsonb;
  if not found then raise exception 'USER_DENIED'; end if;

  select * into strict config from public.rs_billing_config where singleton;
  select * into plan from public.rs_plans
    where code = p_plan and code = 'basic' and enabled and amount_cents = 499 and interval = 'month';
  if not config.checkout_enabled or plan.stripe_price is null then
    raise exception 'CHECKOUT_DISABLED';
  end if;

  insert into public.rs_subscriptions(user_id) values (p_user) on conflict do nothing;
  select * into strict subscription from public.rs_subscriptions
    where user_id = p_user for update;
  if subscription.status not in ('none', 'canceled', 'incomplete_expired') then
    raise exception 'MANAGE_EXISTING';
  end if;

  if subscription.attempt_until > now() then
    if subscription.attempt_plan <> p_plan then raise exception 'CHECKOUT_PENDING'; end if;
  else
    update public.rs_subscriptions set
      attempt = gen_random_uuid(),
      attempt_plan = p_plan,
      attempt_until = date_trunc('second', now() + interval '60 minutes'),
      attempt_trial = case
        when config.trial_enabled and not subscription.trial_used
          and born >= config.eligible_from and config.trial_days = 7 then coalesce((select r.trial_days from roadshop_private.v2_redemption r where r.user_id=p_user),7)
        else 0
      end
      where user_id = p_user returning * into subscription;
  end if;
  return jsonb_build_object(
    'attempt', subscription.attempt,
    'expires', extract(epoch from subscription.attempt_until)::bigint,
    'trial', subscription.attempt_trial,
    'customer', subscription.customer_id,
    'price', plan.stripe_price,
    'amount', plan.amount_cents,
    'interval', plan.interval,
    'campaign_coupon', (select stripe_coupon from roadshop_private.v2_redemption where user_id=p_user and not subscription.trial_used and subscription.subscription_id is null),
    'promotion', config.promotion_codes and not exists(select 1 from roadshop_private.v2_redemption where user_id=p_user)
  );
end;
$function$
