import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { BookOpenCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const STORAGE_KEY = "classsync:contributor";

type IdentityValue = {
  name: string;
  setName: (name: string) => void;
  clearName: () => void;
};

const IdentityContext = createContext<IdentityValue>({
  name: "",
  setName: () => {},
  clearName: () => {},
});

export function useIdentity() {
  return useContext(IdentityContext);
}

/**
 * Lightweight, name-only entry step. No accounts, no passwords — the name is
 * kept in the browser so it is reused automatically for later contributions.
 */
export function IdentityProvider({ children }: { children: ReactNode }) {
  const [name, setNameState] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      setNameState(window.localStorage.getItem(STORAGE_KEY)?.trim() ?? "");
    } catch {
      /* storage unavailable — the user just re-enters their name */
    }
    setHydrated(true);
  }, []);

  const setName = useCallback((next: string) => {
    const clean = next.trim().slice(0, 60);
    setNameState(clean);
    try {
      window.localStorage.setItem(STORAGE_KEY, clean);
    } catch {
      /* ignore */
    }
  }, []);

  const clearName = useCallback(() => {
    setNameState("");
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ name, setName, clearName }), [name, setName, clearName]);

  return (
    <IdentityContext.Provider value={value}>
      {!hydrated ? null : name ? children : <NameGate onSubmit={setName} />}
    </IdentityContext.Provider>
  );
}

function NameGate({ onSubmit }: { onSubmit: (name: string) => void }) {
  const [value, setValue] = useState("");
  const clean = value.trim();

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-16">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (clean.length >= 2) onSubmit(clean);
        }}
        className="paper-panel w-full max-w-md p-8"
      >
        <span className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <BookOpenCheck className="size-5" />
        </span>
        <h1 className="ink-title mt-4 text-3xl">Welcome to ClassSync</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your name so classmates know who contributed what. No password, no sign-up — we
          just remember it on this device.
        </p>

        <div className="mt-6 space-y-2">
          <Label htmlFor="contributor-name">Your name</Label>
          <Input
            id="contributor-name"
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="e.g. Ananya R."
            maxLength={60}
          />
        </div>

        <Button type="submit" className="mt-6 w-full" disabled={clean.length < 2}>
          Enter the repository
        </Button>
      </form>
    </div>
  );
}
