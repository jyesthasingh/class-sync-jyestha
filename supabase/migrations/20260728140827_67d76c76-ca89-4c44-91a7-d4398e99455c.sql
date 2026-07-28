
CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  accent text NOT NULL DEFAULT 'finance',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.subjects TO anon, authenticated;
GRANT ALL ON public.subjects TO service_role;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "subjects readable by everyone" ON public.subjects FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone can add subjects" ON public.subjects FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE TABLE public.sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  topic text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_id, session_date)
);
GRANT SELECT, INSERT, UPDATE ON public.sessions TO anon, authenticated;
GRANT ALL ON public.sessions TO service_role;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sessions readable by everyone" ON public.sessions FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone can add sessions" ON public.sessions FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "anyone can retitle sessions" ON public.sessions FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

CREATE TABLE public.sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  contributor text NOT NULL DEFAULT 'Anonymous',
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','photo')),
  content text NOT NULL,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.sources TO anon, authenticated;
GRANT ALL ON public.sources TO service_role;
ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sources readable by everyone" ON public.sources FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone can add sources" ON public.sources FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE TABLE public.points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('concept','example','deadline','announcement')),
  content text NOT NULL,
  due_date date,
  conflict_group text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX points_session_idx ON public.points(session_id);
GRANT SELECT, INSERT ON public.points TO anon, authenticated;
GRANT ALL ON public.points TO service_role;
ALTER TABLE public.points ENABLE ROW LEVEL SECURITY;
CREATE POLICY "points readable by everyone" ON public.points FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "anyone can add points" ON public.points FOR INSERT TO anon, authenticated WITH CHECK (true);

-- ---------- Seed data ----------
INSERT INTO public.subjects (id, name, accent) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Corporate Finance', 'finance'),
  ('22222222-2222-4222-8222-222222222222', 'Marketing Management', 'marketing'),
  ('33333333-3333-4333-8333-333333333333', 'Operations Management', 'operations');

INSERT INTO public.sessions (id, subject_id, session_date, topic) VALUES
  ('a1111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111111', '2026-07-20', 'WACC and Optimal Capital Structure'),
  ('a1111111-1111-4111-8111-111111111102', '11111111-1111-4111-8111-111111111111', '2026-07-23', 'Dividend Policy and Signalling'),
  ('a2222222-2222-4222-8222-222222222201', '22222222-2222-4222-8222-222222222222', '2026-07-21', 'Segmentation, Targeting and Positioning'),
  ('a2222222-2222-4222-8222-222222222202', '22222222-2222-4222-8222-222222222222', '2026-07-24', 'Brand Equity and Line Extensions'),
  ('a3333333-3333-4333-8333-333333333301', '33333333-3333-4333-8333-333333333333', '2026-07-22', 'Lean and the Toyota Production System'),
  ('a3333333-3333-4333-8333-333333333302', '33333333-3333-4333-8333-333333333333', '2026-07-27', 'Queuing Theory and Service Capacity');

