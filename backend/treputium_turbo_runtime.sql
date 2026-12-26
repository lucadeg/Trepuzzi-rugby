begin;
-- The game server uses fantasy_api. Only the two admission functions are
-- required. Account and subscription tables stay private to their owners.
grant usage on schema treputium to fantasy_api;
grant execute on function treputium.admit_match(uuid,text,text),
  treputium.has_admission(uuid,text,text) to fantasy_api;
commit;
