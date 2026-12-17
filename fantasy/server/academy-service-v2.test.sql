-- psql test script: run ONLY on a disposable isolated database, never on a live Supabase project.
-- Prerequisites: existing Academy schema, V2 seed, service-v2 migration, and two fixture auth users.
-- psql -v ON_ERROR_STOP=1 -v isolated_database=academy_test -v user_a=<uuid> -v user_b=<uuid> -f academy-service-v2.test.sql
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
SELECT current_database() = :'isolated_database' AND current_database() LIKE 'academy_test%' AS safe_target \gset
\if :safe_target
\else
\quit 3
\endif
BEGIN;
SELECT set_config('academy_test.user_a', :'user_a', true), set_config('academy_test.user_b', :'user_b', true);
DO $test$
DECLARE a uuid:=current_setting('academy_test.user_a')::uuid; b uuid:=current_setting('academy_test.user_b')::uuid;
 s jsonb; sid uuid; keys jsonb; wrong jsonb; receipt jsonb; replay jsonb; progress jsonb; s2 jsonb; n bigint;
BEGIN
 IF a=b OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=a) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=b) THEN RAISE EXCEPTION 'fixture_users_required'; END IF;
 IF EXISTS(SELECT 1 FROM public.academy_attempts WHERE user_id IN (a,b)) OR EXISTS(SELECT 1 FROM public.academy_exam_sessions WHERE user_id IN (a,b)) THEN RAISE EXCEPTION 'fixture_users_not_clean'; END IF;
 IF (SELECT count(*) FROM public.academy_modules WHERE rules_version='wr-xv-2026-12-17-v2')<>5 OR (SELECT count(*) FROM public.academy_questions q JOIN public.academy_modules m ON m.id=q.module_id WHERE m.rules_version='wr-xv-2026-12-17-v2')<>100 THEN RAISE EXCEPTION 'fixture_catalogue_invalid'; END IF;
 IF has_function_privilege('anon','public.academy_start_v2(uuid,integer)','EXECUTE') OR has_function_privilege('authenticated','public.academy_submit_v2(uuid,uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.academy_progress_v2(uuid)','EXECUTE') OR has_table_privilege('authenticated','public.academy_exam_sessions','SELECT') THEN RAISE EXCEPTION 'unexpected_grant'; END IF;
 UPDATE public.academy_modules SET active=false WHERE rules_version='wr-xv-2026-12-17-v2';
 BEGIN PERFORM public.academy_start_v2(a,1); RAISE EXCEPTION 'expected_catalogue_unavailable'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'catalogue_unavailable' THEN RAISE; END IF; END;
 UPDATE public.academy_modules SET active=true WHERE rules_version='wr-xv-2026-12-17-v2';
 BEGIN PERFORM public.academy_start_v2(a,2); RAISE EXCEPTION 'expected_level_locked'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'level_locked' THEN RAISE; END IF; END;
 s:=public.academy_start_v2(a,1);sid:=(s->>'sessionId')::uuid;
 IF jsonb_array_length(s->'questions')<>20 OR EXISTS(SELECT 1 FROM jsonb_array_elements(s->'questions') q WHERE q ? 'correct' OR q ? 'explanation') THEN RAISE EXCEPTION 'public_projection_invalid'; END IF;
 IF (public.academy_start_v2(a,1)->>'sessionId')::uuid<>sid THEN RAISE EXCEPTION 'start_not_idempotent'; END IF;
 SELECT jsonb_agg((q.item->>'correct')::integer ORDER BY q.ord),jsonb_agg(((q.item->>'correct')::integer+1)%4 ORDER BY q.ord) INTO keys,wrong FROM public.academy_exam_sessions e CROSS JOIN LATERAL jsonb_array_elements(e.snapshot) WITH ORDINALITY q(item,ord) WHERE e.id=sid;
 BEGIN PERFORM public.academy_submit_v2(b,sid,keys); RAISE EXCEPTION 'expected_session_unavailable'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'session_unavailable' THEN RAISE; END IF; END;
 BEGIN PERFORM public.academy_submit_v2(a,sid,'[]'::jsonb); RAISE EXCEPTION 'expected_invalid_answers'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'invalid_answers' THEN RAISE; END IF; END;
 receipt:=public.academy_submit_v2(a,sid,keys);
 IF (receipt->>'score')::integer<>20 OR (receipt->>'passed')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'incorrect_score'; END IF;
 replay:=public.academy_submit_v2(a,sid,keys);IF replay IS DISTINCT FROM receipt THEN RAISE EXCEPTION 'replay_changed'; END IF;
 BEGIN PERFORM public.academy_submit_v2(a,sid,wrong); RAISE EXCEPTION 'expected_submission_conflict'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'submission_conflict' THEN RAISE; END IF; END;
 SELECT count(*) INTO n FROM public.academy_attempts WHERE user_id=a; IF n<>1 THEN RAISE EXCEPTION 'duplicate_attempt'; END IF;
 progress:=public.academy_progress_v2(a);IF (progress->'levels'->0->>'bestScore')::integer<>20 OR public.academy_progress_v2(b)->'levels'->0->>'bestScore' IS NOT NULL THEN RAISE EXCEPTION 'progress_isolation_failed'; END IF;
 s2:=public.academy_start_v2(a,2);sid:=(s2->>'sessionId')::uuid;
 SELECT jsonb_agg((q.item->>'correct')::integer ORDER BY q.ord) INTO keys FROM public.academy_exam_sessions e CROSS JOIN LATERAL jsonb_array_elements(e.snapshot) WITH ORDINALITY q(item,ord) WHERE e.id=sid;
 UPDATE public.academy_exam_sessions SET expires_at=now()-interval '1 second' WHERE id=sid;
 BEGIN PERFORM public.academy_submit_v2(a,sid,keys); RAISE EXCEPTION 'expected_session_expired'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'session_expired' THEN RAISE; END IF; END;
 RAISE NOTICE 'Academy isolated SQL functional checks PASS';
END $test$;
ROLLBACK;
-- Separate multi-connection test still required for concurrent submits and transaction rollback under injected failure.
