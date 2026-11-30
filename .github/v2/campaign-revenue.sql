create function public.v2_campaign_payers(p_actor uuid,p_campaign uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rs_admins where user_id=p_actor) then raise insufficient_privilege;end if;
 if not exists(select 1 from roadshop_private.v2_campaign where id=p_campaign) then raise exception 'UNKNOWN_CAMPAIGN';end if;
 return (select coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) from
 (select r.user_id,r.redeemed_at,s.customer_id from roadshop_private.v2_redemption r
 left join public.rs_subscriptions s using(user_id) where r.campaign=p_campaign and r.paid_at is not null limit 21) p);
end $$;
revoke all on function public.v2_campaign_payers(uuid,uuid) from public,anon,authenticated;
grant execute on function public.v2_campaign_payers(uuid,uuid) to service_role;
