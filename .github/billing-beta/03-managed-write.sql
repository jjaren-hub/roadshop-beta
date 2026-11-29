begin;
-- Updating the existing SQL predicate preserves its callers and current grants.
-- Leave shared configuration untouched. When enforcement is off, only enrolled
-- beta users follow the subscription policy, as on the beta client.
create or replace function roadshop_private.can_write()
returns boolean language sql stable security definer set search_path = '' as $$
select exists (
  select 1 from auth.users u cross join public.rs_billing_config c
  where u.id=auth.uid() and not u.is_anonymous and c.singleton and (
    (not c.enforce_subscription and
      (u.raw_app_meta_data->'earnkeep_subscription_beta') is distinct from 'true'::jsonb)
    or exists (
      select 1 from public.rs_subscriptions s
      where s.user_id=u.id and s.plan='basic' and s.subscription_id is not null
        and s.managed_verified_revision=s.beta_snapshot_revision
        and case when s.status='trialing' then s.trial_end
                 when s.status in ('active','past_due','unpaid') then s.paid_through end
          > coalesce(s.test_clock_at,now())
    )
    or exists (select 1 from public.rs_promotional_access p where p.user_id=u.id and p.until_at>now())
  )
);
$$;
revoke all on function roadshop_private.can_write() from public,anon;
grant execute on function roadshop_private.can_write() to authenticated;
commit;
