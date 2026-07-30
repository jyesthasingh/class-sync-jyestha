-- Remove overly permissive write policies (USING/WITH CHECK true).
DROP POLICY IF EXISTS "anyone can add subjects" ON public.subjects;
DROP POLICY IF EXISTS "anyone can add sessions" ON public.sessions;
DROP POLICY IF EXISTS "anyone can retitle sessions" ON public.sessions;
DROP POLICY IF EXISTS "anyone can add sources" ON public.sources;
DROP POLICY IF EXISTS "anyone can add points" ON public.points;
DROP POLICY IF EXISTS "anyone can flag conflicts" ON public.points;

-- Public read access stays intact; revoke direct write privileges.
REVOKE INSERT, UPDATE, DELETE ON public.subjects FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.sessions FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.sources FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.points FROM anon, authenticated;

GRANT SELECT ON public.subjects TO anon, authenticated;
GRANT SELECT ON public.sessions TO anon, authenticated;
GRANT SELECT ON public.sources TO anon, authenticated;
GRANT SELECT ON public.points TO anon, authenticated;

GRANT ALL ON public.subjects TO service_role;
GRANT ALL ON public.sessions TO service_role;
GRANT ALL ON public.sources TO service_role;
GRANT ALL ON public.points TO service_role;