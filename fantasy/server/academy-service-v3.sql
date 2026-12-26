-- V11 account training release candidate. Independent from V2; isolated staging first. No catalogue activation.
BEGIN;
CREATE TABLE public.academy_account_sessions_v3 (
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
ALTER TABLE public.academy_account_sessions_v3 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_account_sessions_v3 FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_account_sessions_v3 TO service_role;
CREATE INDEX academy_account_sessions_v3_owner_idx ON public.academy_account_sessions_v3(user_id,module_id,created_at DESC);
CREATE INDEX academy_attempt_progress_v3_idx ON public.academy_attempts(user_id,module_id,score);

CREATE FUNCTION public.academy_start_v3(p_user uuid,p_level integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_module text; v_session public.academy_account_sessions_v3%ROWTYPE; v_snapshot jsonb; v_public jsonb;
BEGIN
 IF p_user IS NULL OR p_level IS NULL OR p_level NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'invalid_request'; END IF;
 PERFORM pg_catalog.set_config('treputium.academy_user',p_user::text,true);
 v_module := 'wr-xv-account-500-v1-l'||p_level::text;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.academy_modules WHERE id=v_module AND active AND rules_version='wr-xv-account-500-v1') THEN RAISE EXCEPTION 'catalogue_unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.generate_series(1,p_level-1) l WHERE NOT EXISTS(
  SELECT 1 FROM public.academy_attempts a WHERE a.user_id=p_user AND a.module_id='wr-xv-account-500-v1-l'||l::text AND a.maximum=20 AND a.score>=16))
 THEN RAISE EXCEPTION 'level_locked'; END IF;
 SELECT * INTO v_session FROM public.academy_account_sessions_v3 WHERE user_id=p_user AND module_id=v_module AND attempt_id IS NULL AND expires_at>pg_catalog.now() ORDER BY created_at DESC LIMIT 1;
 IF NOT FOUND THEN
  IF (SELECT pg_catalog.count(*) FROM public.academy_questions WHERE module_id=v_module AND pg_catalog.jsonb_array_length(options)=4)<>100 OR (SELECT pg_catalog.count(*) FROM public.academy_questions WHERE module_id=v_module)<>100 THEN RAISE EXCEPTION 'invalid_catalogue'; END IF;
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
   ORDER BY EXISTS(SELECT 1 FROM public.academy_account_sessions_v3 prior
    CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(prior.snapshot) AS p(item)
    WHERE prior.user_id=p_user AND prior.module_id=v_module AND prior.attempt_id IS NOT NULL AND p.item->>'id'=q.id::text),pg_catalog.random()
   LIMIT 20
  ) items;
  IF v_snapshot IS NULL OR pg_catalog.jsonb_array_length(v_snapshot)<>20 THEN RAISE EXCEPTION 'invalid_catalogue'; END IF;
  INSERT INTO public.academy_account_sessions_v3(user_id,module_id,snapshot) VALUES(p_user,v_module,v_snapshot) RETURNING * INTO v_session;
 END IF;
 SELECT pg_catalog.jsonb_agg(q.item - 'correct' - 'explanation' ORDER BY q.ord) INTO v_public FROM pg_catalog.jsonb_array_elements(v_session.snapshot) WITH ORDINALITY q(item,ord);
 RETURN pg_catalog.jsonb_build_object('sessionId',v_session.id,'level',p_level,'expiresAt',v_session.expires_at,'questions',v_public);
END $$;

