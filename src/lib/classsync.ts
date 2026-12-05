import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type PointCategory = "concept" | "example" | "deadline" | "announcement";

export type Subject = {
  id: string;
  name: string;
  accent: string;
};

export type Session = {
  id: string;
  subject_id: string;
  session_date: string;
  topic: string | null;
};

export type Source = {
  id: string;
  session_id: string;
  contributor: string;
  kind: "text" | "photo" | "pdf";
  content: string;
  image_url: string | null;
  created_at: string;
};

export type Point = {
  id: string;
  session_id: string;
  source_id: string | null;
  category: PointCategory;
  content: string;
  due_date: string | null;
  conflict_group: string | null;
  created_at: string;
};

export const subjectAccentClass = (accent: string) => {
  switch (accent) {
    case "marketing":
      return "text-subject-marketing";
    case "operations":
      return "text-subject-operations";
    default:
      return "text-subject-finance";
  }
};

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export const repositoryQuery = queryOptions({
  queryKey: ["repository"],
  queryFn: async () => {
    const [subjects, sessions, sources, points] = await Promise.all([
      supabase.from("subjects").select("*").order("name"),
      supabase.from("sessions").select("*").order("session_date", { ascending: false }),
      supabase.from("sources").select("id, session_id, contributor, kind"),
      supabase.from("points").select("id, session_id, category"),
    ]);

    if (subjects.error) throw subjects.error;
    if (sessions.error) throw sessions.error;
    if (sources.error) throw sources.error;
    if (points.error) throw points.error;

    return {
      subjects: (subjects.data ?? []) as Subject[],
      sessions: (sessions.data ?? []) as Session[],
      sources: (sources.data ?? []) as Pick<Source, "id" | "session_id" | "contributor" | "kind">[],
      points: (points.data ?? []) as Pick<Point, "id" | "session_id" | "category">[],
    };
  },
});

export const sessionQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ["session", sessionId],
    queryFn: async () => {
      const [session, sources, points] = await Promise.all([
        supabase
          .from("sessions")
          .select("*, subjects(id, name, accent)")
          .eq("id", sessionId)
          .maybeSingle(),
        supabase
          .from("sources")
          .select("*")
          .eq("session_id", sessionId)
          .order("created_at"),
        supabase.from("points").select("*").eq("session_id", sessionId).order("created_at"),
      ]);

      if (session.error) throw session.error;
      if (sources.error) throw sources.error;
      if (points.error) throw points.error;

      return {
        session: session.data as (Session & { subjects: Subject | null }) | null,
        sources: (sources.data ?? []) as Source[],
        points: (points.data ?? []) as Point[],
      };
    },
  });

export const deadlinesQuery = queryOptions({
  queryKey: ["deadlines"],
  queryFn: async () => {
    const [points, sessions, subjects] = await Promise.all([
      supabase
        .from("points")
        .select("*")
        .in("category", ["deadline", "announcement"])
        .order("due_date", { nullsFirst: false }),
      supabase.from("sessions").select("*"),
      supabase.from("subjects").select("*"),
    ]);

    if (points.error) throw points.error;
    if (sessions.error) throw sessions.error;
    if (subjects.error) throw subjects.error;

    return {
      points: (points.data ?? []) as Point[],
      sessions: (sessions.data ?? []) as Session[],
      subjects: (subjects.data ?? []) as Subject[],
    };
  },
});

export const subjectsQuery = queryOptions({
  queryKey: ["subjects"],
  queryFn: async () => {
    const { data, error } = await supabase.from("subjects").select("*").order("name");
    if (error) throw error;
    return (data ?? []) as Subject[];
  },
});
