-- Beta migration. All customer and administrator table access is mediated by RPC.
create table roadshop_private.v2_campaign (
 id uuid primary key default gen_random_uuid(), code text not null unique check(code ~ '^[A-Z0-9_-]{3,32}$'),
 name text not null check(length(trim(name)) between 1 and 100), description text not null check(length(description)<=1000),
 starts timestamptz not null, ends timestamptz not null check(ends>starts),
 capacity integer not null check(capacity between 1 and 1000000), active boolean not null default false,
 trial_days integer not null default 7 check(trial_days between 7 and 30),
 used integer not null default 0 check(used between 0 and capacity));
create table roadshop_private.v2_redemption (
 user_id uuid primary key, identity_hash text not null unique, campaign uuid not null references roadshop_private.v2_campaign,
 redeemed_at timestamptz not null default now(), trial_days integer not null, trial_at timestamptz, paid_at timestamptz);
create index v2_redemption_campaign on roadshop_private.v2_redemption(campaign);
create table roadshop_private.v2_visits (
 campaign uuid references roadshop_private.v2_campaign, bucket timestamptz, visits integer not null,
 primary key(campaign,bucket));
alter table roadshop_private.v2_campaign enable row level security;
alter table roadshop_private.v2_redemption enable row level security;
alter table roadshop_private.v2_visits enable row level security;
revoke all on roadshop_private.v2_campaign,roadshop_private.v2_redemption,roadshop_private.v2_visits from public,anon,authenticated;
create function public.v2_campaign_visit(p_code text) returns void language sql security definer set search_path='' as $$
 insert into roadshop_private.v2_visits as v select id,date_trunc('minute',now()),1 from roadshop_private.v2_campaign
 where code=p_code and active and now()>=starts and now()<ends
 on conflict(campaign,bucket) do update set visits=v.visits+1 where v.visits<120;
$$;
create function roadshop_private.v2_claim(uid uuid, promo text) returns void language plpgsql security definer set search_path='' as $$
declare c roadshop_private.v2_campaign; identity_key text;
begin
 if promo is null or promo !~ '^[A-Z0-9_-]{3,32}$' then return; end if;
 select encode(sha256(convert_to(lower(trim(u.email)),'UTF8')),'hex') into identity_key
 from auth.users u where u.id=uid and u.email_confirmed_at is not null and not u.is_anonymous
 and u.created_at>=now()-interval '1 day';
 if identity_key is null then return; end if;
 select * into c from roadshop_private.v2_campaign where code=promo and active
 and now()>=starts and now()<ends and used<capacity for update;
 if not found then return; end if;
 insert into roadshop_private.v2_redemption(user_id,identity_hash,campaign,trial_days)
 values(uid,identity_key,c.id,c.trial_days) on conflict do nothing;
 if found then update roadshop_private.v2_campaign set used=used+1 where id=c.id; end if;
end $$;
create function roadshop_private.v2_registration() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email_confirmed_at is not null and (tg_op='INSERT' or old.email_confirmed_at is null) then
 perform roadshop_private.v2_claim(new.id, upper(new.raw_user_meta_data->>'earnkeep_campaign'));
 end if;
 return new;
end $$;
create trigger earnkeep_v2_confirmed after insert or update of email_confirmed_at on auth.users
 for each row execute function roadshop_private.v2_registration();
create function public.v2_campaign_claim(p_code text) returns void language sql security definer set search_path='' as $$
 select roadshop_private.v2_claim(auth.uid(),p_code);
$$;
create function roadshop_private.v2_conversion() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.managed_verified_revision is not null and new.managed_verified_revision=new.beta_snapshot_revision and new.subscription_id is not null then
 update roadshop_private.v2_redemption set
 trial_at=case when new.trial_used and new.trial_end is not null then coalesce(trial_at,now()) else trial_at end,
 paid_at=case when new.paid_through is not null then coalesce(paid_at,now()) else paid_at end where user_id=new.user_id;
 end if;return new;
end $$;
create trigger earnkeep_v2_conversion after insert or update on public.rs_subscriptions
 for each row execute function roadshop_private.v2_conversion();
create function public.v2_campaign_admin(p_action text,p_data jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rs_admins where user_id=auth.uid()) then raise insufficient_privilege;end if;
 if p_action='create' then
 insert into roadshop_private.v2_campaign(code,name,description,starts,ends,capacity,trial_days)
 values(upper(trim(p_data->>'code')),trim(p_data->>'name'),coalesce(p_data->>'description',''),(p_data->>'starts')::timestamptz,(p_data->>'ends')::timestamptz,(p_data->>'capacity')::int,(p_data->>'trial_days')::int);
 elsif p_action='toggle' then update roadshop_private.v2_campaign set active=(p_data->>'active')::boolean where id=(p_data->>'id')::uuid;
 elsif p_action<>'list' then raise exception 'Unknown action'; end if;
 return coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'visits',(select coalesce(sum(visits),0) from roadshop_private.v2_visits where campaign=c.id),
 'trials',(select count(trial_at) from roadshop_private.v2_redemption where campaign=c.id),
 'paid',(select count(paid_at) from roadshop_private.v2_redemption where campaign=c.id)) order by c.starts desc)
 from roadshop_private.v2_campaign c),'[]'::jsonb);
end $$;
revoke all on function roadshop_private.v2_claim(uuid,text),roadshop_private.v2_registration(),roadshop_private.v2_conversion(),public.v2_campaign_admin(text,jsonb),public.v2_campaign_visit(text),public.v2_campaign_claim(text) from public,anon,authenticated;
grant execute on function public.v2_campaign_admin(text,jsonb),public.v2_campaign_claim(text) to authenticated;
grant execute on function public.v2_campaign_visit(text) to anon,authenticated;
create function public.v2_trial_days(p_user uuid,p_standard integer) returns integer language sql security definer set search_path='' as $$
 select case when p_standard=7 then coalesce((select trial_days from roadshop_private.v2_redemption where user_id=p_user),7) else p_standard end;
$$;
revoke all on function public.v2_trial_days(uuid,integer) from public,anon,authenticated;
grant execute on function public.v2_trial_days(uuid,integer) to service_role;
