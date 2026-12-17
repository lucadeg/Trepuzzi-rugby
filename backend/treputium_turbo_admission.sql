begin;
create function treputium.has_admission(p_user uuid,p_category text,p_match text) returns boolean language sql stable security definer set search_path=pg_catalog as $$
 select exists(select 1 from treputium.match_admissions where user_id=p_user and category=p_category and match_id=p_match);
$$;
revoke all on function treputium.has_admission(uuid,text,text) from public,anon,authenticated;
grant execute on function treputium.has_admission(uuid,text,text) to service_role;
commit;
