import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpenCheck, FileText, Sparkles } from "lucide-react";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How ClassSync Works" },
      { name: "description", content: "A short guide to sharing, reviewing, and exporting MBA class notes with ClassSync." },
      { property: "og:title", content: "How ClassSync Works" },
      { property: "og:description", content: "Share class notes, check flagged details, and export the consolidated note." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Repository
      </Link>
      <h1 className="ink-title mt-5 text-4xl">How this works</h1>
      <ol className="mt-6 divide-y divide-rule border-y border-rule">
        <li className="flex gap-4 py-5">
          <BookOpenCheck className="mt-1 size-5 shrink-0 text-primary" />
          <div><h2 className="font-semibold">1. Contribute</h2><p className="mt-1 text-sm text-muted-foreground">Open or create a course session and add typed notes or reviewed photo transcriptions.</p></div>
        </li>
        <li className="flex gap-4 py-5">
          <Sparkles className="mt-1 size-5 shrink-0 text-deadline" />
          <div><h2 className="font-semibold">2. Review flagged parts</h2><p className="mt-1 text-sm text-muted-foreground">Low-confidence extraction is called out, and conflicting class notes remain visible side by side.</p></div>
        </li>
        <li className="flex gap-4 py-5">
          <FileText className="mt-1 size-5 shrink-0 text-primary" />
          <div><h2 className="font-semibold">3. Export</h2><p className="mt-1 text-sm text-muted-foreground">Download a plain-text note or prepare a PDF. Optional AI background is labeled separately from class contributions.</p></div>
        </li>
      </ol>
    </div>
  );
}