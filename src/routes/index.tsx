import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, FileText, Search, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { NewSessionDialog } from "@/components/new-session-dialog";
import { formatDate, repositoryQuery, subjectAccentClass } from "@/lib/classsync";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ClassSync — Shared MBA Class Note Repository" },
      {
        name: "description",
        content:
          "Browse consolidated lecture notes by subject. Every session merges notes from every classmate who contributed, with conflicts flagged instead of overwritten.",
      },
      { property: "og:title", content: "ClassSync — Shared MBA Class Note Repository" },
      {
        property: "og:description",
        content:
          "Missed a lecture during placement season? Open the session and read the note your whole cohort built together.",
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(repositoryQuery),
  component: RepositoryHome,
});

function RepositoryHome() {
  const { data } = useSuspenseQuery(repositoryQuery);
  const [search, setSearch] = useState("");

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.subjects.map((subject) => {
      const sessions = data.sessions
        .filter((session) => session.subject_id === subject.id)
        .filter((session) =>
          term ? (session.topic ?? "").toLowerCase().includes(term) : true,
        )
        .map((session) => {
          const sources = data.sources.filter((source) => source.session_id === session.id);
          return {
            ...session,
            contributors: new Set(sources.map((source) => source.contributor)).size,
            sourceCount: sources.length,
            pointCount: data.points.filter((point) => point.session_id === session.id).length,
            hasPhoto: sources.some((source) => source.kind === "photo"),
            hasPdf: sources.some((source) => source.kind === "pdf"),
          };
        });
      return { subject, sessions };
    });
  }, [data, search]);

  const visible = grouped.filter((group) => group.sessions.length > 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <section className="paper-panel p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Open class repository
        </p>
        <h1 className="ink-title mt-2 text-4xl leading-tight sm:text-5xl">
          Nobody should lose a lecture
          <br />
          to placement week.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Each session pools every note anyone has ever contributed — typed, photographed, or imported from PDFs —
          into one deduplicated list, with deadlines pulled out separately and disagreements
          flagged side by side.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <NewSessionDialog subjects={data.subjects} />
          <Link
            to="/deadlines"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-secondary"
          >
            See upcoming deadlines
          </Link>
        </div>
      </section>

      <div className="relative mt-8">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search sessions by topic…"
          className="h-12 bg-paper pl-10"
          aria-label="Search sessions by topic"
        />
      </div>

      {visible.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted-foreground">
          No sessions match “{search}”.
        </p>
      ) : (
        <Accordion
          type="multiple"
          defaultValue={data.subjects.map((subject) => subject.id)}
          className="mt-6 space-y-4"
        >
          {visible.map(({ subject, sessions }) => (
            <AccordionItem
              key={subject.id}
              value={subject.id}
              className="paper-panel border-none px-5"
            >
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-baseline gap-3">
                  <span className={`ink-title text-2xl ${subjectAccentClass(subject.accent)}`}>
                    {subject.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {sessions.length} session{sessions.length === 1 ? "" : "s"}
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="space-y-2 pb-5">
                {sessions.map((session) => (
                  <Link
                    key={session.id}
                    to="/sessions/$sessionId"
                    params={{ sessionId: session.id }}
                    className="block rounded-lg border border-rule bg-background/60 p-4 transition-colors hover:border-primary/40 hover:bg-secondary/60"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold">
                        {session.topic ?? "Untitled session"}
                      </h3>
                      {session.hasPhoto ? (
                        <Badge variant="secondary" className="text-[10px]">
                          photo source
                        </Badge>
                      ) : null}
                      {session.hasPdf ? (
                        <Badge variant="secondary" className="text-[10px]">
                          PDF source
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5" />
                        {formatDate(session.session_date)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="size-3.5" />
                        {session.contributors} contributor
                        {session.contributors === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="size-3.5" />
                        {session.pointCount} points
                      </span>
                    </div>
                  </Link>
                ))}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
  );
}
