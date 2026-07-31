import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Trash2 } from "lucide-react";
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
import { subjectsQuery, type Session } from "@/lib/classsync";
import { deleteSession, updateSession } from "@/lib/classsync.functions";

export function EditSessionDialog({
  session,
  subjectName: initialSubjectName,
}: {
  session: Session;
  subjectName: string;
}) {
  const [open, setOpen] = useState(false);
  const [subjectName, setSubjectName] = useState(initialSubjectName);
  const [sessionDate, setSessionDate] = useState(session.session_date);
  const [topic, setTopic] = useState(session.topic ?? "");
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: subjects = [] } = useQuery(subjectsQuery);
  const updateFn = useServerFn(updateSession);
  const deleteFn = useServerFn(deleteSession);

  useEffect(() => {
    if (!open) return;
    setSubjectName(initialSubjectName);
    setSessionDate(session.session_date);
    setTopic(session.topic ?? "");
  }, [open, initialSubjectName, session.session_date, session.topic]);

  const save = useMutation({
    mutationFn: () =>
      updateFn({
        data: {
          sessionId: session.id,
          subjectName: subjectName.trim(),
          sessionDate,
          topic: topic.trim() || undefined,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Session details updated.");
      setOpen(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { sessionId: session.id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Session deleted.");
      navigate({ to: "/" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="flex flex-wrap gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline">
            <Pencil className="size-4" />
            Edit session
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="ink-title text-2xl">Edit session details</DialogTitle>
            <DialogDescription>
              Change the subject, heading or date. Contributed sources stay untouched.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-subject">Subject</Label>
              <SubjectCombobox
                id="edit-subject"
                subjects={subjects}
                value={subjectName}
                onChange={setSubjectName}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-date">Date</Label>
              <Input
                id="edit-date"
                type="date"
                value={sessionDate}
                onChange={(event) => setSessionDate(event.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-topic">Topic / heading</Label>
              <Input
                id="edit-topic"
                placeholder="e.g. WACC and capital structure"
                value={topic}
                onChange={(event) => setTopic(event.target.value)}
              />
            </div>

            <Button
              className="w-full"
              disabled={!subjectName.trim() || !sessionDate || save.isPending}
              onClick={() => save.mutate()}
            >
              {save.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Save changes
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" className="text-conflict hover:text-conflict">
            <Trash2 className="size-4" />
            Delete session
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this session?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the session, every contributed source and the whole consolidated note
              from the repository. This cannot be undone.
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
              {remove.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Delete session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
