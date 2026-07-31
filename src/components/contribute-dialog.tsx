import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImagePlus, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { contributeSource, extractNotesFromPhoto } from "@/lib/classsync.functions";

type PhotoItem = {
  id: string;
  preview: string;
  text: string;
  status: "reading" | "ready" | "error";
  error?: string;
};

export function ContributeDialog({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"text" | "photo">("text");
  const [contributor, setContributor] = useState("");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const extractFn = useServerFn(extractNotesFromPhoto);
  const contributeFn = useServerFn(contributeSource);

  const photoText = photos
    .map((photo) => photo.text.trim())
    .filter(Boolean)
    .join("\n\n");
  const extracting = photos.some((photo) => photo.status === "reading");

  const submission = useMutation({
    mutationFn: () =>
      contributeFn({
        data: {
          sessionId,
          contributor: contributor.trim() || "Anonymous",
          kind: mode,
          content: (mode === "photo" ? photoText : text).trim(),
        },
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      toast.success(
        result.added === 0
          ? "Thanks — everything in your notes was already covered."
          : `Added ${result.added} new point${result.added === 1 ? "" : "s"}${
              result.conflicts ? ` · ${result.conflicts} flagged as a conflict` : ""
            }.`,
      );
      setOpen(false);
      setText("");
      setPhotos([]);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const updatePhoto = (id: string, patch: Partial<PhotoItem>) =>
    setPhotos((current) =>
      current.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)),
    );

  const addFiles = (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (!images.length) return;

    for (const file of images) {
      if (file.size > 6_000_000) {
        toast.error(`"${file.name}" is too large — please use images under 6 MB.`);
        continue;
      }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result);
        setPhotos((current) => [
          ...current,
          { id, preview: dataUrl, text: "", status: "reading" },
        ]);
        try {
          const result = await extractFn({ data: { imageDataUrl: dataUrl } });
          updatePhoto(id, { text: result.text, status: "ready" });
        } catch (error) {
          updatePhoto(id, {
            status: "error",
            error: (error as Error).message || "Could not read this photo.",
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const body = mode === "photo" ? photoText : text;
  const canSubmit = body.trim().length >= 10 && !submission.isPending && !extracting;


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Contribute notes</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="ink-title text-2xl">Add a source to this session</DialogTitle>
          <DialogDescription>
            Your notes are merged into the consolidated note. Existing points are never
            overwritten — anything that contradicts them is flagged instead.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="contributor">Your name</Label>
            <Input
              id="contributor"
              placeholder="e.g. Ananya R."
              value={contributor}
              onChange={(event) => setContributor(event.target.value)}
            />
          </div>

          <Tabs value={mode} onValueChange={(value) => setMode(value as "text" | "photo")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="text">Paste text</TabsTrigger>
              <TabsTrigger value="photo">Photo of handwriting</TabsTrigger>
            </TabsList>

            <TabsContent value="text" className="mt-4 space-y-1.5">
              <Label htmlFor="pasted">Your notes</Label>
              <Textarea
                id="pasted"
                rows={10}
                placeholder="Paste everything you have — messy is fine."
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </TabsContent>

            <TabsContent value="photo" className="mt-4 space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onFile(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => fileRef.current?.click()}
                disabled={extraction.isPending}
              >
                {extraction.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ImagePlus className="size-4" />
                )}
                {extraction.isPending ? "Reading your handwriting…" : "Choose a photo"}
              </Button>

              {preview ? (
                <img
                  src={preview}
                  alt="Uploaded handwritten lecture notes"
                  className="max-h-56 w-full rounded-md border border-rule object-contain"
                />
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="extracted" className="flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-primary" />
                  Extracted text — edit anything the reader got wrong
                </Label>
                <Textarea
                  id="extracted"
                  rows={10}
                  placeholder="The transcription will appear here for you to correct."
                  value={extracted}
                  onChange={(event) => setExtracted(event.target.value)}
                />
              </div>
            </TabsContent>
          </Tabs>

          <Button
            className="w-full"
            disabled={!canSubmit}
            onClick={() => submission.mutate()}
          >
            {submission.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {submission.isPending ? "Merging into the note…" : "Submit to the shared note"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
