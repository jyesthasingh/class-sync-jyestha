import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus } from "lucide-react";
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
import { SubjectCombobox } from "@/components/subject-combobox";
import { createSession } from "@/lib/classsync.functions";
import { subjectsQuery, type Subject } from "@/lib/classsync";

export function NewSessionDialog({ subjects }: { subjects: Subject[] }) {
  const [open, setOpen] = useState(false);
  const { data: allSubjects = subjects } = useQuery(subjectsQuery);
  const [subjectName, setSubjectName] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [topic, setTopic] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createFn = useServerFn(createSession);

  const mutation = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          subjectName: subjectName.trim(),
          sessionDate: date,
          topic: topic.trim() || undefined,
        },
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      toast.success(
        result.created ? "Session created." : "That session already existed — opening it.",
      );
      setOpen(false);
      navigate({ to: "/sessions/$sessionId", params: { sessionId: result.id } });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" />
          New session
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="ink-title text-2xl">Create or open a session</DialogTitle>
          <DialogDescription>
            A session is identified by its subject and date. If it already exists, you&apos;ll be
            taken straight to it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="session-subject">Subject</Label>
            <SubjectCombobox
              id="session-subject"
              subjects={allSubjects}
              value={subjectName}
              onChange={setSubjectName}
            />
            <p className="text-xs text-muted-foreground">
              Start typing to pick an existing subject, or type a new one to create it.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-date">Date of the lecture</Label>
            <Input
              id="session-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-topic">Topic / heading (optional)</Label>
            <Input
              id="session-topic"
              placeholder="e.g. Real Options and Capital Budgeting"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
            />
          </div>

          <Button
            className="w-full"
            disabled={!subjectName.trim() || !date || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            Open session
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
