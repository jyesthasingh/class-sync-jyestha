import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRecentWeekStarts } from "./insights-aggregation";
import {
  extractHandwrittenText,
  generateAdditionalContext,
  orderPhotoPages,
  serverSupabase,
  synthesiseSource,
} from "./ai.server";

export const extractNotesFromPhoto = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({ imageDataUrl: z.string().min(32).max(9_000_000) })
      .parse(input),
  )
  .handler(async ({ data }) => extractHandwrittenText(data.imageDataUrl));

export const detectPhotoOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        pages: z.array(z.object({ text: z.string().max(20000) })).min(2).max(12),
      })
      .parse(input),
  )
  .handler(async ({ data }) => orderPhotoPages(data.pages));

export const sessionAdditionalContext = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ sessionId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const supabase = serverSupabase();

    const { data: session, error } = await supabase
      .from("sessions")
      .select("id, topic, subjects(name)")
      .eq("id", data.sessionId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!session) throw new Error("That session no longer exists.");

    const { data: points } = await supabase
      .from("points")
      .select("content")
      .eq("session_id", data.sessionId);

    const items = await generateAdditionalContext({
      subject: session.subjects?.name ?? "",
      topic: session.topic ?? "",
      points: (points ?? []).map((p) => p.content),
    });

    return { items };
  });



export const contributeSource = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        sessionId: z.string().uuid(),
        contributor: z.string().trim().min(1).max(60),
        kind: z.enum(["text", "photo", "pdf"]),
        content: z.string().trim().min(10).max(20000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();

    const { data: session, error: sessionError } = await supabase
      .from("sessions")
      .select("id, session_date, topic")
      .eq("id", data.sessionId)
      .maybeSingle();
    if (sessionError) throw new Error(sessionError.message);
    if (!session) throw new Error("That session no longer exists.");

    const { data: existing, error: existingError } = await supabase
      .from("points")
      .select("id, category, content, due_date, conflict_group")
      .eq("session_id", data.sessionId);
    if (existingError) throw new Error(existingError.message);

    const { data: source, error: sourceError } = await supabase
      .from("sources")
      .insert({
        session_id: data.sessionId,
        contributor: data.contributor,
        kind: data.kind,
        content: data.content,
        image_url: data.kind === "photo" ? "photo-upload" : null,
      })
      .select("id")
      .single();
    if (sourceError) throw new Error(sourceError.message);

    const synthesised = await synthesiseSource({
      topic: session.topic ?? "",
      sessionDate: session.session_date,
      existing: existing ?? [],
      newText: data.content,
    });

    const existingById = new Map((existing ?? []).map((p) => [p.id, p]));
    const rows: Array<{
      session_id: string;
      source_id: string;
      category: string;
      content: string;
      due_date: string | null;
      conflict_group: string | null;
    }> = [];
    const groupUpdates: Array<{ id: string; group: string }> = [];

    for (const point of synthesised.points) {
      let group: string | null = null;
      const target = point.conflicts_with ? existingById.get(point.conflicts_with) : undefined;
      if (target) {
        group = target.conflict_group ?? `c-${target.id.slice(0, 8)}-${Date.now()}`;
        if (!target.conflict_group) groupUpdates.push({ id: target.id, group });
      }
      rows.push({
        session_id: data.sessionId,
        source_id: source.id,
        category: point.category,
        content: point.content.trim(),
        due_date: point.category === "deadline" ? (point.due_date ?? null) : null,
        conflict_group: group,
      });
    }

    for (const update of groupUpdates) {
      await supabase.from("points").update({ conflict_group: update.group }).eq("id", update.id);
    }

    if (rows.length) {
      const { error: insertError } = await supabase.from("points").insert(rows);
      if (insertError) throw new Error(insertError.message);
    }

    const lowConfidence = synthesised.confidence < 0.6 || rows.length === 0;

    // Activity rows intentionally contain no contributor name or identity.
    await supabase.from("note_interactions").insert({
      session_id: data.sessionId,
      event_type: "contribute",
    });

    return {
      added: rows.length,
      conflicts: rows.filter((r) => r.conflict_group).length,
      confidence: synthesised.confidence,
      lowConfidence,
      warning: synthesised.warning,
    };

  });

const SUBJECT_ACCENTS = ["finance", "marketing", "operations"] as const;

async function resolveSubjectId(
  supabase: ReturnType<typeof serverSupabase>,
  name: string,
): Promise<string> {
  const clean = name.trim();
  const { data: existing, error } = await supabase
    .from("subjects")
    .select("id, name")
    .ilike("name", clean);
  if (error) throw new Error(error.message);
  const match = (existing ?? []).find(
    (subject) => subject.name.trim().toLowerCase() === clean.toLowerCase(),
  );
  if (match) return match.id;

  const { count, error: countError } = await supabase
    .from("subjects")
    .select("id", { count: "exact", head: true });
  if (countError) throw new Error(countError.message);

  const { data: created, error: createError } = await supabase
    .from("subjects")
    .insert({ name: clean, accent: SUBJECT_ACCENTS[(count ?? 0) % SUBJECT_ACCENTS.length] })
    .select("id")
    .single();
  if (createError) throw new Error(createError.message);
  return created.id;
}

