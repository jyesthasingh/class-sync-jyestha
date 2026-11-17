import { useServerFn } from "@tanstack/react-start";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { logNoteInteraction } from "@/lib/classsync.functions";

function safeFilename(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase() || "classsync-note";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function downloadText(content: string, filename: string) {
  const file = new File([content], filename, { type: "text/plain;charset=utf-8" });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    void navigator.share({ files: [file], title: filename }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      downloadBlob(file, filename);
    });
    return;
  }
  downloadBlob(file, filename);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function NoteExport({ sessionId, title, content }: { sessionId: string; title: string; content: string }) {
  const logActivity = useServerFn(logNoteInteraction);
  const filename = safeFilename(title);

  const logExport = () => {
    window.__lovableEvents?.track?.("project.note_exported");
    void logActivity({ data: { sessionId, eventType: "export" } }).catch(() => undefined);
  };

  const exportPdf = () => {
    logExport();
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to prepare the PDF export.");
      return;
    }
    printWindow.document.open();
    printWindow.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)} — ClassSync</title><style>body{font-family:Georgia,serif;margin:40px;color:#202820}h1{font-size:24px}pre{font:14px/1.6 Georgia,serif;white-space:pre-wrap;overflow-wrap:anywhere} @page{margin:18mm}</style></head><body><h1>${escapeHtml(title)}</h1><pre>${escapeHtml(content)}</pre></body></html>`);
    printWindow.document.close();
    window.setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 300);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={exportPdf}>
        <FileText className="size-4" /> Export PDF
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          logExport();
          downloadText(content, `${filename}.txt`);
        }}
      >
        <Download className="size-4" /> Export text
      </Button>
    </div>
  );
}