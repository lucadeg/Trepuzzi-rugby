-- Release candidate; apply only after staging review. No catalogue activation.
BEGIN;
CREATE TABLE public.academy_exam_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 module_id text NOT NULL REFERENCES public.academy_modules(id),
 snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='array' AND jsonb_array_length(snapshot)=20),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT (now()+interval '60 minutes'),
 submitted_answers jsonb,
 attempt_id uuid UNIQUE REFERENCES public.academy_attempts(id) ON DELETE CASCADE,
 CHECK ((submitted_answers IS NULL)=(attempt_id IS NULL))
);
ALTER TABLE public.academy_exam_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_exam_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_exam_sessions TO service_role;
CREATE INDEX academy_exam_sessions_owner_idx ON public.academy_exam_sessions(user_id,module_id,created_at DESC);
CREATE INDEX academy_attempt_progress_idx ON public.academy_attempts(user_id,module_id,score);

CREATE FUNCTION public.academy_start_v2(p_user uuid,p_level integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_module text; v_session public.academy_exam_sessions%ROWTYPE; v_snapshot jsonb; v_public jsonb;
BEGIN
 IF p_user IS NULL OR p_level IS NULL OR p_level NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'invalid_request'; END IF;
 v_module := 'wr-xv-2026-12-17-v2-l'||p_level::text;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.academy_modules WHERE id=v_module AND active AND rules_version='wr-xv-2026-12-17-v2') THEN RAISE EXCEPTION 'catalogue_unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.generate_series(1,p_level-1) l WHERE NOT EXISTS(
  SELECT 1 FROM public.academy_attempts a WHERE a.user_id=p_user AND a.module_id='wr-xv-2026-12-17-v2-l'||l::text AND a.maximum=20 AND a.score>=16))
 THEN RAISE EXCEPTION 'level_locked'; END IF;
 SELECT * INTO v_session FROM public.academy_exam_sessions WHERE user_id=p_user AND module_id=v_module AND attempt_id IS NULL AND expires_at>pg_catalog.now() ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN
  SELECT pg_catalog.jsonb_agg(item ORDER BY pg_catalog.random()) INTO v_snapshot FROM (
   SELECT pg_catalog.jsonb_build_object('id',q.id,'prompt',q.prompt,'options',s.options,'correct',s.correct,'source',q.source_url,'explanation',q.explanation) item
   FROM public.academy_questions q
   CROSS JOIN LATERAL (
    SELECT pg_catalog.jsonb_agg(t.label ORDER BY t.rn) options,
     (pg_catalog.max(t.rn) FILTER (WHERE t.original_index=q.correct_index+1))-1 AS correct
    FROM (SELECT o.label,o.original_index,pg_catalog.row_number() OVER (ORDER BY pg_catalog.random()) rn
          FROM pg_catalog.jsonb_array_elements(q.options) WITH ORDINALITY AS o(label,original_index)) t
   ) s
   WHERE q.module_id=v_module AND pg_catalog.jsonb_array_length(q.options)=4
  ) items;
  IF v_snapshot IS NULL OR pg_catalog.jsonb_array_length(v_snapshot)<>20 THEN RAISE EXCEPTION 'invalid_catalogue'; END IF;
  INSERT INTO public.academy_exam_sessions(user_id,module_id,snapshot) VALUES(p_user,v_module,v_snapshot) RETURNING * INTO v_session;
 END IF;
 SELECT pg_catalog.jsonb_agg(q.item - 'correct' - 'explanation' ORDER BY q.ord) INTO v_public FROM pg_catalog.jsonb_array_elements(v_session.snapshot) WITH ORDINALITY q(item,ord);
 RETURN pg_catalog.jsonb_build_object('sessionId',v_session.id,'level',p_level,'expiresAt',v_session.expires_at,'questions',v_public);
END $$;

CREATE FUNCTION public.academy_submit_v2(p_user uuid,p_session uuid,p_answers jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_session public.academy_exam_sessions%ROWTYPE; v_attempt public.academy_attempts%ROWTYPE; v_score integer;
BEGIN
 IF p_user IS NULL OR p_session IS NULL OR p_answers IS NULL OR pg_catalog.jsonb_typeof(p_answers)<>'array' THEN RAISE EXCEPTION 'invalid_request'; END IF;
 IF pg_catalog.jsonb_array_length(p_answers)<>20 THEN RAISE EXCEPTION 'invalid_answers'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(p_answers) a(v) WHERE pg_catalog.jsonb_typeof(a.v)<>'number' OR a.v::text NOT IN ('0','1','2','3')) THEN RAISE EXCEPTION 'invalid_answers'; END IF;
 SELECT * INTO v_session FROM public.academy_exam_sessions WHERE id=p_session AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'session_unavailable'; END IF;
 IF v_session.attempt_id IS NOT NULL THEN
  IF v_session.submitted_answers IS DISTINCT FROM p_answers THEN RAISE EXCEPTION 'submission_conflict'; END IF;
  SELECT * INTO STRICT v_attempt FROM public.academy_attempts WHERE id=v_session.attempt_id AND user_id=p_user;
 ELSE
  IF v_session.expires_at<=pg_catalog.now() THEN RAISE EXCEPTION 'session_expired'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.academy_modules WHERE id=v_session.module_id AND active) THEN RAISE EXCEPTION 'catalogue_unavailable'; END IF;
  SELECT pg_catalog.count(*) FILTER(WHERE (q.item->>'correct')::integer=(a.item::text)::integer) INTO v_score
   FROM pg_catalog.jsonb_array_elements(v_session.snapshot) WITH ORDINALITY q(item,ord)
   JOIN pg_catalog.jsonb_array_elements(p_answers) WITH ORDINALITY a(item,ord) USING(ord);
  INSERT INTO public.academy_attempts(user_id,module_id,score,maximum) VALUES(p_user,v_session.module_id,v_score,20) RETURNING * INTO v_attempt;
  UPDATE public.academy_exam_sessions SET attempt_id=v_attempt.id,submitted_answers=p_answers WHERE id=v_session.id;
 END IF;
 RETURN pg_catalog.jsonb_build_object('attemptId',v_attempt.id,'score',v_attempt.score,'maximum',20,'passed',v_attempt.score>=16);
END $$;
REVOKE ALL ON FUNCTION public.academy_start_v2(uuid,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.academy_submit_v2(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_start_v2(uuid,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.academy_submit_v2(uuid,uuid,jsonb) TO service_role;
CREATE FUNCTION public.academy_progress_v2(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_levels jsonb;
BEGIN
 IF p_user IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
 SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('level',l.level,'bestScore',l.best_score,'active',l.active) ORDER BY l.level)
 INTO v_levels
 FROM (
  SELECT n.level, (SELECT pg_catalog.max(a.score) FROM public.academy_attempts a WHERE a.user_id=p_user AND a.module_id='wr-xv-2026-12-17-v2-l'||n.level::text AND a.maximum=20) best_score,
   EXISTS(SELECT 1 FROM public.academy_modules m WHERE m.id='wr-xv-2026-12-17-v2-l'||n.level::text AND m.active) active
  FROM pg_catalog.generate_series(1,5) n(level)
 ) l;
 RETURN pg_catalog.jsonb_build_object('version','wr-xv-2026-12-17-v2','levels',v_levels);
END $$;
REVOKE ALL ON FUNCTION public.academy_progress_v2(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_progress_v2(uuid) TO service_role;
COMMIT;
