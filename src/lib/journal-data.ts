export const JOURNAL_DATA_VERSION = 1;
export type JournalMood = 1 | 2 | 3 | 4 | 5;

export interface JournalEntry {
  id: string;
  /** YYYY-MM-DD — one entry per day. */
  date: string;
  text: string;
  mood?: JournalMood;
  tags: string[];
  linkedGoalId?: string;
  linkedSkillId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalState {
  version: number;
  entries: JournalEntry[];
}

export const MOOD_FACES: Record<JournalMood, { face: string; label: string }> = {
  1: { face: "😞", label: "Low" },
  2: { face: "😕", label: "Meh" },
  3: { face: "😐", label: "Okay" },
  4: { face: "🙂", label: "Good" },
  5: { face: "😄", label: "Great" },
};

export const JOURNAL_PROMPTS = ["What went well today?", "What drained me?", "One thing for tomorrow:"];

export function createDefaultJournalState(): JournalState {
  return { version: JOURNAL_DATA_VERSION, entries: [] };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeJournalState(raw: unknown): JournalState {
  const r = (raw ?? {}) as Partial<JournalState>;
  const byDate = new Map<string, JournalEntry>();
  for (const e of Array.isArray(r.entries) ? r.entries : []) {
    if (!e || typeof e !== "object") continue;
    const x = e as Partial<JournalEntry>;
    if (typeof x.date !== "string" || !DATE_RE.test(x.date)) continue;
    const now = new Date().toISOString();
    const entry: JournalEntry = {
      id: typeof x.id === "string" && x.id ? x.id : `j-${x.date}`,
      date: x.date,
      text: typeof x.text === "string" ? x.text : "",
      mood: typeof x.mood === "number" && x.mood >= 1 && x.mood <= 5 ? (Math.round(x.mood) as JournalMood) : undefined,
      tags: Array.isArray(x.tags) ? Array.from(new Set(x.tags.filter((t): t is string => typeof t === "string" && !!t.trim()).map((t) => t.trim().toLowerCase()))) : [],
      linkedGoalId: typeof x.linkedGoalId === "string" ? x.linkedGoalId : undefined,
      linkedSkillId: typeof x.linkedSkillId === "string" ? x.linkedSkillId : undefined,
      createdAt: typeof x.createdAt === "string" ? x.createdAt : now,
      updatedAt: typeof x.updatedAt === "string" ? x.updatedAt : now,
    };
    const prev = byDate.get(entry.date);
    if (!prev || prev.updatedAt < entry.updatedAt) byDate.set(entry.date, entry);
  }
  const entries = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
  return { version: JOURNAL_DATA_VERSION, entries };
}

/** Pure upsert: merges a patch into the entry for `date`, creating it if needed. */
export function upsertEntry(
  state: JournalState,
  date: string,
  patch: Partial<Omit<JournalEntry, "id" | "date" | "createdAt" | "updatedAt">>,
  append?: string,
): JournalState {
  const now = new Date().toISOString();
  const existing = state.entries.find((e) => e.date === date);
  const base: JournalEntry = existing ?? { id: `j-${date}-${Math.random().toString(36).slice(2, 7)}`, date, text: "", tags: [], createdAt: now, updatedAt: now };
  let text = patch.text ?? base.text;
  if (append) text = text.trim() ? `${text.trimEnd()}\n\n${append}` : append;
  const next: JournalEntry = { ...base, ...patch, text, updatedAt: now };
  const entries = existing ? state.entries.map((e) => (e.date === date ? next : e)) : [next, ...state.entries];
  return { ...state, entries: entries.sort((a, b) => b.date.localeCompare(a.date)) };
}
