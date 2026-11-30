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
    'promotion', config.promotion_codes and not exists(select 1 from roadshop_private.v2_redemption where user_id=p_user)
  );
end;
$function$