INSERT INTO public.sources (id, session_id, contributor, kind, content) VALUES
  ('b0000001-0000-4000-8000-000000000001', 'a1111111-1111-4111-8111-111111111101', 'Ananya R.', 'text',
   'WACC = E/V*Re + D/V*Rd*(1-t). Prof stressed using market values, not book values, for E and D. Cost of equity via CAPM: Re = Rf + beta*(Rm - Rf); used 7.1% Rf on the 10Y G-Sec. Trade-off theory: tax shield vs expected bankruptcy costs, optimum where marginal benefit = marginal cost. Worked the Asian Paints numbers in class. Group submission for the capital structure memo is due 5 August.'),
  ('b0000001-0000-4000-8000-000000000002', 'a1111111-1111-4111-8111-111111111101', 'Karthik M.', 'photo',
   'WACC -> weighted avg cost of capital, weights at MARKET value. CAPM for Re. Trade off theory: debt tax shield vs bankruptcy cost. Pecking order: internal funds > debt > equity (Myers). Beta needs unlevering + relevering when comparing to peers (Hamada). Case ref: Asian Paints, also mentioned Marriott (HBS) for divisional hurdle rates. Cap structure memo due 7 Aug (per slide). Quiz 2 moved to 12 Aug. Guest lecture by alum from Kotak next Friday.'),
  ('b0000001-0000-4000-8000-000000000003', 'a1111111-1111-4111-8111-111111111101', 'Priya S.', 'text',
   'Adding what I got from a friend: Hamada equation for relevering beta, and the point that a firm should not use a single hurdle rate across divisions - that was the Marriott case. Also the prof said the memo is 3 pages max.'),
  ('b0000002-0000-4000-8000-000000000001', 'a1111111-1111-4111-8111-111111111102', 'Ananya R.', 'text',
   'Dividend irrelevance under MM assumptions (no taxes, no transaction costs). Signalling: dividend increases read as management confidence in sustainable cash flows. Clientele effect. Buybacks vs dividends - flexibility argument. Case: ITC payout policy discussion.'),
  ('b0000003-0000-4000-8000-000000000001', 'a2222222-2222-4222-8222-222222222201', 'Rohan T.', 'text',
   'STP framework. Segmentation bases: demographic, geographic, psychographic, behavioural - prof said behavioural is most actionable for FMCG. Targeting: undifferentiated, differentiated, concentrated. Positioning statement template: For [target] who [need], our brand is [frame of reference] that [point of difference]. Case: Nike vs Decathlon in India. Positioning assignment due 3 August.'),
  ('b0000004-0000-4000-8000-000000000001', 'a2222222-2222-4222-8222-222222222202', 'Meera J.', 'text',
   'Keller CBBE pyramid: salience, performance/imagery, judgements/feelings, resonance. Brand equity as a differential effect of brand knowledge on consumer response. Line extension risks: cannibalisation and dilution. Cases: Tata Salt moving into spices, Maggi post-2015 recovery. Mid-term case write-up due 14 August.'),
  ('b0000005-0000-4000-8000-000000000001', 'a3333333-3333-4333-8333-333333333301', 'Devansh K.', 'text',
   'Seven wastes (muda): overproduction, waiting, transport, over-processing, inventory, motion, defects. Jidoka and just-in-time as the two TPS pillars. Kanban pull signals. Heijunka for level scheduling. Case: Toyota Georgetown plant. Simulation exercise submission due 8 August.'),
  ('b0000006-0000-4000-8000-000000000001', 'a3333333-3333-4333-8333-333333333302', 'Devansh K.', 'text',
   'M/M/1 basics: utilisation rho = lambda/mu, Lq = rho^2/(1-rho). Key intuition - waiting time explodes non-linearly as utilisation approaches 1, so plan for 80-85%. Pooling servers reduces wait. Case: bank teller staffing at HDFC branch. Class test on queuing on 18 August.');

UPDATE public.sources SET image_url = 'handwritten-notes-sample'
  WHERE id = 'b0000001-0000-4000-8000-000000000002';

