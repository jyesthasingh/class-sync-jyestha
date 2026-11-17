import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordNoteFeedback } from "@/lib/classsync.functions";

export function NoteFeedback({ sessionId }: { sessionId: string }) {
  const [useful, setUseful] = useState<boolean | null>(null);
  const [missing, setMissing] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const queryClient = useQueryClient();
  const submitFeedback = useServerFn(recordNoteFeedback);

  const mutation = useMutation({
    mutationFn: () =>
      submitFeedback({ data: { sessionId, useful: useful === true, missing: missing.trim() } }),
    onSuccess: async () => {
      setSubmitted(true);
      await queryClient.invalidateQueries({ queryKey: ["usage-insights"] });
      toast.success("Thanks for helping improve these notes.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (submitted) {
    return <p className="border-t border-rule pt-4 text-sm text-muted-foreground">Thanks — your feedback was recorded.</p>;
  }

  return (
    <form
      className="mt-6 space-y-3 border-t border-rule pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (useful !== null) mutation.mutate();
      }}
    >
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="mr-2 text-sm font-medium">Was this useful?</legend>
        <Button
          type="button"
          variant={useful === true ? "default" : "outline"}
          size="sm"
          aria-pressed={useful === true}
          onClick={() => setUseful(true)}
        >
          <ThumbsUp className="size-3.5" /> Yes
        </Button>
        <Button
          type="button"
          variant={useful === false ? "default" : "outline"}
          size="sm"
          aria-pressed={useful === false}
          onClick={() => setUseful(false)}
        >
          <ThumbsDown className="size-3.5" /> No
        </Button>
      </fieldset>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1">
          <Label htmlFor={`missing-${sessionId}`}>What was missing? (optional)</Label>
          <Input
            id={`missing-${sessionId}`}
            maxLength={180}
            value={missing}
            onChange={(event) => setMissing(event.target.value)}
            placeholder="A topic, example, or deadline…"
          />
          <p className="text-xs text-muted-foreground">Please don’t include names or identifying details.</p>
        </div>
        <Button type="submit" size="sm" disabled={useful === null || mutation.isPending}>
          {mutation.isPending ? "Sending…" : "Send feedback"}
        </Button>
      </div>
    </form>
  );
}