# Journal plugin

The Plugins hub already lists "Journal" as coming soon. This turns it on, built the same way as Books.

## What you get
- **Switch it on in Plugins**, like Books; it then appears in the sidebar as "Journal".
- **Today's entry**: one writing page per day, opened by default. Saves as you type.
- **Mood and tags**: pick a mood (5 simple faces) and add tags like "work" or "family".
- **Quick prompts**: optional starters ("What went well?", "What drained me?", "One thing for tomorrow") you can tap to insert.
- **Link to your plan**: optionally attach an entry to a goal or skill, so reflections sit next to the work.
- **Past entries**: a list/calendar of earlier days with search by text or tag, and a simple mood-over-time strip.
- **Private**: entries sync to your account only, like the rest of your data.
- **Voice assistant**: can add or append to a journal entry ("Journal: today felt calm"), asking first as it does for other changes.
- **Excel export**: entries included as a Journal sheet.
- Onboarding's Plugins question offers Journal next to Books.

Not included: ranks/points for journaling, streaks, AI-written entries (keeps it calm).

## Technical details
- `plugins-data.ts`: mark `journal` available; add `JournalEntry {id, date YYYY-MM-DD, text, mood?, tags[], linkedGoalId?, linkedSkillId?, createdAt, updatedAt}`, `JournalState`, `createDefaultJournalState`, `normalizeJournalState`.
- `app-data.tsx`: new `journal` slice in the synced JSON snapshot (no new table), actions `upsertJournalEntry`, `deleteJournalEntry`; included in debounce/normalize/reset paths.
- New `plugins/JournalView.tsx`; sidebar/nav entry gated by `isPluginEnabled("journal")`.
- `assistant-actions.ts`: register `write_journal_entry` and `delete_journal_entry` in `ASSISTANT_TOOLS`.
- `spreadsheet.ts`: Journal sheet.
- Tests: normalize (dedupe one entry per date, drop bad rows), assistant action appends to today's entry.
