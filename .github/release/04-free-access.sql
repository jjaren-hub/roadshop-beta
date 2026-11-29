-- Access grants are independent of Stripe and tied to confirmed EarnKeep accounts.
create or replace function roadshop_private.resolve_free_access_account(p_email text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when count(*) = 1 then min(id::text)::uuid end
  from auth.users
  where lower(email) = lower(p_email)
    and email_confirmed_at is not null and not is_anonymous;
$$;

revoke execute on function roadshop_private.resolve_free_access_account(text) from public, anon, authenticated;
grant execute on function roadshop_private.resolve_free_access_account(text) to service_role;

create or replace function public.rs_admin_free_access(
  p_actor uuid, p_operation text, p_email text, p_through date default null
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  email text := lower(btrim(p_email));
  account_id uuid;
  expiration timestamptz;
begin
  if not exists (select 1 from public.rs_admins where user_id=p_actor) then
    raise exception 'ADMIN_DENIED';
  end if;

  if p_operation is null or p_operation not in ('check','grant','revoke')
    or email is null or length(email)>254 or email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or (p_operation <> 'grant' and p_through is not null) then
    raise exception 'INVALID_REQUEST';
  end if;

  account_id := roadshop_private.resolve_free_access_account(email);
  if account_id is null then
    raise exception 'CONFIRMED_ACCOUNT_REQUIRED';
  end if;

  if p_operation = 'grant' then
    if p_through is null then
      expiration := 'infinity'::timestamptz;
    else
      if not isfinite(p_through) or p_through < (now() at time zone 'UTC')::date then
        raise exception 'INVALID_ACCESS_DATE';
      end if;
      expiration := (p_through + 1)::timestamp at time zone 'UTC';
    end if;

    insert into public.rs_promotional_access as existing (user_id,until_at,plan,reason)
    values (account_id,expiration,'basic','complimentary-access')
    on conflict (user_id) do update set until_at=excluded.until_at
      where existing.reason='complimentary-access' and existing.plan='basic';
    if not found then
      raise exception 'LEGACY_ACCESS_EXISTS';
    end if;
  elsif p_operation = 'revoke' then
    delete from public.rs_promotional_access
    where user_id=account_id and plan='basic' and reason='complimentary-access';
  end if;

  if p_operation <> 'check' then
    insert into public.rs_admin_audit (actor,action)
    values (p_actor,'free_access_' || p_operation || ':' || account_id::text);
  end if;

  select until_at into expiration from public.rs_promotional_access
  where user_id=account_id and plan='basic' and reason='complimentary-access' and until_at>now();

  return jsonb_build_object(
    'email',email,
    'access',case when expiration is null then null else jsonb_build_object(
      'permanent',not isfinite(expiration),
      'throughDate',case when isfinite(expiration) then (expiration at time zone 'UTC')::date - 1 end
    ) end
  );
end;
$$;

revoke execute on function public.rs_admin_free_access(uuid,text,text,date) from public, anon, authenticated;
grant execute on function public.rs_admin_free_access(uuid,text,text,date) to service_role;

CREATE OR REPLACE FUNCTION roadshop_private.can_write()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists (
  select 1 from auth.users u cross join public.rs_billing_config c
  where u.id=auth.uid() and not u.is_anonymous and c.singleton and (
    not c.enforce_subscription
    or exists (
      select 1 from public.rs_promotional_access p
      where p.user_id=u.id and p.plan='basic' and p.reason='complimentary-access' and p.until_at>now()
    )
    or exists (
      select 1 from public.rs_subscriptions s
      where s.user_id=u.id and s.plan='basic' and s.subscription_id is not null
        and s.managed_verified_revision=s.live_snapshot_revision
        and case when s.status='trialing' then s.trial_end
                 when s.status in ('active','past_due','unpaid') then s.paid_through end
          > now()
    )
  )
);
$function$;
