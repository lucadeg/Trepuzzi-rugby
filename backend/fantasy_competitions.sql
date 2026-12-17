begin;
create function fantasy.create_league(p_user uuid,p_name text,p_mode text,p_championships uuid[],p_budget bigint,p_max_roster integer,p_lineup_size integer,p_max_teams integer,p_weights jsonb,p_key uuid,p_hash text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,fantasy as $$
declare prior fantasy.transactions%rowtype; lid uuid; result jsonb; k text;
begin
 if p_user is null or p_key is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_name is null or char_length(trim(p_name)) not between 3 and 80 or p_mode is null or p_mode not in ('classic','draft','head-to-head','season','knockout','weekly','private') then raise exception 'invalid request'; end if;
 if p_budget is null or p_budget not between 0 and 9007199254740991 or p_max_roster is null or p_max_roster<1 or p_lineup_size is null or p_lineup_size not between 1 and p_max_roster or p_max_teams is null or p_max_teams not between 2 and 1000 then raise exception 'invalid rules'; end if;
 if p_championships is null or cardinality(p_championships)<1 or array_position(p_championships,null) is not null or (select count(distinct x) from unnest(p_championships) u(x))<>cardinality(p_championships) then raise exception 'invalid championships'; end if;
 if p_weights is null or jsonb_typeof(p_weights)<>'object' then raise exception 'invalid weights'; end if;
 if (select count(*) from jsonb_object_keys(p_weights))<>8 then raise exception 'invalid weights'; end if;
 foreach k in array array['try','conversion','penalty','dropGoal','yellowCard','redCard','tackle','assist'] loop
 if not (p_weights ? k) or jsonb_typeof(p_weights->k)<>'number' then raise exception 'invalid weight'; end if;
 if (p_weights->>k)::numeric not between -1000 and 1000 or trunc((p_weights->>k)::numeric)<>(p_weights->>k)::numeric then raise exception 'invalid weight'; end if;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_key::text,0));
 select * into prior from fantasy.transactions where user_id=p_user and idempotency_key=p_key;
 if found then
 if prior.operation<>'league.create' or prior.request_hash<>p_hash then raise exception 'idempotency conflict'; end if;
 return prior.response;
 end if;
 if (select count(*) from fantasy.championships where id=any(p_championships))<>cardinality(p_championships) then raise exception 'championship unavailable'; end if;
 insert into fantasy.leagues(owner_id,name,mode,budget,max_roster,lineup_size,max_teams,weights,version) values(p_user,trim(p_name),p_mode,p_budget,p_max_roster,p_lineup_size,p_max_teams,p_weights,1) returning id into lid;
 insert into fantasy.league_championships(league_id,championship_id) select lid,x from unnest(p_championships) u(x);
 result:=jsonb_build_object('ok',true,'version',1,'leagueId',lid);
 insert into fantasy.transactions(user_id,idempotency_key,operation,request_hash,status,version,response) values(p_user,p_key,'league.create',p_hash,'committed',1,result);
 insert into fantasy.audit_log(actor_id,operation,entity_id) values(p_user,'league.create',lid);
 return result;
end $$;
revoke all on function fantasy.create_league(uuid,text,text,uuid[],bigint,integer,integer,integer,jsonb,uuid,text) from public,anon,authenticated;
commit;
