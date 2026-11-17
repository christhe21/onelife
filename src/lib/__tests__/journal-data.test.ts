import { describe, expect, it, vi } from "vitest";
import { normalizeJournalState, upsertEntry, createDefaultJournalState } from "../journal-data";
import { applyAssistantAction, type AssistantApi } from "../assistant-actions";

describe("journal", () => {
  it("keeps one entry per date and drops bad rows", () => {
    const s = normalizeJournalState({ entries: [
      { date: "2026-01-01", text: "old", updatedAt: "2026-01-01T01:00:00Z" },
      { date: "2026-01-01", text: "new", updatedAt: "2026-01-01T09:00:00Z" },
      { date: "bad", text: "x" }, null,
    ] });
    expect(s.entries).toHaveLength(1);
    expect(s.entries[0]!.text).toBe("new");
  });
  it("appends to an existing day instead of replacing", () => {
    let s = upsertEntry(createDefaultJournalState(), "2026-01-02", { text: "Morning" });
    s = upsertEntry(s, "2026-01-02", {}, "Evening");
    expect(s.entries[0]!.text).toBe("Morning\n\nEvening");
  });
  it("assistant writes to today's journal", () => {
    const upsert = vi.fn();
    applyAssistantAction({ journal: createDefaultJournalState(), upsertJournalEntry: upsert } as unknown as AssistantApi, "write_journal_entry", { text: "Calm day", date: "2026-03-04", mood: 4, tags: null });
    expect(upsert).toHaveBeenCalledWith("2026-03-04", { mood: 4 }, "Calm day");
  });
});
