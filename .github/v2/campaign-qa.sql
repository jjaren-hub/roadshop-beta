begin;
do $qa$
declare uid uuid:=gen_random_uuid(); second_uid uuid:=gen_random_uuid(); c uuid; attempt1 jsonb; attempt2 jsonb; owner_admin uuid;
begin
 if has_function_privilege('anon','public.v2_campaign_admin(text,jsonb)','execute') then raise exception 'anonymous admin access';end if;
 if has_table_privilege('authenticated','roadshop_private.v2_campaign','select') then raise exception 'customer can read campaign table';end if;
 begin perform public.v2_campaign_admin('list');raise exception 'ordinary user accepted';exception when insufficient_privilege then null; end;
 select user_id into strict owner_admin from public.rs_admins limit 1;
 perform set_config('request.jwt.claim.sub',owner_admin::text,true);
 perform public.v2_campaign_admin('create',jsonb_build_object('name','QA rollback','code','V2_ROLLBACK_QA','description','Transaction fixture','starts',now()-interval '1 hour','ends',now()+interval '1 hour','capacity',1,'trial_days',14));
 select id into strict c from roadshop_private.v2_campaign where code='V2_ROLLBACK_QA';
 perform public.v2_campaign_admin('toggle',jsonb_build_object('id',c,'active',true));
 perform public.v2_campaign_visit('V2_ROLLBACK_QA');
 insert into auth.users(id,email,created_at,email_confirmed_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
 select u,u::text||'@example.invalid',now(),now(),false,'{"earnkeep_subscription_beta":true}','{"earnkeep_campaign":"V2_ROLLBACK_QA"}' from unnest(array[uid,second_uid]) u;
 perform roadshop_private.v2_claim(uid,'V2_ROLLBACK_QA');
 if (select used from roadshop_private.v2_campaign where id=c)<>1 then raise exception 'capacity violation';end if;
 if (select count(*) from roadshop_private.v2_redemption where campaign=c)<>1 then raise exception 'duplicate redemption';end if;
 if (select sum(visits) from roadshop_private.v2_visits where campaign=c)<>1 then raise exception 'bad visit count';end if;
 select user_id into uid from roadshop_private.v2_redemption where campaign=c;
 attempt1:=public.rs_beta_checkout_reserve(uid,'basic');attempt2:=public.rs_beta_checkout_reserve(uid,'basic');
 if attempt1<>attempt2 or (attempt1->>'trial')::int<>14 or (attempt1->>'promotion')::boolean then raise exception 'reservation/stacking error';end if;
 if (public.rs_beta_checkout_reserve(second_uid,'basic')->>'trial')::int<>7 then raise exception 'standard trial changed';end if;
 update public.rs_subscriptions set attempt_until=null,trial_used=true where user_id=uid;
 if (public.rs_beta_checkout_reserve(uid,'basic')->>'trial')::int<>0 then raise exception 'repeat trial';end if;
 update public.rs_subscriptions set subscription_id='sub_v2_rollback_only',status='trialing',trial_end=now()+interval '14 days',managed_verified_revision=null where user_id=uid;
 if (select trial_at is not null from roadshop_private.v2_redemption where user_id=uid) then raise exception 'unverified trial counted';end if;
 update public.rs_subscriptions set beta_snapshot_revision=3,managed_verified_revision=3 where user_id=uid;
 if (select trial_at is null or paid_at is not null from roadshop_private.v2_redemption where user_id=uid) then raise exception 'trial classification';end if;
 update public.rs_subscriptions set status='active',paid_through=now()+interval '1 month' where user_id=uid;
 update public.rs_subscriptions set paid_through=paid_through where user_id=uid;
 if (select count(paid_at) from roadshop_private.v2_redemption where campaign=c)<>1 then raise exception 'paid conversion replay';end if;
end $qa$;
rollback;
