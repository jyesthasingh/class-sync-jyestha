import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { sessionAdditionalContext } from "@/lib/classsync.functions";

/**
 * Supplementary, AI-generated background. Deliberately collapsed by default and
 * styled apart from the consolidated note — it is never class content.
 */
export function AdditionalContext({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const contextFn = useServerFn(sessionAdditionalContext);

  const generate = useMutation({
    mutationFn: () => contextFn({ data: { sessionId } }),
  });

  const items = generate.data?.items ?? [];

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && !generate.data && !generate.isPending) generate.mutate();
      }}
      className="mt-6 rounded-xl border border-dashed border-muted-foreground/40 bg-muted/40 p-6"
    >
      <CollapsibleTrigger className="flex w-full items-start justify-between gap-4 text-left">
        <span>
          <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <Sparkles className="size-3.5" />
            Additional Context (AI-generated, not from class)
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            Supplementary background from general knowledge. Unverified — not contributed by any
            classmate and not part of the consolidated note.
          </span>
        </span>
        <ChevronDown
          className={`mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </CollapsibleTrigger>

      <CollapsibleContent className="mt-4">
        {generate.isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Writing background notes…
          </p>
        ) : generate.isError ? (
          <div className="space-y-3">
            <p className="text-sm text-destructive">
              {(generate.error as Error).message || "Could not generate background notes."}
            </p>
            <Button variant="outline" size="sm" onClick={() => generate.mutate()}>
              Try again
            </Button>
          </div>
        ) : items.length ? (
          <>
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item} className="flex gap-3">
                  <span
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
                    aria-hidden
                  />
                  <span className="text-sm italic leading-relaxed text-muted-foreground">
                    {item}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">
              Treat this as study support only — always check it against the class notes above.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">No background notes available.</p>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
