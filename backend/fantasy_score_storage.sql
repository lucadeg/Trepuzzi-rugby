begin;
create table fantasy_private.scoring_rule_versions(
 version text primary key, rules jsonb not null check(jsonb_typeof(rules)='array' and jsonb_array_length(rules)>0),
 approved_at timestamptz not null, approved_by uuid not null references auth.users(id)
);
create table fantasy_private.round_score_snapshots(
 round_id uuid not null references public.fantasy_tournament_rounds(id),
 revision bigint not null check(revision>0), rules_version text not null references fantasy_private.scoring_rule_versions(version),
 source_digest text not null check(source_digest ~ '^[0-9a-f]{64}$'),
 results jsonb not null check(jsonb_typeof(results)='array'),
 calculated_at timestamptz not null default clock_timestamp(),
 primary key(round_id,revision),unique(round_id,source_digest)
);
alter table fantasy_private.scoring_rule_versions enable row level security;
alter table fantasy_private.round_score_snapshots enable row level security;
revoke all on fantasy_private.scoring_rule_versions,fantasy_private.round_score_snapshots from public,anon,authenticated,service_role;
-- No approval, publication or write grant is introduced by this migration.
commit;
