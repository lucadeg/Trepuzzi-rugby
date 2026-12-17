-- psql only; disposable database containing isolated users and V3 seed/service.
-- psql -v ON_ERROR_STOP=1 -v isolated_database=academy_test_v3 -v user_a=<uuid> -v user_b=<uuid> -f academy-service-v3.test.sql
\if :{?isolated_database}
\else
\quit 3
\endif
\if :{?user_a}
\else
\quit 3
\endif
\if :{?user_b}
\else
\quit 3
\endif
SELECT current_database()=:'isolated_database' AND current_database() LIKE 'academy_test%' AS safe_target \gset
\if :safe_target
\else
\quit 3
\endif
BEGIN;
SELECT set_config('academy_test.user_a',:'user_a',true),set_config('academy_test.user_b',:'user_b',true);
DO $test$
DECLARE a uuid:=current_setting('academy_test.user_a')::uuid; b uuid:=current_setting('academy_test.user_b')::uuid;
 s jsonb; sid uuid; keys jsonb; wrong jsonb; receipt jsonb; progress jsonb; i integer;
BEGIN
 IF a=b OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=a) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=b) THEN RAISE EXCEPTION 'fixture_users_required'; END IF;
 IF EXISTS(SELECT 1 FROM public.academy_attempts WHERE user_id IN(a,b)) OR EXISTS(SELECT 1 FROM public.academy_account_sessions_v3 WHERE user_id IN(a,b)) THEN RAISE EXCEPTION 'fixture_users_not_clean'; END IF;
 IF (SELECT count(*) FROM public.academy_modules WHERE rules_version='wr-xv-account-500-v1')<>5 OR (SELECT count(*) FROM public.academy_questions q JOIN public.academy_modules m ON m.id=q.module_id WHERE m.rules_version='wr-xv-account-500-v1')<>500 THEN RAISE EXCEPTION 'fixture_catalogue_invalid'; END IF;
 IF has_function_privilege('anon','public.academy_start_v3(uuid,integer)','EXECUTE') OR has_function_privilege('authenticated','public.academy_submit_v3(uuid,uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.academy_progress_v3(uuid)','EXECUTE') OR has_table_privilege('authenticated','public.academy_account_sessions_v3','SELECT') THEN RAISE EXCEPTION 'unexpected_grant'; END IF;
 UPDATE public.academy_modules SET active=false WHERE rules_version='wr-xv-account-500-v1';
 BEGIN PERFORM public.academy_start_v3(a,1); RAISE EXCEPTION 'expected_catalogue_unavailable'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'catalogue_unavailable' THEN RAISE; END IF; END;
 UPDATE public.academy_modules SET active=true WHERE rules_version='wr-xv-account-500-v1';
 BEGIN PERFORM public.academy_start_v3(a,2); RAISE EXCEPTION 'expected_level_locked'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'level_locked' THEN RAISE; END IF; END;
 FOR i IN 1..5 LOOP
  s:=public.academy_start_v3(a,1); sid:=(s->>'sessionId')::uuid;
  IF jsonb_array_length(s->'questions')<>20 OR EXISTS(SELECT 1 FROM jsonb_array_elements(s->'questions') q WHERE q ? 'correct' OR q ? 'explanation') THEN RAISE EXCEPTION 'projection_invalid'; END IF;
  IF (public.academy_start_v3(a,1)->>'sessionId')::uuid<>sid THEN RAISE EXCEPTION 'start_not_idempotent'; END IF;
  SELECT jsonb_agg((q.item->>'correct')::integer ORDER BY q.ord),jsonb_agg(((q.item->>'correct')::integer+1)%4 ORDER BY q.ord) INTO keys,wrong
   FROM public.academy_account_sessions_v3 e CROSS JOIN LATERAL jsonb_array_elements(e.snapshot) WITH ORDINALITY q(item,ord) WHERE e.id=sid;
  BEGIN PERFORM public.academy_submit_v3(b,sid,keys); RAISE EXCEPTION 'expected_session_unavailable'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'session_unavailable' THEN RAISE; END IF; END;
  BEGIN PERFORM public.academy_submit_v3(a,sid,'[]'::jsonb); RAISE EXCEPTION 'expected_invalid_answers'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'invalid_answers' THEN RAISE; END IF; END;
  receipt:=public.academy_submit_v3(a,sid,keys);
  IF (receipt->>'score')::integer<>20 OR (receipt->>'passed')::boolean IS DISTINCT FROM true OR public.academy_submit_v3(a,sid,keys) IS DISTINCT FROM receipt THEN RAISE EXCEPTION 'receipt_invalid'; END IF;
  BEGIN PERFORM public.academy_submit_v3(a,sid,wrong); RAISE EXCEPTION 'expected_submission_conflict'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'submission_conflict' THEN RAISE; END IF; END;
  progress:=public.academy_progress_v3(a)->'levels'->0;
  IF (progress->>'seen')::integer<>i*20 OR (progress->>'mastered')::integer<>i*20 OR (progress->>'attempts')::integer<>i OR (progress->>'bestScore')::integer<>20 THEN RAISE EXCEPTION 'coverage_invalid'; END IF;
 END LOOP;
 progress:=public.academy_progress_v3(b)->'levels'->0;
 IF (progress->>'seen')::integer<>0 OR (progress->>'attempts')::integer<>0 OR progress->>'bestScore' IS NOT NULL THEN RAISE EXCEPTION 'owner_isolation_failed'; END IF;
 s:=public.academy_start_v3(a,2);sid:=(s->>'sessionId')::uuid;
 SELECT jsonb_agg((q.item->>'correct')::integer ORDER BY q.ord) INTO keys FROM public.academy_account_sessions_v3 e CROSS JOIN LATERAL jsonb_array_elements(e.snapshot) WITH ORDINALITY q(item,ord) WHERE e.id=sid;
 UPDATE public.academy_account_sessions_v3 SET expires_at=now()-interval '1 second' WHERE id=sid;
 BEGIN PERFORM public.academy_submit_v3(a,sid,keys); RAISE EXCEPTION 'expected_session_expired'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'session_expired' THEN RAISE; END IF; END;
 RAISE NOTICE 'V3 isolated functional checks PASS';
END $test$;
ROLLBACK;
-- Separate two-connection concurrency and failure injection tests still required.
