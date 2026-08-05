import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3.6-flash";

type ChatContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export async function callGateway(messages: Array<{ role: string; content: ChatContent }>) {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("AI is not configured for this project.");

  const response = await fetch(GATEWAY, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
    },
    body: JSON.stringify({ model: MODEL, messages }),
  });

  if (response.status === 429) {
    throw new Error("Too many requests right now — please try again in a moment.");
  }
  if (response.status === 402) {
    throw new Error("The AI workspace is out of credits. Add credits to keep using extraction.");
  }
  if (!response.ok) {
    const detail = await response.text();
    console.error("[ai-gateway]", response.status, detail);
    throw new Error("The AI service could not process this request.");
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content ?? "";
}

export function parseJsonBlock<T>(raw: string, fallback: T): T {
  const cleaned = raw
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) return fallback;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return fallback;
  }
}

// Server-only writer: uses the service role so that anonymous clients do not
// need permissive INSERT/UPDATE policies. All callers validate input first.
export function serverSupabase() {
  const url = process.env.SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export type ExtractionResult = {
  text: string;
  confidence: number;
  warning: string;
};

export async function extractHandwrittenText(imageDataUrl: string): Promise<ExtractionResult> {
  const raw = await callGateway([
    {
      role: "system",
      content:
        "You are a careful transcriber of handwritten lecture notes. You never invent content and you always report honestly how legible the page was.",
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `Transcribe these handwritten lecture notes into plain text.

Rules:
- Preserve bullet structure, indentation, abbreviations, numbers, formulas and dates exactly as written.
- Keep any visible page or slide number on its own first line (e.g. "p. 3").
- Never summarise, never add commentary, never invent missing words.
- If a word is unreadable, write it as [?] rather than guessing.
- If the page ends mid-sentence, keep it mid-sentence.

Then judge your own transcription:
- "confidence" is 0 to 1: how confident you are that the transcription is faithful and complete (low if the handwriting is unclear, the photo is blurry/cropped, or you used many [?]).
- "warning" is one short sentence naming the specific problem, or "" if there is none.

Respond with JSON only:
{"text":"...","confidence":0.0,"warning":""}`,
        },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ]);

  const parsed = parseJsonBlock<Partial<ExtractionResult>>(raw, {});
  const text = typeof parsed.text === "string" && parsed.text.trim() ? parsed.text : raw;
  const confidence =
    typeof parsed.confidence === "number" && parsed.confidence >= 0 && parsed.confidence <= 1
      ? parsed.confidence
      : 0.5;
  return {
    text: text.trim(),
    confidence,
    warning: typeof parsed.warning === "string" ? parsed.warning : "",
  };
}


type ExistingPoint = {
  id: string;
  category: string;
  content: string;
  due_date: string | null;
  conflict_group: string | null;
};

export type SynthesisPoint = {
  category: "concept" | "example" | "deadline" | "announcement";
  content: string;
  due_date: string | null;
  conflicts_with: string | null;
};

export type SynthesisResult = {
  points: SynthesisPoint[];
  confidence?: number;
  warning?: string;
};

const CATEGORY_RULES = `- category must be one of:
  * "concept" — an idea, definition, framework, formula, rule of thumb or model taught in the session. Split compound explanations into one point per distinct idea; never bundle two concepts into one sentence.
  * "example" — a company, case, dataset, numeric worked example or anecdote used to illustrate something.
  * "deadline" — anything with a submission, quiz, test, presentation or reading due at a date/time.
  * "announcement" — logistics with no due date (guest lecture, room or schedule change, group formation, exam pattern notes).
- Preserve specifics verbatim where they matter: numbers, percentages, formulas, currency amounts, company names, dates and named frameworks must survive into the point exactly as the source states them. Never round, rephrase or "clean up" a figure.
- Keep a formula as a formula (e.g. "WACC = E/V·Re + D/V·Rd·(1−T)"), not as prose.
- If a passage is garbled, half-transcribed or contains [?], still capture what is legible and keep the [?] marker rather than guessing.
- Write each point as one clear, self-contained sentence a student who missed the class can understand without the surrounding notes.
- Do NOT add anything that is not in the source. No background, no explanation from your own knowledge.`;

export async function synthesiseSource(args: {
  topic: string;
  sessionDate: string;
  existing: ExistingPoint[];
  newText: string;
}): Promise<{ points: SynthesisPoint[]; confidence: number; warning: string }> {
  const existingBlock = args.existing.length
    ? args.existing
        .map(
          (p) =>
            `- id=${p.id} | ${p.category}${p.due_date ? ` | due ${p.due_date}` : ""} | ${p.content}`,
        )
        .join("\n")
    : "(the consolidated note is currently empty)";

  const raw = await callGateway([
    {
      role: "system",
      content:
        "You maintain a shared, consolidated class note built from many students' contributions. You merge a new source into an existing consolidated list of points without ever deleting or rewriting existing points. You are exhaustive: every distinct concept, example, deadline and announcement in the new source must be accounted for, either as a new point or as a genuine duplicate of an existing one.",
    },
    {
      role: "user",
      content: `Session: ${args.topic || "Untitled"} on ${args.sessionDate}.

EXISTING CONSOLIDATED POINTS:
${existingBlock}

NEW SOURCE TEXT:
"""
${args.newText}
"""

Work in two passes:
1. Silently list every distinct item in the new source (concepts, examples, deadlines, announcements) — read the whole text to the end, including fragments and mid-sentence continuations from a previous page.
2. Emit only the items that add something not already covered by the existing points.

Rules:
- Deduplicate aggressively: if the new source repeats an existing point in different words, omit it. Partial overlap that adds a new detail IS worth emitting.
${CATEGORY_RULES}
- For deadlines, set due_date to an ISO date (YYYY-MM-DD) inferred relative to the session date ${args.sessionDate} ("next Friday", "in two weeks", "before the mid-term" all resolve relative to that date); use null if genuinely unknown.
- If a new point CONTRADICTS an existing point (e.g. a different date for the same deliverable, a different formula or figure), still include it and set "conflicts_with" to that existing point's id. Never resolve the contradiction yourself.
- Otherwise set "conflicts_with" to null.

Finally judge the source itself:
- "confidence" 0 to 1: how confident you are the source was understandable and fully captured (low when the text is garbled, heavily abbreviated, full of [?], contradictory, or too fragmentary to interpret).
- "warning": one short sentence naming what the contributor should double-check, or "" if the source was clear.

Respond with JSON only:
{"points":[{"category":"concept","content":"...","due_date":null,"conflicts_with":null}],"confidence":0.0,"warning":""}`,
    },
  ]);

  const parsed = parseJsonBlock<SynthesisResult>(raw, { points: [] });
  const valid = new Set(["concept", "example", "deadline", "announcement"]);
  const points = (parsed.points ?? []).filter(
    (p) => p && typeof p.content === "string" && p.content.trim() && valid.has(p.category),
  );
  const confidence =
    typeof parsed.confidence === "number" && parsed.confidence >= 0 && parsed.confidence <= 1
      ? parsed.confidence
      : points.length
        ? 0.8
        : 0.3;
  return {
    points,
    confidence,
    warning: typeof parsed.warning === "string" ? parsed.warning : "",
  };
}


type SourceForConsolidation = { id: string; contributor: string; content: string };

type ReconsolidationResult = {
  points: Array<{
    category: "concept" | "example" | "deadline" | "announcement";
    content: string;
    due_date: string | null;
    source: number | null;
    conflict_group: string | null;
  }>;
};

/**
 * Rebuilds the whole consolidated note for a session from every source it
 * still has. Used after a source is edited or removed so nothing stale is left
 * behind.
 */
export async function reconsolidateSession(args: {
  topic: string;
  sessionDate: string;
  sources: SourceForConsolidation[];
}) {
  if (!args.sources.length) return [];

  const sourcesBlock = args.sources
    .map(
      (source, index) =>
        `SOURCE ${index + 1} (contributed by ${source.contributor}):\n"""\n${source.content}\n"""`,
    )
    .join("\n\n");

  const raw = await callGateway([
    {
      role: "system",
      content:
        "You maintain a shared, consolidated class note built from many students' contributions. You merge every source into one deduplicated list of points and never silently resolve contradictions between sources.",
    },
    {
      role: "user",
      content: `Session: ${args.topic || "Untitled"} on ${args.sessionDate}.

${sourcesBlock}

Task: rebuild the complete consolidated note from ALL sources above.

Rules:
- Deduplicate aggressively: when several sources say the same thing, emit one point and attribute it to the earliest source that says it.
- "source" must be the 1-based number of the source the point comes from.
- category must be one of: "concept" (ideas, frameworks, formulas), "example" (cases, companies, worked examples), "deadline" (anything with a submission/test/quiz date), "announcement" (logistics, guest lectures, room or schedule changes with no due date).
- For deadlines, set due_date to an ISO date (YYYY-MM-DD) inferred relative to the session date ${args.sessionDate}; use null if genuinely unknown.
- If two sources CONTRADICT each other (e.g. different dates for the same deliverable, different formulas or figures), emit BOTH points and give them the SAME "conflict_group" string (e.g. "g1"). Never pick a winner.
- Points that are not contradicted have "conflict_group": null.
- Write each point as one clear, self-contained sentence.

Respond with JSON only:
{"points":[{"category":"concept","content":"...","due_date":null,"source":1,"conflict_group":null}]}`,
    },
  ]);

  const parsed = parseJsonBlock<ReconsolidationResult>(raw, { points: [] });
  const valid = new Set(["concept", "example", "deadline", "announcement"]);
  return (parsed.points ?? []).filter(
    (p) => p && typeof p.content === "string" && p.content.trim() && valid.has(p.category),
  );
}

/**
 * Given the OCR text of several photos uploaded together, propose the most
 * likely reading order (page numbers, handwritten numbering, topic continuity).
 * Best-effort only — the user can override it in the review step.
 */
export async function orderPhotoPages(pages: Array<{ text: string }>) {
  const fallback = pages.map((_, index) => index);
  if (pages.length < 2) return { order: fallback, reason: "" };

  const block = pages
    .map((page, index) => `PHOTO ${index + 1}:\n"""\n${page.text.slice(0, 4000)}\n"""`)
    .join("\n\n");

  const raw = await callGateway([
    {
      role: "system",
      content:
        "You reconstruct the reading order of photographed handwritten lecture-note pages.",
    },
    {
      role: "user",
      content: `${block}

Task: propose the most likely reading order of these ${pages.length} photos.

Use cues such as visible page or slide numbers, handwritten numbering, and topic continuity (a page that starts mid-sentence or mid-topic follows the page it continues from).

Respond with JSON only:
{"order":[1,2,3],"reason":"one short sentence"}
where "order" lists every photo number exactly once, first page first.`,
    },
  ]);

  const parsed = parseJsonBlock<{ order?: number[]; reason?: string }>(raw, {});
  const zeroBased = (parsed.order ?? [])
    .map((n) => Number(n) - 1)
    .filter((n) => Number.isInteger(n) && n >= 0 && n < pages.length);
  const unique = Array.from(new Set(zeroBased));
  if (unique.length !== pages.length) return { order: fallback, reason: "" };
  return { order: unique, reason: typeof parsed.reason === "string" ? parsed.reason : "" };
}
