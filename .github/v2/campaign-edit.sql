create or replace function public.v2_campaign_admin(p_action text,p_data jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.rs_admins where user_id=auth.uid()) then raise insufficient_privilege;end if;
 if p_action='create' then
 insert into roadshop_private.v2_campaign(code,name,description,starts,ends,capacity,trial_days,stripe_coupon)
 values(upper(trim(p_data->>'code')),trim(p_data->>'name'),coalesce(p_data->>'description',''),(p_data->>'starts')::timestamptz,(p_data->>'ends')::timestamptz,(p_data->>'capacity')::int,(p_data->>'trial_days')::int,nullif(trim(p_data->>'stripe_coupon'),''));
 elsif p_action='edit' then
 update roadshop_private.v2_campaign set name=trim(p_data->>'name'),description=coalesce(p_data->>'description',''),
 starts=(p_data->>'starts')::timestamptz,ends=(p_data->>'ends')::timestamptz,capacity=(p_data->>'capacity')::int,
 trial_days=(p_data->>'trial_days')::int,stripe_coupon=nullif(trim(p_data->>'stripe_coupon'),'') where id=(p_data->>'id')::uuid;
 elsif p_action='toggle' then update roadshop_private.v2_campaign set active=(p_data->>'active')::boolean where id=(p_data->>'id')::uuid;
 elsif p_action<>'list' then raise exception 'Unknown action'; end if;
 return coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object(
 'visits',(select coalesce(sum(visits),0) from roadshop_private.v2_visits where campaign=c.id),
 'trials',(select count(trial_at) from roadshop_private.v2_redemption where campaign=c.id),
 'paid',(select count(paid_at) from roadshop_private.v2_redemption where campaign=c.id)) order by c.starts desc)
 from roadshop_private.v2_campaign c),'[]'::jsonb);
end $$;
