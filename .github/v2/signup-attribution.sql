create table roadshop_private.v2_signup_window (
 campaign uuid not null references roadshop_private.v2_campaign,
 ticket uuid primary key default gen_random_uuid(), issued timestamptz not null default clock_timestamp());
create index v2_signup_rate on roadshop_private.v2_signup_window(campaign,issued);
alter table roadshop_private.v2_signup_window enable row level security;
revoke all on roadshop_private.v2_signup_window from public,anon,authenticated;

-- The public ticket has no identity or billing authority. It establishes that a
-- Google signup began before the verified account was created on the server.
create function public.v2_campaign_begin(p_code text) returns uuid
language plpgsql security definer set search_path='' as $$
declare cid uuid; result uuid;
begin
 select id into cid from roadshop_private.v2_campaign where code=p_code and active and now() between starts and ends and used<capacity;
 if cid is null then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended(cid::text,310));
 delete from roadshop_private.v2_signup_window where campaign=cid and issued<now()-interval '1 hour';
 if (select count(*) from roadshop_private.v2_signup_window where campaign=cid and issued>now()-interval '1 minute')>=120 then return null;end if;
 insert into roadshop_private.v2_signup_window(campaign) values(cid) returning ticket into result;return result;
end $$;
drop function public.v2_campaign_claim(text);
create function public.v2_campaign_finish(p_ticket uuid) returns void
language sql security definer set search_path='' as $$
 with consumed as (
 delete from roadshop_private.v2_signup_window w using auth.users u where w.ticket=p_ticket and u.id=auth.uid()
 and u.created_at>=w.issued and w.issued>now()-interval '1 hour' and u.raw_app_meta_data->>'provider'='google'
 returning w.campaign)
 select roadshop_private.v2_claim(auth.uid(),c.code) from consumed join roadshop_private.v2_campaign c on c.id=consumed.campaign;
$$;
revoke all on function public.v2_campaign_begin(text),public.v2_campaign_finish(uuid) from public,anon,authenticated;
grant execute on function public.v2_campaign_begin(text) to anon,authenticated;
grant execute on function public.v2_campaign_finish(uuid) to authenticated;
