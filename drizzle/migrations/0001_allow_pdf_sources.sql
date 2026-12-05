ALTER TABLE public.sources DROP CONSTRAINT IF EXISTS sources_kind_check;
ALTER TABLE public.sources ADD CONSTRAINT sources_kind_check CHECK (kind IN ('text', 'photo', 'pdf'));