export const createSession = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        subjectName: z.string().trim().min(1).max(80),
        sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        topic: z.string().trim().max(160).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();
    const subjectId = await resolveSubjectId(supabase, data.subjectName);

    const { data: existing, error: findError } = await supabase
      .from("sessions")
      .select("id")
      .eq("subject_id", subjectId)
      .eq("session_date", data.sessionDate)
      .maybeSingle();
    if (findError) throw new Error(findError.message);

    if (existing) {
      if (data.topic) {
        await supabase.from("sessions").update({ topic: data.topic }).eq("id", existing.id);
      }
      return { id: existing.id, created: false };
    }

    const { data: created, error: createError } = await supabase
      .from("sessions")
      .insert({
        subject_id: subjectId,
        session_date: data.sessionDate,
        topic: data.topic || null,
      })
      .select("id")
      .single();
    if (createError) throw new Error(createError.message);

    return { id: created.id, created: true };
  });

export const updateSession = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        sessionId: z.string().uuid(),
        subjectName: z.string().trim().min(1).max(80),
        sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        topic: z.string().trim().max(160).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();
    const subjectId = await resolveSubjectId(supabase, data.subjectName);

    const { data: clash, error: clashError } = await supabase
      .from("sessions")
      .select("id")
      .eq("subject_id", subjectId)
      .eq("session_date", data.sessionDate)
      .neq("id", data.sessionId)
      .maybeSingle();
    if (clashError) throw new Error(clashError.message);
    if (clash) throw new Error("Another session already exists for that subject and date.");

    const { error } = await supabase
      .from("sessions")
      .update({
        subject_id: subjectId,
        session_date: data.sessionDate,
        topic: data.topic?.trim() || null,
      })
      .eq("id", data.sessionId);
    if (error) throw new Error(error.message);

    return { ok: true };
  });

export const updateSource = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        sourceId: z.string().uuid(),
        content: z.string().trim().min(10).max(20000),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();

    const { data: source, error: findError } = await supabase
      .from("sources")
      .select("id, session_id")
      .eq("id", data.sourceId)
      .maybeSingle();
    if (findError) throw new Error(findError.message);
    if (!source) throw new Error("That source no longer exists.");

    const { error } = await supabase
      .from("sources")
      .update({ content: data.content })
      .eq("id", data.sourceId);
    if (error) throw new Error(error.message);

    const { rebuildSessionPoints } = await import("./session-edit.server");
    return rebuildSessionPoints(source.session_id);
  });

export const deleteSource = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ sourceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();

    const { data: source, error: findError } = await supabase
      .from("sources")
      .select("id, session_id")
      .eq("id", data.sourceId)
      .maybeSingle();
    if (findError) throw new Error(findError.message);
    if (!source) throw new Error("That source no longer exists.");

    const { error: pointsError } = await supabase
      .from("points")
      .delete()
      .eq("source_id", data.sourceId);
    if (pointsError) throw new Error(pointsError.message);

    const { error } = await supabase.from("sources").delete().eq("id", data.sourceId);
    if (error) throw new Error(error.message);

    const { rebuildSessionPoints } = await import("./session-edit.server");
    return rebuildSessionPoints(source.session_id);
  });

export const deleteSession = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z.object({ sessionId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();

    const { error: pointsError } = await supabase
      .from("points")
      .delete()
      .eq("session_id", data.sessionId);
    if (pointsError) throw new Error(pointsError.message);

    const { error: sourcesError } = await supabase
      .from("sources")
      .delete()
      .eq("session_id", data.sessionId);
    if (sourcesError) throw new Error(sourcesError.message);

    const { error } = await supabase.from("sessions").delete().eq("id", data.sessionId);
    if (error) throw new Error(error.message);

    return { ok: true };
  });

export const logNoteInteraction = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        sessionId: z.string().uuid(),
        eventType: z.enum(["view", "export"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();
    const { error } = await supabase.from("note_interactions").insert({
      session_id: data.sessionId,
      event_type: data.eventType,
    });
    if (error) throw new Error("This activity could not be recorded.");
    return { ok: true };
  });

export const recordNoteFeedback = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        sessionId: z.string().uuid(),
        useful: z.boolean(),
        missing: z.string().trim().max(180).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const supabase = serverSupabase();
    // Remove common direct identifiers before saving the optional free-text note.
    const missing = (data.missing ?? "")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]")
      .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[redacted]")
      .trim();
    const { error } = await supabase.from("note_feedback").insert({
      session_id: data.sessionId,
      is_useful: data.useful,
      missing: missing || null,
    });
    if (error) throw new Error("Your feedback could not be saved.");
    return { ok: true };
  });

