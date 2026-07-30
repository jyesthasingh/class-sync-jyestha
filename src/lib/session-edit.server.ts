import { reconsolidateSession, serverSupabase } from "./ai.server";

/**
 * Recomputes the consolidated note for a session from the sources it currently
 * has, then replaces the stored points atomically enough for our purposes:
 * the new points are only written after the AI pass succeeds.
 */
export async function rebuildSessionPoints(sessionId: string) {
  const supabase = serverSupabase();

  const { data: session, error: sessionError } = await supabase
    .from("sessions")
    .select("id, session_date, topic")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError) throw new Error(sessionError.message);
  if (!session) throw new Error("That session no longer exists.");

  const { data: sources, error: sourcesError } = await supabase
    .from("sources")
    .select("id, contributor, content")
    .eq("session_id", sessionId)
    .order("created_at");
  if (sourcesError) throw new Error(sourcesError.message);

  const list = sources ?? [];

  const synthesised = await reconsolidateSession({
    topic: session.topic ?? "",
    sessionDate: session.session_date,
    sources: list,
  });

  const { error: deleteError } = await supabase.from("points").delete().eq("session_id", sessionId);
  if (deleteError) throw new Error(deleteError.message);

  const rows = synthesised.map((point) => {
    const index = typeof point.source === "number" ? point.source - 1 : -1;
    const source = list[index];
    return {
      session_id: sessionId,
      source_id: source?.id ?? null,
      category: point.category,
      content: point.content.trim(),
      due_date: point.category === "deadline" ? (point.due_date ?? null) : null,
      conflict_group: point.conflict_group ? `${sessionId.slice(0, 8)}-${point.conflict_group}` : null,
    };
  });

  if (rows.length) {
    const { error: insertError } = await supabase.from("points").insert(rows);
    if (insertError) throw new Error(insertError.message);
  }

  return { points: rows.length, conflicts: rows.filter((r) => r.conflict_group).length };
}
