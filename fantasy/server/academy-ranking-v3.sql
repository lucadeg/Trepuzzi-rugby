-- V12 candidate: apply only after V3 staging acceptance. Opt-in, no public identities.
BEGIN;
CREATE TABLE public.academy_ranking_opt_in (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 joined_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.academy_ranking_opt_in ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_ranking_opt_in FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON public.academy_ranking_opt_in TO service_role;
CREATE FUNCTION public.academy_ranking_consent_v3(p_user uuid,p_enabled boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_user IS NULL OR p_enabled IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
 IF p_enabled THEN INSERT INTO public.academy_ranking_opt_in(user_id) VALUES(p_user) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM public.academy_ranking_opt_in WHERE user_id=p_user; END IF;
 RETURN pg_catalog.jsonb_build_object('enabled',p_enabled);
END $$;
CREATE FUNCTION public.academy_ranking_v3(p_user uuid,p_period text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE v_start timestamptz; v_end timestamptz; v_result jsonb;
BEGIN
 IF p_user IS NULL OR p_period IS NULL OR p_period NOT IN ('all','week','month') THEN RAISE EXCEPTION 'invalid_request'; END IF;
 IF p_period<>'all' THEN
  v_start:=pg_catalog.date_trunc(p_period,pg_catalog.now() AT TIME ZONE 'Europe/Rome') AT TIME ZONE 'Europe/Rome';
  v_end:=(pg_catalog.date_trunc(p_period,pg_catalog.now() AT TIME ZONE 'Europe/Rome')+CASE WHEN p_period='week' THEN interval '7 days' ELSE interval '1 month' END) AT TIME ZONE 'Europe/Rome';
 END IF;
 WITH latest AS (
 SELECT DISTINCT ON (s.user_id,s.module_id,q.item->>'id') s.user_id,s.module_id,q.item->>'id' AS question_id,
 (q.item->>'correct')::integer=(a.item::text)::integer AS correct
 FROM public.academy_account_sessions_v3 s
 JOIN public.academy_attempts t ON t.id=s.attempt_id AND t.user_id=s.user_id AND t.module_id=s.module_id AND t.maximum=20
 JOIN public.academy_modules m ON m.id=s.module_id AND m.rules_version='wr-xv-account-500-v1'
 JOIN public.academy_ranking_opt_in c ON c.user_id=s.user_id
 CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(s.snapshot) WITH ORDINALITY q(item,ord)
 JOIN LATERAL pg_catalog.jsonb_array_elements(s.submitted_answers) WITH ORDINALITY a(item,ord) ON a.ord=q.ord
 WHERE (v_start IS NULL OR t.submitted_at>=v_start) AND (v_end IS NULL OR t.submitted_at<v_end) AND t.submitted_at<=pg_catalog.now()
 ORDER BY s.user_id,s.module_id,q.item->>'id',t.submitted_at DESC,t.id DESC
 ), totals AS (
 SELECT user_id,pg_catalog.count(*) FILTER(WHERE correct) AS mastered,pg_catalog.count(*) AS seen FROM latest GROUP BY user_id
 ), ranked AS (
 SELECT *,pg_catalog.rank() OVER(ORDER BY mastered DESC) AS position FROM totals
 ), top_rows AS (
 SELECT * FROM ranked ORDER BY position,user_id LIMIT 20
 )
 SELECT pg_catalog.jsonb_build_object('version','wr-xv-account-500-v1','period',p_period,'start',v_start,'end',v_end,
 'enabled',EXISTS(SELECT 1 FROM public.academy_ranking_opt_in WHERE user_id=p_user),
 'participants',(SELECT pg_catalog.count(*) FROM ranked),
 'mine',(SELECT pg_catalog.jsonb_build_object('position',position,'mastered',mastered,'seen',seen) FROM ranked WHERE user_id=p_user),
 'rows',COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('position',position,'mastered',mastered,'seen',seen,'mine',user_id=p_user) ORDER BY position,user_id) FROM top_rows),'[]'::jsonb)) INTO v_result;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.academy_ranking_v3(uuid,text),public.academy_ranking_consent_v3(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_ranking_v3(uuid,text),public.academy_ranking_consent_v3(uuid,boolean) TO service_role;
COMMIT;
