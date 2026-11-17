import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Search, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppData } from "@/lib/app-data";
import { JOURNAL_PROMPTS, MOOD_FACES, type JournalMood } from "@/lib/journal-data";
import { cn } from "@/lib/utils";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function shift(date: string, days: number) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return ymd(d);
}
function pretty(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function JournalView() {
  const { journal, upsertJournalEntry, deleteJournalEntry, goals, skills } = useAppData();
  const today = ymd(new Date());
  const [date, setDate] = useState(today);
  const entry = journal.entries.find((e) => e.date === date);
  const [draft, setDraft] = useState(entry?.text ?? "");
  const [tagInput, setTagInput] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => setDraft(entry?.text ?? ""), [date, entry?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (draft === (entry?.text ?? "")) return;
    const t = setTimeout(() => upsertJournalEntry(date, { text: draft }), 500);
    return () => clearTimeout(t);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (!t) return;
    upsertJournalEntry(date, { text: draft, tags: Array.from(new Set([...(entry?.tags ?? []), t])) });
    setTagInput("");
  };

  const link = entry?.linkedGoalId ? `g:${entry.linkedGoalId}` : entry?.linkedSkillId ? `s:${entry.linkedSkillId}` : "none";
  const setLink = (v: string) =>
    upsertJournalEntry(date, {
      text: draft,
      linkedGoalId: v.startsWith("g:") ? v.slice(2) : undefined,
      linkedSkillId: v.startsWith("s:") ? v.slice(2) : undefined,
    });

  const past = useMemo(() => {
    const q = query.trim().toLowerCase();
    return journal.entries.filter(
      (e) => (e.text.trim() || e.mood) && (!q || e.text.toLowerCase().includes(q) || e.tags.some((t) => t.includes(q))),
    );
  }, [journal.entries, query]);

  const last30 = useMemo(() => Array.from({ length: 30 }, (_, i) => shift(today, i - 29)), [today]);
  const moodByDate = new Map(journal.entries.map((e) => [e.date, e.mood]));

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => setDate(shift(date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0 text-center">
            <h2 className="truncate font-display text-lg font-semibold">{date === today ? "Today" : pretty(date)}</h2>
            {date === today && <p className="text-xs text-muted-foreground">{pretty(date)}</p>}
          </div>
          <Button variant="ghost" size="icon" aria-label="Next day" disabled={date >= today} onClick={() => setDate(shift(date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Mood">
          {([1, 2, 3, 4, 5] as JournalMood[]).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={entry?.mood === m}
              title={MOOD_FACES[m].label}
              onClick={() => upsertJournalEntry(date, { text: draft, mood: entry?.mood === m ? undefined : m })}
              className={cn("rounded-full px-2 py-1 text-xl transition-transform", entry?.mood === m ? "bg-primary/10 ring-2 ring-primary" : "opacity-60 hover:opacity-100")}
            >
              {MOOD_FACES[m].face}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {JOURNAL_PROMPTS.map((p) => (
            <Button key={p} variant="outline" size="sm" onClick={() => setDraft((d) => (d.trim() ? `${d.trimEnd()}\n\n${p} ` : `${p} `))}>
              {p}
            </Button>
          ))}
        </div>

        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== (entry?.text ?? "") && upsertJournalEntry(date, { text: draft })}
          placeholder="Write freely. It saves as you type."
          className="min-h-[320px] resize-y text-base leading-relaxed"
          aria-label="Journal entry"
        />

        <div className="flex flex-wrap items-center gap-2">
          {(entry?.tags ?? []).map((t) => (
            <Badge key={t} variant="secondary" className="gap-1">
              {t}
              <button aria-label={`Remove ${t}`} onClick={() => upsertJournalEntry(date, { text: draft, tags: entry!.tags.filter((x) => x !== t) })}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <Input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
            placeholder="Add tag + Enter"
            className="h-8 w-40"
          />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <Select value={link} onValueChange={setLink}>
            <SelectTrigger className="h-9"><SelectValue placeholder="Link to a goal or skill" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not linked</SelectItem>
              {goals.map((g) => <SelectItem key={g.id} value={`g:${g.id}`}>Goal · {g.title}</SelectItem>)}
              {skills.map((s) => <SelectItem key={s.id} value={`s:${s.id}`}>Skill · {s.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {entry && (
            <Button variant="ghost" size="icon" aria-label="Delete entry" onClick={() => { if (confirm("Delete this day's entry?")) { deleteJournalEntry(entry.id); setDraft(""); } }}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="rounded-2xl border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">Mood, last 30 days</h3>
          <div className="grid grid-cols-10 gap-1">
            {last30.map((d) => {
              const m = moodByDate.get(d);
              return (
                <button key={d} title={`${d}${m ? ` · ${MOOD_FACES[m].label}` : ""}`} onClick={() => setDate(d)}
                  className={cn("aspect-square rounded-sm bg-muted", d === date && "ring-2 ring-primary")}
                  style={m ? { backgroundColor: `color-mix(in oklch, var(--primary) ${m * 20}%, transparent)` } : undefined} />
              );
            })}
          </div>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <div className="relative mb-3">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search entries or tags" className="pl-8" />
          </div>
          <ul className="max-h-[420px] space-y-1 overflow-y-auto">
            {past.length === 0 && <li className="text-xs text-muted-foreground">No entries yet.</li>}
            {past.map((e) => (
              <li key={e.id}>
                <button onClick={() => setDate(e.date)} className={cn("w-full rounded-lg p-2 text-left hover:bg-accent", e.date === date && "bg-accent")}>
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{e.date}</span>
                    {e.mood && <span>{MOOD_FACES[e.mood].face}</span>}
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{e.text || "—"}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
