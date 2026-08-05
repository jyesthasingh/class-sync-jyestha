import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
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
        kind: z.enum(["text", "photo"]),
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
