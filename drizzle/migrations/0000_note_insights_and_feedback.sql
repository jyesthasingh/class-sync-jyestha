CREATE TABLE public.note_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('view', 'contribute', 'export')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.note_interactions TO service_role;
ALTER TABLE public.note_interactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.note_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  is_useful boolean NOT NULL,
  missing text CHECK (missing IS NULL OR char_length(missing) <= 180),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.note_feedback TO service_role;
ALTER TABLE public.note_feedback ENABLE ROW LEVEL SECURITY;

CREATE INDEX note_interactions_session_event_idx ON public.note_interactions (session_id, event_type, created_at DESC);
CREATE INDEX note_feedback_session_idx ON public.note_feedback (session_id, created_at DESC);