CREATE FUNCTION public.academy_submit_v3(p_user uuid,p_session uuid,p_answers jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_session public.academy_account_sessions_v3%ROWTYPE; v_attempt public.academy_attempts%ROWTYPE; v_score integer;
BEGIN
 IF p_user IS NULL OR p_session IS NULL OR p_answers IS NULL OR pg_catalog.jsonb_typeof(p_answers)<>'array' THEN RAISE EXCEPTION 'invalid_request'; END IF;
 PERFORM pg_catalog.set_config('treputium.academy_user',p_user::text,true);
 IF pg_catalog.jsonb_array_length(p_answers)<>20 THEN RAISE EXCEPTION 'invalid_answers'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(p_answers) a(v) WHERE pg_catalog.jsonb_typeof(a.v)<>'number' OR a.v::text NOT IN ('0','1','2','3')) THEN RAISE EXCEPTION 'invalid_answers'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 SELECT * INTO v_session FROM public.academy_account_sessions_v3 WHERE id=p_session AND user_id=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'session_unavailable'; END IF;
 IF v_session.attempt_id IS NOT NULL THEN
  IF v_session.submitted_answers IS DISTINCT FROM p_answers THEN RAISE EXCEPTION 'submission_conflict'; END IF;
  SELECT * INTO STRICT v_attempt FROM public.academy_attempts WHERE id=v_session.attempt_id AND user_id=p_user;
 ELSE
  IF v_session.expires_at<=pg_catalog.now() THEN RAISE EXCEPTION 'session_expired'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.academy_modules WHERE id=v_session.module_id AND active AND rules_version='wr-xv-account-500-v1') THEN RAISE EXCEPTION 'catalogue_unavailable'; END IF;
  SELECT pg_catalog.count(*) FILTER(WHERE (q.item->>'correct')::integer=(a.item::text)::integer) INTO v_score
   FROM pg_catalog.jsonb_array_elements(v_session.snapshot) WITH ORDINALITY q(item,ord)
   JOIN pg_catalog.jsonb_array_elements(p_answers) WITH ORDINALITY a(item,ord) USING(ord);
  INSERT INTO public.academy_attempts(user_id,module_id,score,maximum) VALUES(p_user,v_session.module_id,v_score,20) RETURNING * INTO v_attempt;
  UPDATE public.academy_account_sessions_v3 SET attempt_id=v_attempt.id,submitted_answers=p_answers WHERE id=v_session.id;
 END IF;
 RETURN pg_catalog.jsonb_build_object('attemptId',v_attempt.id,'score',v_attempt.score,'maximum',20,'passed',v_attempt.score>=16);
END $$;
REVOKE ALL ON FUNCTION public.academy_start_v3(uuid,integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.academy_submit_v3(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_start_v3(uuid,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.academy_submit_v3(uuid,uuid,jsonb) TO service_role;
CREATE FUNCTION public.academy_progress_v3(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_levels jsonb;
BEGIN
 IF p_user IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
 PERFORM pg_catalog.set_config('treputium.academy_user',p_user::text,true);
 WITH latest AS (
  SELECT DISTINCT ON (s.module_id,q.item->>'id') s.module_id,q.item->>'id' AS question_id,
    (q.item->>'correct')::integer=(a.item::text)::integer AS correct
  FROM public.academy_account_sessions_v3 s
  JOIN public.academy_attempts t ON t.id=s.attempt_id AND t.user_id=p_user AND t.module_id=s.module_id
  CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(s.snapshot) WITH ORDINALITY q(item,ord)
  JOIN LATERAL pg_catalog.jsonb_array_elements(s.submitted_answers) WITH ORDINALITY a(item,ord) ON a.ord=q.ord
  WHERE s.user_id=p_user
  ORDER BY s.module_id,q.item->>'id',t.submitted_at DESC,t.id DESC
 ), coverage AS (
  SELECT module_id,pg_catalog.count(*) AS seen,pg_catalog.count(*) FILTER(WHERE correct) AS mastered
  FROM latest GROUP BY module_id
 ), scores AS (
  SELECT module_id,pg_catalog.max(score) AS best,pg_catalog.count(*) AS attempts
  FROM public.academy_attempts WHERE user_id=p_user AND maximum=20 GROUP BY module_id
 )
 SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('level',n.level,'active',COALESCE(m.active,false),
  'bestScore',s.best,'attempts',COALESCE(s.attempts,0),'seen',COALESCE(c.seen,0),'mastered',COALESCE(c.mastered,0),'total',100) ORDER BY n.level)
 INTO v_levels
 FROM pg_catalog.generate_series(1,5) n(level)
 LEFT JOIN public.academy_modules m ON m.id='wr-xv-account-500-v1-l'||n.level::text AND m.rules_version='wr-xv-account-500-v1'
 LEFT JOIN scores s ON s.module_id=m.id LEFT JOIN coverage c ON c.module_id=m.id;
 RETURN pg_catalog.jsonb_build_object('version','wr-xv-account-500-v1','levels',v_levels);
END $$;
REVOKE ALL ON FUNCTION public.academy_progress_v3(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_progress_v3(uuid) TO service_role;
COMMIT;
