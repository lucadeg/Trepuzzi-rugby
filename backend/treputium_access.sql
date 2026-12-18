begin;
-- Apply after community_memberships.sql. The catalog is deliberately inactive until payment configuration is verified.
insert into public.membership_plans(slug,name,description,price_cents,billing_interval,active)
select 'treputium-'||c.slug||'-'||i.interval,c.name,'Treputium subscription',case when c.slug='all-access' then case when i.interval='year' then 28790 else 2999 end else case when i.interval='year' then 9590 else 999 end end,i.interval,false
from (values ('fantasy','Fantasy Rugby'),('turbo','Turbo Rugby'),('academy','Rugby Academy'),('community','Community'),('all-access','Treputium All Access')) c(slug,name)
cross join (values ('month'),('year')) i(interval);
create schema treputium;
revoke all on schema treputium from public,anon,authenticated;
grant usage on schema treputium to service_role;
create table treputium.monthly_usage(user_id uuid not null references auth.users(id),period date not null,used integer not null default 0 check(used between 0 and 10),primary key(user_id,period));
create table treputium.match_admissions(user_id uuid not null references auth.users(id),category text not null check(category in ('fantasy','turbo')),match_id text not null check(length(match_id) between 1 and 200),period date not null,paid boolean not null,created_at timestamptz not null default now(),primary key(user_id,category,match_id));
alter table treputium.monthly_usage enable row level security;
alter table treputium.match_admissions enable row level security;
revoke all on all tables in schema treputium from public,anon,authenticated,service_role;
create function treputium.has_entitlement(p_user uuid,p_category text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select p_category in ('fantasy','turbo','academy','community') and exists(
 select 1 from public.memberships m join public.membership_plans p on p.id=m.plan_id
 where m.user_id=p_user and m.status='active' and m.period_end>now()
 and p.slug in ('treputium-'||p_category||'-month','treputium-'||p_category||'-year','treputium-all-access-month','treputium-all-access-year'));
$$;
create function treputium.admit_match(p_user uuid,p_category text,p_match text) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare v_period date:=date_trunc('month',now() at time zone 'Europe/Rome')::date; v_used integer; v_paid boolean; v_old treputium.match_admissions%rowtype;
begin
 if p_user is null or p_category is null or p_category not in ('fantasy','turbo') or p_match is null or length(p_match) not between 1 and 200 then raise exception 'INVALID_ADMISSION'; end if;
 -- Row lock serializes all admissions for this account, even across a month boundary.
 perform 1 from auth.users where id=p_user for update;
 if not found then raise exception 'UNKNOWN_ACCOUNT'; end if;
 select * into v_old from treputium.match_admissions where user_id=p_user and category=p_category and match_id=p_match;
 if found then select used into v_used from treputium.monthly_usage where user_id=p_user and period=v_period; return jsonb_build_object('allowed',true,'replayed',true,'paid',v_old.paid,'remaining',10-coalesce(v_used,0)); end if;
 v_paid:=treputium.has_entitlement(p_user,p_category);
 insert into treputium.monthly_usage(user_id,period) values(p_user,v_period) on conflict do nothing;
 select used into v_used from treputium.monthly_usage where user_id=p_user and period=v_period for update;
 if not v_paid and v_used>=10 then return jsonb_build_object('allowed',false,'reason','MONTHLY_LIMIT','remaining',0); end if;
 if not v_paid then update treputium.monthly_usage set used=used+1 where user_id=p_user and period=v_period returning used into v_used; end if;
 insert into treputium.match_admissions(user_id,category,match_id,period,paid) values(p_user,p_category,p_match,v_period,v_paid);
 return jsonb_build_object('allowed',true,'replayed',false,'paid',v_paid,'remaining',10-v_used);
end;
$$;
revoke all on function treputium.has_entitlement(uuid,text),treputium.admit_match(uuid,text,text) from public,anon,authenticated;
grant execute on function treputium.has_entitlement(uuid,text),treputium.admit_match(uuid,text,text) to service_role;
commit;
