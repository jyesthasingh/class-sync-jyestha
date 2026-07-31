import { useMemo, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import type { Subject } from "@/lib/classsync";

/**
 * Free-text subject field with suggestions drawn from subjects that already
 * exist in the repository. Typing something new is allowed — it becomes a new
 * subject when the session is saved.
 */
export function SubjectCombobox({
  id,
  subjects,
  value,
  onChange,
}: {
  id?: string;
  subjects: Subject[];
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matches = useMemo(() => {
    const term = value.trim().toLowerCase();
    const list = term
      ? subjects.filter((subject) => subject.name.toLowerCase().includes(term))
      : subjects;
    return list.slice(0, 8);
  }, [subjects, value]);

  const exact = subjects.some(
    (subject) => subject.name.toLowerCase() === value.trim().toLowerCase(),
  );

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        autoComplete="off"
        placeholder="e.g. Corporate Finance"
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setOpen(false), 120);
        }}
      />

      {open && (matches.length > 0 || (value.trim() && !exact)) ? (
        <ul className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-rule bg-popover shadow-md">
          {matches.map((subject) => (
            <li key={subject.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-secondary"
                onMouseDown={(event) => {
                  event.preventDefault();
                  if (blurTimer.current) clearTimeout(blurTimer.current);
                  onChange(subject.name);
                  setOpen(false);
                }}
              >
                {subject.name}
              </button>
            </li>
          ))}
          {value.trim() && !exact ? (
            <li className="border-t border-rule px-3 py-2 text-xs text-muted-foreground">
              “{value.trim()}” will be created as a new subject.
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
