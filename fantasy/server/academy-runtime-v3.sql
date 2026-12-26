-- Optional, once per isolated V3 database after academy-service-v3.sql.
-- The verified session supplies p_user. Each invoker function sets its
-- transaction-local scope before reading or writing any personal row.
begin;
grant execute on function public.academy_progress_v3(uuid),
  public.academy_start_v3(uuid,integer),
  public.academy_submit_v3(uuid,uuid,jsonb) to fantasy_api;
grant select on public.academy_modules, public.academy_questions,
  public.academy_attempts, public.academy_account_sessions_v3 to fantasy_api;
grant insert (user_id,module_id,score,maximum) on public.academy_attempts to fantasy_api;
grant insert (user_id,module_id,snapshot), update (attempt_id,submitted_answers)
  on public.academy_account_sessions_v3 to fantasy_api;

create policy game_training_modules on public.academy_modules for select to fantasy_api
  using (rules_version = 'wr-xv-account-500-v1');
create policy game_training_questions on public.academy_questions for select to fantasy_api
  using (exists (select 1 from public.academy_modules m
    where m.id = module_id and m.active and m.rules_version = 'wr-xv-account-500-v1'));
create policy game_training_attempts on public.academy_attempts for all to fantasy_api
  using (user_id = nullif(current_setting('treputium.academy_user', true),'')::uuid
    and module_id in (select id from public.academy_modules where rules_version = 'wr-xv-account-500-v1'))
  with check (user_id = nullif(current_setting('treputium.academy_user', true),'')::uuid
    and module_id in (select id from public.academy_modules where active and rules_version = 'wr-xv-account-500-v1'));
create policy game_training_sessions on public.academy_account_sessions_v3 for all to fantasy_api
  using (user_id = nullif(current_setting('treputium.academy_user', true),'')::uuid)
  with check (user_id = nullif(current_setting('treputium.academy_user', true),'')::uuid
    and module_id in (select id from public.academy_modules where active and rules_version = 'wr-xv-account-500-v1'));
commit;