INSERT INTO public.points (session_id, source_id, category, content, due_date, conflict_group) VALUES
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000001', 'concept', 'WACC = (E/V)·Re + (D/V)·Rd·(1−t); weights must use market values, not book values.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000001', 'concept', 'Cost of equity via CAPM: Re = Rf + β(Rm − Rf). Class used 7.1% as Rf (10Y G-Sec).', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000001', 'concept', 'Trade-off theory: the optimum is where the marginal debt tax shield equals marginal expected bankruptcy cost.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000002', 'concept', 'Pecking order theory (Myers): internal funds → debt → equity, driven by information asymmetry.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000003', 'concept', 'Hamada equation: unlever and relever beta when borrowing a comparable firm''s beta.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000003', 'concept', 'A single firm-wide hurdle rate misprices divisions with different risk profiles.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000001', 'example', 'Asian Paints — worked through the capital structure numbers in class.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000002', 'example', 'Marriott Corporation (HBS) — divisional hurdle rates.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000001', 'deadline', 'Group capital structure memo due 5 August (max 3 pages).', '2026-08-05', 'capstructure-memo'),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000002', 'deadline', 'Capital structure memo due 7 August, as written on the slide.', '2026-08-07', 'capstructure-memo'),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000002', 'deadline', 'Quiz 2 moved to 12 August.', '2026-08-12', NULL),
  ('a1111111-1111-4111-8111-111111111101', 'b0000001-0000-4000-8000-000000000002', 'announcement', 'Guest lecture by a Kotak alum next Friday.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111102', 'b0000002-0000-4000-8000-000000000001', 'concept', 'Dividend irrelevance holds only under MM assumptions: no taxes, no transaction costs.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111102', 'b0000002-0000-4000-8000-000000000001', 'concept', 'Signalling: a dividend increase is read as confidence in sustainable cash flows.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111102', 'b0000002-0000-4000-8000-000000000001', 'concept', 'Clientele effect; buybacks offer more flexibility than a committed dividend.', NULL, NULL),
  ('a1111111-1111-4111-8111-111111111102', 'b0000002-0000-4000-8000-000000000001', 'example', 'ITC payout policy discussion.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222201', 'b0000003-0000-4000-8000-000000000001', 'concept', 'Segmentation bases: demographic, geographic, psychographic, behavioural — behavioural is the most actionable for FMCG.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222201', 'b0000003-0000-4000-8000-000000000001', 'concept', 'Targeting strategies: undifferentiated, differentiated, concentrated.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222201', 'b0000003-0000-4000-8000-000000000001', 'concept', 'Positioning template: For [target] who [need], our brand is [frame of reference] that [point of difference].', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222201', 'b0000003-0000-4000-8000-000000000001', 'example', 'Nike vs Decathlon in India — contrasting positioning.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222201', 'b0000003-0000-4000-8000-000000000001', 'deadline', 'Positioning assignment due 3 August.', '2026-08-03', NULL),
  ('a2222222-2222-4222-8222-222222222202', 'b0000004-0000-4000-8000-000000000001', 'concept', 'Keller CBBE pyramid: salience → performance/imagery → judgements/feelings → resonance.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222202', 'b0000004-0000-4000-8000-000000000001', 'concept', 'Brand equity = differential effect of brand knowledge on consumer response.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222202', 'b0000004-0000-4000-8000-000000000001', 'concept', 'Line extension risks: cannibalisation and brand dilution.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222202', 'b0000004-0000-4000-8000-000000000001', 'example', 'Tata Salt extending into spices; Maggi''s post-2015 recovery.', NULL, NULL),
  ('a2222222-2222-4222-8222-222222222202', 'b0000004-0000-4000-8000-000000000001', 'deadline', 'Mid-term case write-up due 14 August.', '2026-08-14', NULL),
  ('a3333333-3333-4333-8333-333333333301', 'b0000005-0000-4000-8000-000000000001', 'concept', 'Seven wastes (muda): overproduction, waiting, transport, over-processing, inventory, motion, defects.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333301', 'b0000005-0000-4000-8000-000000000001', 'concept', 'The two TPS pillars: jidoka (autonomation) and just-in-time.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333301', 'b0000005-0000-4000-8000-000000000001', 'concept', 'Kanban as a pull signal; heijunka for level scheduling.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333301', 'b0000005-0000-4000-8000-000000000001', 'example', 'Toyota Georgetown plant.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333301', 'b0000005-0000-4000-8000-000000000001', 'deadline', 'Lean simulation exercise submission due 8 August.', '2026-08-08', NULL),
  ('a3333333-3333-4333-8333-333333333302', 'b0000006-0000-4000-8000-000000000001', 'concept', 'M/M/1: utilisation ρ = λ/μ, queue length Lq = ρ²/(1−ρ).', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333302', 'b0000006-0000-4000-8000-000000000001', 'concept', 'Waiting time rises non-linearly as utilisation nears 1 — plan capacity for 80–85%.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333302', 'b0000006-0000-4000-8000-000000000001', 'concept', 'Pooling servers reduces average waiting time.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333302', 'b0000006-0000-4000-8000-000000000001', 'example', 'Bank teller staffing at an HDFC branch.', NULL, NULL),
  ('a3333333-3333-4333-8333-333333333302', 'b0000006-0000-4000-8000-000000000001', 'deadline', 'Class test on queuing theory on 18 August.', '2026-08-18', NULL);
