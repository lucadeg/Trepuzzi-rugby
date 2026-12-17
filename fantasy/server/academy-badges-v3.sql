-- V13 staging candidate; awards are permanent, account-only and non-monetary.
BEGIN;
CREATE TABLE public.academy_account_badges_v3 (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 badge_id text NOT NULL CHECK(badge_id IN ('first','three','five','perfect','explorer','half','all','mastery')),
 earned_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,badge_id)
);
ALTER TABLE public.academy_account_badges_v3 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_account_badges_v3 FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.academy_account_badges_v3 TO service_role;
CREATE FUNCTION public.academy_badges_v3(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_progress jsonb; v_levels integer; v_seen integer; v_mastered integer; v_perfect integer; v_result jsonb;
BEGIN
 IF p_user IS NULL THEN RAISE EXCEPTION 'invalid_request'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user::text,0));
 v_progress:=public.academy_progress_v3(p_user);
 SELECT count(*) FILTER(WHERE (l->>'bestScore')::integer>=16),COALESCE(sum((l->>'seen')::integer),0),COALESCE(sum((l->>'mastered')::integer),0),count(*) FILTER(WHERE (l->>'bestScore')::integer=20)
 INTO v_levels,v_seen,v_mastered,v_perfect FROM pg_catalog.jsonb_array_elements(v_progress->'levels') l;
 INSERT INTO public.academy_account_badges_v3(user_id,badge_id)
 SELECT p_user,id FROM (VALUES ('first',v_levels,1),('three',v_levels,3),('five',v_levels,5),('perfect',v_perfect,1),('explorer',v_seen,25),('half',v_seen,50),('all',v_seen,500),('mastery',v_mastered,500)) b(id,value,target)
 WHERE value>=target ON CONFLICT DO NOTHING;
 SELECT pg_catalog.jsonb_build_object('version','wr-xv-account-500-v1','awards',COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',badge_id,'earnedAt',earned_at) ORDER BY badge_id),'[]'::jsonb))
 INTO v_result FROM public.academy_account_badges_v3 WHERE user_id=p_user;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.academy_badges_v3(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.academy_badges_v3(uuid) TO service_role;
COMMIT;
