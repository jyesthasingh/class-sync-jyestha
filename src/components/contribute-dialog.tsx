import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useIdentity } from "@/lib/identity";
import {
  contributeSource,
  detectPhotoOrder,
  extractNotesFromPhoto,
} from "@/lib/classsync.functions";

type PhotoItem = {
  id: string;
  preview: string;
  text: string;
  status: "reading" | "ready" | "error";
  error?: string;
  /** How sure the reader was about this transcription (0-1). */
  confidence?: number;
  /** Short note telling the contributor what to double-check. */
  warning?: string;
};

type PdfPageItem = {
  id: string;
  pageNumber: number;
  text: string;
  status: "reading" | "ready" | "error";
  error?: string;
  confidence?: number;
  warning?: string;
};


export function ContributeDialog({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"text" | "photo" | "pdf">("text");
  const { name: contributor } = useIdentity();
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [pdfPages, setPdfPages] = useState<PdfPageItem[]>([]);
  const [pdfName, setPdfName] = useState("");
  const [pdfReading, setPdfReading] = useState(false);
  const [pdfProgress, setPdfProgress] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [orderReason, setOrderReason] = useState("");
  const [orderConfident, setOrderConfident] = useState(true);
  const [reviewFlag, setReviewFlag] = useState("");
  const orderedSignature = useRef<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const extractFn = useServerFn(extractNotesFromPhoto);
  const contributeFn = useServerFn(contributeSource);
  const orderFn = useServerFn(detectPhotoOrder);


  const photoText = photos
    .map((photo) => photo.text.trim())
    .filter(Boolean)
    .join("\n\n");
  const pdfText = pdfPages
    .map((page) => page.text.trim() && `PDF page ${page.pageNumber}\n${page.text.trim()}`)
    .filter(Boolean)
    .join("\n\n");
  const extracting = photos.some((photo) => photo.status === "reading");
  const processing = extracting || pdfReading;

  // Once every photo in the batch has been transcribed, ask the AI for a likely
  // reading order. The user can still reorder manually before submitting.
  useEffect(() => {
    const ready = photos.filter((photo) => photo.status === "ready" && photo.text.trim());
    if (extracting || ready.length < 2 || ready.length !== photos.length) return;
    const signature = photos.map((photo) => photo.id).join("|");
    if (orderedSignature.current === signature) return;
    orderedSignature.current = signature;

    let cancelled = false;
    setOrdering(true);
    orderFn({ data: { pages: photos.map((photo) => ({ text: photo.text })) } })
      .then((result) => {
        if (cancelled) return;
        const order = result.order ?? [];
        if (order.length === photos.length) {
          setPhotos((current) =>
            order.length === current.length ? order.map((index) => current[index]) : current,
          );
          setOrderReason(result.reason ?? "");
          setOrderConfident((result.confidence ?? 0) >= 0.6);
        }
      })

      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setOrdering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [photos, extracting, orderFn]);

  const movePhoto = (index: number, direction: -1 | 1) =>
    setPhotos((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      orderedSignature.current = next.map((photo) => photo.id).join("|");
      return next;
    });


  const submission = useMutation({
    mutationFn: () =>
      contributeFn({
        data: {
          sessionId,
          contributor: contributor.trim() || "Anonymous",
          kind: mode,
          content: (mode === "photo" ? photoText : mode === "pdf" ? pdfText : text).trim(),
        },
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      if (result.lowConfidence) {
        // Don't silently accept a weak extraction — send the contributor back in.
        setReviewFlag(
          result.warning ||
            (result.added === 0
              ? "Nothing could be extracted confidently from this source. Check the text and try again."
              : "Some of this source was hard to interpret — please double-check the merged points."),
        );
        toast.warning("Low extraction confidence — please double-check this contribution.");
      } else {
        setReviewFlag("");
        setOpen(false);
      }
      toast.success(
        result.added === 0
          ? "Thanks — everything in your notes was already covered."
          : `Added ${result.added} new point${result.added === 1 ? "" : "s"}${
              result.conflicts ? ` · ${result.conflicts} flagged as a conflict` : ""
            }.`,
      );
      if (!result.lowConfidence) {
        setText("");
        setPhotos([]);
        setPdfPages([]);
        setPdfName("");
        setPdfError("");
        setPdfProgress("");
        setOrderReason("");
        orderedSignature.current = "";
      }
    },

    onError: (error: Error) => toast.error(error.message),
  });

  const updatePhoto = (id: string, patch: Partial<PhotoItem>) =>
    setPhotos((current) =>
      current.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)),
    );

  const updatePdfPage = (pageNumber: number, patch: Partial<PdfPageItem>) =>
    setPdfPages((current) =>
      current.map((page) => (page.pageNumber === pageNumber ? { ...page, ...patch } : page)),
    );

  const addPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      toast.error("Please choose a PDF file.");
      return;
    }
    if (file.size > 20_000_000) {
      toast.error("This PDF is over 20 MB. Please choose a smaller file.");
      return;
    }

    setPdfPages([]);
    setPdfName(file.name);
    setPdfError("");
    setPdfReading(true);
    setPdfProgress("Opening the PDF…");

    try {
      const [pdfjs, worker] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const pdfDocument = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
      }).promise;
      if (pdfDocument.numPages === 0) throw new Error("This PDF does not contain any pages.");

      setPdfPages(
        Array.from({ length: pdfDocument.numPages }, (_, index) => ({
          id: `${Date.now()}-${index}`,
          pageNumber: index + 1,
          text: "",
          status: "reading" as const,
        })),
      );

      for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
        setPdfProgress(`Reading page ${pageNumber} of ${pdfDocument.numPages}…`);
        try {
          const page = await pdfDocument.getPage(pageNumber);
          const textContent = await page.getTextContent();
          const embeddedText = textContent.items
            .map((item) =>
              "str" in item ? `${item.str}${item.hasEOL ? "\n" : " "}` : "",
            )
            .join("")
            .replace(/[ \t]+\n/g, "\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim();

          if (embeddedText.replace(/\s/g, "").length >= 12) {
            updatePdfPage(pageNumber, { text: embeddedText, status: "ready", confidence: 1 });
            continue;
          }

          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(1.5, 1800 / Math.max(baseViewport.width, baseViewport.height));
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("This page could not be opened for text reading.");
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          const imageDataUrl = canvas.toDataURL("image/jpeg", 0.84);
          if (imageDataUrl.length > 9_000_000) {
            throw new Error("This page image is too large to read automatically.");
          }

          const result = await extractFn({ data: { imageDataUrl } });
          updatePdfPage(pageNumber, {
            text: result.text,
            status: result.text.trim() ? "ready" : "error",
            error: result.text.trim() ? undefined : "No readable text was found on this page.",
            confidence: result.confidence,
            warning:
              result.confidence < 0.6
                ? result.warning || "This page was difficult to read."
                : "",
          });
        } catch (error) {
          updatePdfPage(pageNumber, {
            status: "error",
            error: error instanceof Error ? error.message : "Could not read this PDF page.",
          });
        }
      }
      toast.success(`PDF ready — ${pdfDocument.numPages} page${pdfDocument.numPages === 1 ? "" : "s"} to review.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "This PDF could not be opened.";
      setPdfError(message);
      setPdfPages([]);
      toast.error(message);
    } finally {
      setPdfReading(false);
      setPdfProgress("");
    }
  };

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
          updatePhoto(id, {
            text: result.text,
            status: "ready",
            confidence: result.confidence,
            warning: result.confidence < 0.6 ? result.warning || "This page was hard to read." : "",
          });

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

  const body = mode === "photo" ? photoText : mode === "pdf" ? pdfText : text;
  const tooLong = body.length > 20_000;
  const canSubmit =
    body.trim().length >= 10 &&
    !submission.isPending &&
    !processing &&
    !ordering &&
    !(mode === "pdf" && pdfError) &&
    !tooLong;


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
          <p className="rounded-md bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
            Contributing as <span className="font-medium text-foreground">{contributor}</span>
          </p>

          {reviewFlag ? (
            <p className="flex items-start gap-2 rounded-md border border-conflict/40 bg-conflict-surface px-3 py-2 text-xs text-foreground">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-conflict" />
              <span>
                <span className="font-semibold">Please double-check: </span>
                {reviewFlag}
              </span>
            </p>
          ) : null}


          <Tabs value={mode} onValueChange={(value) => setMode(value as "text" | "photo" | "pdf")}>
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="text">Paste text</TabsTrigger>
              <TabsTrigger value="photo">Photo of handwriting</TabsTrigger>
              <TabsTrigger value="pdf">
                <FileText className="size-3.5" /> PDF upload
              </TabsTrigger>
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
                multiple
                className="hidden"
                onChange={(event) => {
                  addFiles(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  addFiles(Array.from(event.dataTransfer.files ?? []));
                }}
                className={`rounded-md border border-dashed p-4 text-center transition-colors ${
                  dragging ? "border-primary bg-secondary/60" : "border-rule"
                }`}
              >
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => fileRef.current?.click()}
                >
                  {extracting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <ImagePlus className="size-4" />
                  )}
                  {extracting ? "Reading your handwriting…" : "Choose photos"}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  Pick several at once, or drag and drop them here.
                </p>
              </div>

              {photos.length > 1 ? (
                <p
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs ${
                    !ordering && !orderConfident
                      ? "border border-deadline/40 bg-deadline-surface text-foreground"
                      : "bg-secondary/60 text-muted-foreground"
                  }`}
                >
                  {ordering ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" /> Working out the page order…
                    </>
                  ) : !orderConfident ? (
                    <>
                      <AlertTriangle className="size-3.5 shrink-0 text-deadline" />
                      {`Low confidence in this page order${
                        orderReason ? ` (${orderReason})` : ""
                      } — please check it and reorder below before submitting.`}
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5 text-primary" />
                      {orderReason
                        ? `Proposed page order: ${orderReason} Reorder below if it's wrong.`
                        : "Photos are in their proposed reading order — reorder below if it's wrong."}

                    </>
                  )}
                </p>
              ) : null}

              {photos.map((photo, index) => (
                <div key={photo.id} className="space-y-2 rounded-md border border-rule p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor={`extracted-${photo.id}`}
                      className="flex items-center gap-1.5"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      Page {index + 1} of {photos.length} — edit anything the reader got wrong
                    </Label>
                    <div className="flex items-center gap-1">
                      {photos.length > 1 ? (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={index === 0}
                            onClick={() => movePhoto(index, -1)}
                            aria-label={`Move page ${index + 1} earlier`}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={index === photos.length - 1}
                            onClick={() => movePhoto(index, 1)}
                            aria-label={`Move page ${index + 1} later`}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                        </>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setPhotos((current) => current.filter((item) => item.id !== photo.id))
                        }
                        aria-label={`Remove page ${index + 1}`}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>

                  <img
                    src={photo.preview}
                    alt={`Uploaded handwritten lecture notes, photo ${index + 1}`}
                    className="max-h-56 w-full rounded-md border border-rule object-contain"
                  />
                  {photo.status === "reading" ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" /> Reading this photo…
                    </p>
                  ) : (
                    <>
                      {photo.status === "error" ? (
                        <p className="text-sm text-destructive">{photo.error}</p>
                      ) : null}
                      {photo.warning ? (
                        <p className="flex items-start gap-2 rounded-md border border-deadline/40 bg-deadline-surface px-3 py-2 text-xs text-foreground">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-deadline" />
                          <span>
                            <span className="font-semibold">Low confidence: </span>
                            {photo.warning} Please read this transcription carefully.
                          </span>
                        </p>
                      ) : null}

                      <Textarea
                        id={`extracted-${photo.id}`}
                        rows={8}
                        placeholder="The transcription will appear here for you to correct."
                        value={photo.text}
                        onChange={(event) =>
                          updatePhoto(photo.id, { text: event.target.value })
                        }
                      />
                    </>
                  )}
                </div>
              ))}
            </TabsContent>

            <TabsContent value="pdf" className="mt-4 space-y-3">
              <input
                ref={pdfRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void addPdf(file);
                  event.target.value = "";
                }}
              />
              <div className="rounded-md border border-dashed border-rule p-4 text-center">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={pdfReading}
                  onClick={() => pdfRef.current?.click()}
                >
                  {pdfReading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <FileText className="size-4" />
                  )}
                  {pdfReading ? "Reading PDF…" : pdfName ? "Choose a different PDF" : "Choose PDF"}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">
                  {pdfName
                    ? `${pdfName} · ${pdfPages.length} page${pdfPages.length === 1 ? "" : "s"}`
                    : "Selectable text is extracted directly; scanned pages are read individually."}
                </p>
              </div>

              {pdfError ? <p className="text-sm text-destructive">{pdfError}</p> : null}
              {pdfProgress ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> {pdfProgress}
                </p>
              ) : null}

              {pdfPages.map((page) => (
                <div key={page.id} className="space-y-2 rounded-md border border-rule p-3">
                  <Label htmlFor={`pdf-page-${page.id}`} className="flex items-center gap-1.5">
                    <FileText className="size-3.5 text-primary" />
                    Page {page.pageNumber} of {pdfPages.length} — review extracted text
                  </Label>
                  {page.status === "reading" ? (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" /> Reading this page…
                    </p>
                  ) : null}
                  {page.error ? <p className="text-sm text-destructive">{page.error}</p> : null}
                  {page.warning ? (
                    <p className="flex items-start gap-2 rounded-md border border-deadline/40 bg-deadline-surface px-3 py-2 text-xs text-foreground">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-deadline" />
                      <span>
                        <span className="font-semibold">Low confidence: </span>
                        {page.warning} Please read this transcription carefully.
                      </span>
                    </p>
                  ) : null}
                  <Textarea
                    id={`pdf-page-${page.id}`}
                    rows={8}
                    placeholder="Text from this PDF page will appear here."
                    value={page.text}
                    disabled={page.status === "reading"}
                    onChange={(event) => updatePdfPage(page.pageNumber, { text: event.target.value })}
                  />
                </div>
              ))}
            </TabsContent>

          </Tabs>

          {mode === "pdf" && tooLong ? (
            <p className="text-sm text-destructive">
              This PDF has more than 20,000 characters of extracted text. Shorten the page text before submitting.
            </p>
          ) : null}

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
