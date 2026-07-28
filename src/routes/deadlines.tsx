import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, Megaphone } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { deadlinesQuery, formatDate, subjectAccentClass } from "@/lib/classsync";

export const Route = createFileRoute("/deadlines")({
  head: () => ({
    meta: [
      { title: "Upcoming Deadlines — ClassSync" },
      {
        name: "description",
        content:
          "Every submission, quiz and announcement extracted from across the class repository, gathered into one list you can check in ten seconds.",
      },
      { property: "og:title", content: "Upcoming Deadlines — ClassSync" },
      {
        property: "og:description",
        content:
          "All deadlines pulled out of every session's notes, in one chronological list with conflicts flagged.",
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(deadlinesQuery),
  component: DeadlinesPage,
});

function DeadlinesPage() {
  const { data } = useSuspenseQuery(deadlinesQuery);

  const sessionById = new Map(data.sessions.map((session) => [session.id, session]));
  const subjectById = new Map(data.subjects.map((subject) => [subject.id, subject]));

  const conflictCounts = new Map<string, number>();
  for (const point of data.points) {
    if (!point.conflict_group) continue;
    conflictCounts.set(point.conflict_group, (conflictCounts.get(point.conflict_group) ?? 0) + 1);
  }

  const decorate = (point: (typeof data.points)[number]) => {
    const session = sessionById.get(point.session_id);
    const subject = session ? subjectById.get(session.subject_id) : undefined;
    return { point, session, subject };
  };

  const deadlines = data.points
    .filter((point) => point.category === "deadline")
    .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    .map(decorate);

  const announcements = data.points
    .filter((point) => point.category === "announcement")
    .map(decorate);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="paper-panel p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Across every subject
        </p>
        <h1 className="ink-title mt-2 flex items-center gap-3 text-4xl">
          <CalendarClock className="size-8 text-deadline" />
          Upcoming deadlines
        </h1>
        <p className="mt-3 max-w-xl text-sm text-muted-foreground">
          Every date anyone extracted from a lecture note, in one place. Where two contributors
          recorded different dates, both are shown and flagged.
        </p>
      </header>

      <section className="mt-6 space-y-3">
        {deadlines.length === 0 ? (
          <p className="paper-panel p-8 text-center text-sm text-muted-foreground">
            No deadlines recorded yet.
          </p>
        ) : (
          deadlines.map(({ point, session, subject }) => {
            const conflicted = point.conflict_group
              ? (conflictCounts.get(point.conflict_group) ?? 0) > 1
              : false;
            return (
              <Link
                key={point.id}
                to="/sessions/$sessionId"
                params={{ sessionId: point.session_id }}
                className={`block rounded-xl border p-5 transition-colors hover:border-primary/40 ${
                  conflicted
                    ? "border-conflict/40 bg-conflict-surface"
                    : "border-rule bg-paper shadow-paper"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p
                      className={`text-xs font-semibold uppercase tracking-[0.16em] ${subjectAccentClass(
                        subject?.accent ?? "finance",
                      )}`}
                    >
                      {subject?.name ?? "Unknown subject"}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed">{point.content}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      From “{session?.topic ?? "Untitled session"}”
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {point.due_date ? (
                      <Badge className="bg-deadline text-deadline-foreground hover:bg-deadline">
                        {formatDate(point.due_date)}
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Date unclear</Badge>
                    )}
                    {conflicted ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-conflict">
                        <AlertTriangle className="size-3.5" />
                        conflict
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            );
          })
        )}
      </section>

      {announcements.length > 0 ? (
        <section className="paper-panel mt-8 p-8">
          <h2 className="ink-title flex items-center gap-2 text-2xl">
            <Megaphone className="size-5 text-deadline" />
            Announcements with no fixed date
          </h2>
          <ul className="mt-4 space-y-2">
            {announcements.map(({ point, subject }) => (
              <li key={point.id} className="rounded-lg border border-rule bg-background/50 p-4">
                <p className="text-sm">{point.content}</p>
                <p className="mt-1 text-xs text-muted-foreground">{subject?.name}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
