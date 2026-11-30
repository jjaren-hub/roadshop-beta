-- Beta rollback. Preserve campaign history for reconciliation.
update roadshop_private.v2_campaign set active=false where active;
drop trigger if exists earnkeep_v2_confirmed on auth.users;
drop trigger if exists earnkeep_v2_conversion on public.rs_subscriptions;
revoke execute on function public.v2_campaign_visit(text),public.v2_campaign_begin(text),public.v2_campaign_finish(uuid),public.v2_campaign_admin(text,jsonb) from anon,authenticated;