export type UsageInsightsData = {
  totalNotes: number;
  uniqueContributors: number;
  courses: Array<{
    id: string;
    name: string;
    noteCount: number;
    usefulCount: number;
    feedbackCount: number;
  }>;
  weeks: Array<{ start: string; label: string; count: number }>;
  mostViewed: Array<{ sessionId: string; title: string; views: number }>;
};

export const usageInsights = createServerFn({ method: "GET" }).handler(
  async (): Promise<UsageInsightsData> => {
    const supabase = serverSupabase();
    const [subjectsResult, sessionsResult] = await Promise.all([
      supabase.from("subjects").select("id, name").order("name"),
      supabase
        .from("sessions")
        .select("id, topic, subject_id, subjects(name)"),
    ]);
    if (subjectsResult.error) throw new Error("Courses could not be loaded.");
    if (sessionsResult.error) throw new Error("Notes could not be loaded.");

    const readPages = async <T,>(
      loadPage: (start: number, end: number) => PromiseLike<{
        data: T[] | null;
        error: { message: string } | null;
      }>,
    ): Promise<T[]> => {
      const all: T[] = [];
      for (let start = 0; ; start += 1000) {
        const { data, error } = await loadPage(start, start + 999);
        if (error) throw new Error("Usage insights could not be loaded.");
        const page = data ?? [];
        all.push(...page);
        if (page.length < 1000) return all;
      }
    };

    const [sources, interactions, feedback] = await Promise.all([
      readPages((start, end) =>
        supabase.from("sources").select("session_id, contributor, created_at").range(start, end),
      ),
      readPages((start, end) =>
        supabase.from("note_interactions").select("session_id, event_type").range(start, end),
      ),
      readPages((start, end) =>
        supabase.from("note_feedback").select("session_id, is_useful").range(start, end),
      ),
    ]);

    const sourcesBySession = new Map<string, number>();
    const contributors = new Set<string>();
    for (const source of sources) {
      sourcesBySession.set(source.session_id, (sourcesBySession.get(source.session_id) ?? 0) + 1);
      if (source.contributor.trim()) contributors.add(source.contributor.trim().toLowerCase());
    }

    const feedbackBySession = new Map<string, { useful: number; total: number }>();
    for (const entry of feedback) {
      const current = feedbackBySession.get(entry.session_id) ?? { useful: 0, total: 0 };
      current.total += 1;
      if (entry.is_useful) current.useful += 1;
      feedbackBySession.set(entry.session_id, current);
    }

    const courseStats = new Map<string, { noteCount: number; usefulCount: number; feedbackCount: number }>();
    const sessionSubjects = new Map<string, string>();
    for (const session of sessionsResult.data ?? []) {
      sessionSubjects.set(session.id, session.subject_id);
      const current = courseStats.get(session.subject_id) ?? { noteCount: 0, usefulCount: 0, feedbackCount: 0 };
      const sessionFeedback = feedbackBySession.get(session.id);
      current.noteCount += sourcesBySession.get(session.id) ?? 0;
      current.usefulCount += sessionFeedback?.useful ?? 0;
      current.feedbackCount += sessionFeedback?.total ?? 0;
      courseStats.set(session.subject_id, current);
    }

    const starts = getRecentWeekStarts(new Date());
    const startDate = new Date(`${starts[0]}T00:00:00.000Z`);
    const nextWeek = new Date(`${starts[starts.length - 1]}T00:00:00.000Z`);
    nextWeek.setUTCDate(nextWeek.getUTCDate() + 7);
    const weekEnd = nextWeek.getTime();
    const weeks = starts.map((start) => {
      const from = new Date(`${start}T00:00:00.000Z`).getTime();
      const to = from + 7 * 24 * 60 * 60 * 1000;
      return {
        start,
        label: new Date(`${start}T00:00:00.000Z`).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        }),
        count: sources.filter((source) => {
          const created = new Date(source.created_at).getTime();
          return created >= from && created < to && created >= startDate.getTime() && created < weekEnd;
        }).length,
      };
    });

    const viewsBySession = new Map<string, number>();
    for (const interaction of interactions) {
      if (interaction.event_type === "view") {
        viewsBySession.set(interaction.session_id, (viewsBySession.get(interaction.session_id) ?? 0) + 1);
      }
    }
    const titleBySession = new Map(
      (sessionsResult.data ?? []).map((session) => [session.id, session.topic?.trim() || "Untitled session"]),
    );

    return {
      totalNotes: sources.length,
      uniqueContributors: contributors.size,
      courses: (subjectsResult.data ?? []).map((subject) => ({
        id: subject.id,
        name: subject.name,
        ...(courseStats.get(subject.id) ?? { noteCount: 0, usefulCount: 0, feedbackCount: 0 }),
      })),
      weeks,
      mostViewed: [...viewsBySession.entries()]
        .map(([sessionId, views]) => ({ sessionId, title: titleBySession.get(sessionId) ?? "Untitled session", views }))
        .sort((left, right) => right.views - left.views)
        .slice(0, 5),
    };
  },
);
