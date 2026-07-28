GRANT UPDATE ON public.points TO anon, authenticated;
CREATE POLICY "anyone can flag conflicts" ON public.points FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);