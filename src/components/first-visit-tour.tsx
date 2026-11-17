import { useEffect, useState } from "react";
import { BookOpenCheck, Check, FileText, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const TOUR_KEY = "classsync:first-visit-tour-complete";
const STEPS = [
  {
    title: "Contribute a classmate’s notes",
    description: "Open a course session and add typed notes or photos of handwritten pages.",
    icon: BookOpenCheck,
  },
  {
    title: "Review anything flagged",
    description: "Check low-confidence extraction and compare both sides of any flagged conflict.",
    icon: Sparkles,
  },
  {
    title: "Export the consolidated note",
    description: "Save the class note as plain text or prepare a PDF. AI context stays separately labeled.",
    icon: FileText,
  },
];

export function FirstVisitTour() {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      const complete = window.localStorage.getItem(TOUR_KEY) === "yes";
      setOpen(!complete);
    } catch {
      setOpen(false);
    }
    setReady(true);
  }, []);

  const finish = () => {
    try {
      window.localStorage.setItem(TOUR_KEY, "yes");
    } catch {
      /* The tour remains dismissible if browser storage is unavailable. */
    }
    setOpen(false);
  };

  if (!ready) return null;
  const current = STEPS[step];
  const Icon = current.icon;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) finish();
        else setOpen(true);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            First visit · {step + 1} of {STEPS.length}
          </p>
          <div className="flex size-10 items-center justify-center rounded-md bg-secondary text-primary">
            <Icon className="size-5" />
          </div>
          <DialogTitle className="ink-title text-2xl">{current.title}</DialogTitle>
          <DialogDescription>{current.description}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <Button variant="ghost" onClick={finish}>Skip tour</Button>
          {step === STEPS.length - 1 ? (
            <Button onClick={finish}><Check className="size-4" /> Done</Button>
          ) : (
            <Button onClick={() => setStep((value) => value + 1)}>Next</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}