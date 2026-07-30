import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  Megaphone,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ContributeDialog } from "@/components/contribute-dialog";
import { EditSessionDialog } from "@/components/edit-session-dialog";
import { SourceCard } from "@/components/source-card";
import {
  formatDate,
  sessionQuery,
  subjectAccentClass,
  type Point,
  type Source,
} from "@/lib/classsync";

export const Route = createFileRoute("/sessions/$sessionId")({
  loader: async ({ context, params }) => {
    const data = await context.queryClient.ensureQueryData(sessionQuery(params.sessionId));
    if (!data.session) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    if (!loaderData?.session) {
      return {
        meta: [{ title: "Session not found — ClassSync" }, { name: "robots", content: "noindex" }],
      };
    }
    const title = `${loaderData.session.topic ?? "Class session"} — ClassSync`;
    const description = `Consolidated notes from ${loaderData.sources.length} contributed source${
      loaderData.sources.length === 1 ? "" : "s"
    } for ${loaderData.session.subjects?.name ?? "this subject"} on ${loaderData.session.session_date}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: SessionDetail,
});

function contributorFor(sources: Source[], sourceId: string | null) {
  return sources.find((source) => source.id === sourceId)?.contributor ?? "Unknown";
}

function PointRow({ point, sources }: { point: Point; sources: Source[] }) {
  return (
    <li className="flex gap-3 py-2">
      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
      <span className="text-sm leading-relaxed">
        {point.content}{" "}
        <span className="text-xs text-muted-foreground">
          — {contributorFor(sources, point.source_id)}
        </span>
      </span>
    </li>
  );
}

function ConflictBlock({ points, sources }: { points: Point[]; sources: Source[] }) {
  return (
    <div className="rounded-lg border border-conflict/40 bg-conflict-surface p-4">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 text-conflict" />
        <span className="text-xs font-semibold uppercase tracking-wider text-conflict">
          Conflict — {points.length} versions, unresolved
        </span>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {points.map((point) => (
          <div key={point.id} className="rounded-md border border-rule bg-paper p-3">
            <p className="text-sm leading-relaxed">{point.content}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {contributorFor(sources, point.source_id)}
              {point.due_date ? ` · ${formatDate(point.due_date)}` : ""}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Both versions are kept. Check with the professor before relying on either.
      </p>
    </div>
  );
}

function SessionDetail() {
  const { sessionId } = Route.useParams();
  const { data } = useSuspenseQuery(sessionQuery(sessionId));
  const session = data.session!;
  const { sources, points } = data;

  const conflictGroups = new Map<string, Point[]>();
  for (const point of points) {
    if (!point.conflict_group) continue;
    const bucket = conflictGroups.get(point.conflict_group) ?? [];
    bucket.push(point);
    conflictGroups.set(point.conflict_group, bucket);
  }

  const clean = (category: Point["category"]) =>
    points.filter((point) => point.category === category && !point.conflict_group);

  const conflictsIn = (categories: Point["category"][]) =>
    [...conflictGroups.values()].filter((group) => categories.includes(group[0].category));

  const deadlines = clean("deadline");
  const announcements = clean("announcement");
  const concepts = clean("concept");
  const examples = clean("example");

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        Repository
      </Link>

      <header className="paper-panel mt-4 p-8">
        <p
          className={`text-xs font-semibold uppercase tracking-[0.18em] ${subjectAccentClass(
            session.subjects?.accent ?? "finance",
          )}`}
        >
          {session.subjects?.name}
        </p>
        <h1 className="ink-title mt-2 text-4xl">{session.topic ?? "Untitled session"}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4" />
            {formatDate(session.session_date)}
          </span>
          <span>
            {sources.length} source{sources.length === 1 ? "" : "s"} ·{" "}
            {new Set(sources.map((source) => source.contributor)).size} contributors
          </span>
        </div>
        <div className="mt-6">
          <ContributeDialog sessionId={session.id} />
        </div>
      </header>

      {(deadlines.length > 0 ||
        announcements.length > 0 ||
        conflictsIn(["deadline", "announcement"]).length > 0) && (
        <section className="mt-6 rounded-xl border border-deadline/40 bg-deadline-surface p-6">
          <h2 className="ink-title flex items-center gap-2 text-2xl">
            <Megaphone className="size-5 text-deadline" />
            Deadlines &amp; announcements
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Pulled out of the prose so they can&apos;t be missed.
          </p>

          <div className="mt-4 space-y-3">
            {conflictsIn(["deadline", "announcement"]).map((group) => (
              <ConflictBlock key={group[0].conflict_group} points={group} sources={sources} />
            ))}
            {deadlines.map((point) => (
              <div
                key={point.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-rule bg-paper p-4"
              >
                <p className="text-sm leading-relaxed">{point.content}</p>
                {point.due_date ? (
                  <Badge className="bg-deadline text-deadline-foreground hover:bg-deadline">
                    {formatDate(point.due_date)}
                  </Badge>
                ) : null}
              </div>
            ))}
            {announcements.map((point) => (
              <div key={point.id} className="rounded-lg border border-rule bg-paper p-4">
                <p className="text-sm leading-relaxed">{point.content}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Announcement · {contributorFor(sources, point.source_id)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="paper-panel mt-6 p-8">
        <h2 className="ink-title text-2xl">Consolidated note</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Merged from every source ever contributed, deduplicated.
        </p>

        {conflictsIn(["concept", "example"]).length > 0 ? (
          <div className="mt-4 space-y-3">
            {conflictsIn(["concept", "example"]).map((group) => (
              <ConflictBlock key={group[0].conflict_group} points={group} sources={sources} />
            ))}
          </div>
        ) : null}

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Concepts
        </h3>
        <ul className="mt-2 divide-y divide-rule">
          {concepts.length ? (
            concepts.map((point) => <PointRow key={point.id} point={point} sources={sources} />)
          ) : (
            <li className="py-2 text-sm text-muted-foreground">Nothing here yet.</li>
          )}
        </ul>

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Examples &amp; cases
        </h3>
        <ul className="mt-2 divide-y divide-rule">
          {examples.length ? (
            examples.map((point) => <PointRow key={point.id} point={point} sources={sources} />)
          ) : (
            <li className="py-2 text-sm text-muted-foreground">Nothing here yet.</li>
          )}
        </ul>
      </section>

      <section className="paper-panel mt-6 p-8">
        <h2 className="ink-title text-2xl">Sources ({sources.length})</h2>
        <div className="mt-4 space-y-4">
          {sources.map((source) => (
            <article key={source.id} className="rounded-lg border border-rule bg-background/50 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{source.contributor}</span>
                <Badge variant="secondary" className="gap-1 text-[10px]">
                  {source.kind === "photo" ? (
                    <Camera className="size-3" />
                  ) : (
                    <Keyboard className="size-3" />
                  )}
                  {source.kind === "photo" ? "photo · text extracted" : "typed"}
                </Badge>
              </div>
              {source.kind === "photo" ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Transcribed from a photo of handwritten notes and reviewed by the contributor
                  before submitting.
                </p>
              ) : null}
              <Separator className="my-3" />
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                {source.content}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
