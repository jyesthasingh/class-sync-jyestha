import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, FileText, Keyboard, Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { deleteSource, updateSource } from "@/lib/classsync.functions";
import type { Source } from "@/lib/classsync";

export function SourceCard({ source }: { source: Source }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(source.content);
  const queryClient = useQueryClient();

  const updateFn = useServerFn(updateSource);
  const deleteFn = useServerFn(deleteSource);

  const save = useMutation({
    mutationFn: () => updateFn({ data: { sourceId: source.id, content: draft.trim() } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Source updated — the consolidated note has been rebuilt.");
      setEditing(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { sourceId: source.id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Source removed — the consolidated note has been rebuilt.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const busy = save.isPending || remove.isPending;

  return (
    <article className="rounded-lg border border-rule bg-background/50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{source.contributor}</span>
        <Badge variant="secondary" className="gap-1 text-[10px]">
          {source.kind === "photo" ? (
            <Camera className="size-3" />
          ) : source.kind === "pdf" ? (
            <FileText className="size-3" />
          ) : (
            <Keyboard className="size-3" />
          )}
          {source.kind === "photo"
            ? "photo · text extracted"
            : source.kind === "pdf"
              ? "PDF · text extracted"
              : "typed"}
        </Badge>

        <div className="ml-auto flex items-center gap-1">
          {editing ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(source.content);
                setEditing(false);
              }}
              disabled={busy}
            >
              <X className="size-3.5" />
              Cancel
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)} disabled={busy}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
          )}

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="text-conflict hover:text-conflict"
                disabled={busy}
              >
                {remove.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Trash2 className="size-3.5" />
                )}
                Remove
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove this source?</AlertDialogTitle>
                <AlertDialogDescription>
                  Everything this source contributed will be dropped and the consolidated note,
                  deadlines and conflict flags will be rebuilt from the remaining sources.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(event) => {
                    event.preventDefault();
                    remove.mutate();
                  }}
                >
                  Remove source
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {source.kind === "photo" || source.kind === "pdf" ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {source.kind === "photo"
            ? "Transcribed from a photo of handwritten notes and reviewed by the contributor before submitting."
            : "Extracted from a PDF and reviewed by the contributor before submitting."}
        </p>
      ) : null}

      <Separator className="my-3" />

      {editing ? (
        <div className="space-y-3">
          <Textarea
            rows={10}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label={`Edit notes contributed by ${source.contributor}`}
          />
          <Button
            size="sm"
            disabled={draft.trim().length < 10 || busy}
            onClick={() => save.mutate()}
          >
            {save.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {save.isPending ? "Rebuilding the note…" : "Save & re-merge"}
          </Button>
        </div>
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {source.content}
        </p>
      )}
    </article>
  );
}
