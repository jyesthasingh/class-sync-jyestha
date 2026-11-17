import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, ThumbsUp, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { usageInsights } from "@/lib/classsync.functions";

const insightsQuery = queryOptions({
  queryKey: ["usage-insights"],
  queryFn: () => usageInsights(),
  staleTime: 30_000,
});

export const Route = createFileRoute("/insights")({
  head: () => ({
    meta: [
      { title: "ClassSync Usage Insights" },
      { name: "description", content: "Anonymous, aggregate activity and usefulness insights for the shared ClassSync class-note repository." },
      { property: "og:title", content: "ClassSync Usage Insights" },
      { property: "og:description", content: "Anonymous totals, course activity, and note usefulness across ClassSync." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(insightsQuery),
  component: InsightsPage,
  errorComponent: ({ error }) => <p role="alert" className="mx-auto max-w-3xl px-4 py-12 text-sm text-destructive">{error.message || "Insights could not be loaded."}</p>,
  notFoundComponent: () => <p className="mx-auto max-w-3xl px-4 py-12 text-sm">Insights are unavailable.</p>,
});

function InsightsPage() {
  const { data } = useSuspenseQuery(insightsQuery);
  const highestWeek = Math.max(1, ...data.weeks.map((week) => week.count));

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Repository</Link>
      <header className="mt-5 border-b border-rule pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">ClassSync</p>
        <h1 className="ink-title mt-2 flex items-center gap-3 text-4xl"><BarChart3 className="size-8 text-primary" /> Usage insights</h1>
      </header>

      <section className="grid gap-4 border-b border-rule py-6 sm:grid-cols-2">
        <div><p className="text-sm text-muted-foreground">Notes contributed</p><p className="ink-title mt-1 text-4xl">{data.totalNotes}</p></div>
        <div><p className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4" /> Unique contributors</p><p className="ink-title mt-1 text-4xl">{data.uniqueContributors}</p></div>
      </section>

      <section className="border-b border-rule py-6">
        <h2 className="ink-title text-2xl">Notes by course</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead><tr className="border-b border-rule text-xs text-muted-foreground"><th className="py-2 font-medium">Course</th><th className="py-2 font-medium">Notes</th><th className="py-2 font-medium">Useful rate</th></tr></thead>
            <tbody>
              {data.courses.map((course) => (
                <tr key={course.id} className="border-b border-rule/70">
                  <th scope="row" className="py-3 font-medium">{course.name}</th>
                  <td className="py-3">{course.noteCount}</td>
                  <td className="py-3">{course.feedbackCount ? <span className="inline-flex items-center gap-1.5"><ThumbsUp className="size-3.5 text-primary" /> {Math.round((course.usefulCount / course.feedbackCount) * 100)}% <span className="text-xs text-muted-foreground">({course.feedbackCount})</span></span> : <span className="text-muted-foreground">No feedback yet</span>}</td>
                </tr>
              ))}
              {data.courses.length === 0 ? <tr><td colSpan={3} className="py-4 text-muted-foreground">No courses yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-b border-rule py-6">
        <h2 className="ink-title text-2xl">Notes contributed by week</h2>
        <p className="mt-1 text-xs text-muted-foreground">The current week and previous seven weeks.</p>
        <div className="mt-4 space-y-3">
          {data.weeks.map((week) => (
            <div key={week.start} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-3 text-sm">
              <span className="text-muted-foreground">Week of {week.label}</span>
              <progress className="h-2 w-full accent-primary" max={highestWeek} value={week.count} aria-label={`${week.count} notes for week of ${week.label}`} />
              <span className="text-right tabular-nums">{week.count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="py-6">
        <h2 className="ink-title text-2xl">Most-viewed notes</h2>
        <ol className="mt-3 divide-y divide-rule">
          {data.mostViewed.map((note, index) => (
            <li key={note.sessionId} className="flex items-center gap-3 py-3">
              <Badge variant="secondary">{index + 1}</Badge>
              <Link to="/sessions/$sessionId" params={{ sessionId: note.sessionId }} className="min-w-0 flex-1 truncate font-medium hover:underline">{note.title}</Link>
              <span className="shrink-0 text-xs text-muted-foreground">{note.views} views</span>
            </li>
          ))}
          {data.mostViewed.length === 0 ? <li className="py-4 text-sm text-muted-foreground">No notes have been viewed yet.</li> : null}
        </ol>
      </section>
    </div>
  );
}