begin;

-- Legacy rows carry no proof. A legacy writer advancing the revision also
-- invalidates the proof, including when it writes the same subscription ID.
alter table public.rs_subscriptions add column managed_verified_revision bigint;

create function public.rs_beta_managed_snapshot(
  p_user uuid, p_customer text, p_subscription text, p_plan text, p_status text,
  p_end timestamptz, p_trial timestamptz, p_cancel boolean, p_paid_through timestamptz,
  p_test_clock_at timestamptz, p_revision bigint, p_event text, p_type text, p_invoice text
) returns boolean language plpgsql set search_path = '' as $$
begin
  if not public.rs_beta_apply_snapshot(p_user,p_customer,p_subscription,p_plan,p_status,
    p_end,p_trial,p_cancel,p_paid_through,p_test_clock_at,p_revision,p_event,p_type,p_invoice)
    then return false; end if;
  update public.rs_subscriptions set managed_verified_revision = case
    when p_subscription is not null and p_plan = 'basic' then p_revision end
    where user_id = p_user and customer_id = p_customer;
  return true;
end;
$$;

create function public.rs_beta_invalidate_proof(p_user uuid,p_customer text,p_revision bigint)
returns void language sql set search_path = '' as $$
  update public.rs_subscriptions set managed_verified_revision = null, beta_snapshot_revision = p_revision
    where user_id = p_user and customer_id = p_customer and beta_snapshot_revision < p_revision;
$$;

revoke all on function public.rs_beta_invalidate_proof(uuid,text,bigint),
 public.rs_beta_managed_snapshot(uuid,text,text,text,text,timestamptz,timestamptz,boolean,timestamptz,timestamptz,bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.rs_beta_invalidate_proof(uuid,text,bigint),
 public.rs_beta_managed_snapshot(uuid,text,text,text,text,timestamptz,timestamptz,boolean,timestamptz,timestamptz,bigint,text,text,text) to service_role;
commit;
