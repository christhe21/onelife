# Architecture rules

- Enforce monthly focus scheduling in `app-data.tsx`; every calendar UI must use guarded data actions so alternate entry points cannot bypass the three-pillar limit.- The Life Editor (Overview map) must change real data only through app-data actions; board-only layout/shapes live in the `editor` snapshot slice.
- Voice assistant actions run in the browser through `applyAssistantAction` (src/lib/assistant-actions.ts) on app-data actions; every new data action must be registered in `ASSISTANT_TOOLS` there (the relay builds its tools from it), and Settings stay excluded.

- Think rounds and point awards use private server-issued tickets and atomic database functions; never accept client scores or round-result counts, because competition must resist replay and concurrent requests.
- Think checked-bank variants are produced by a deterministic database seed helper; AI continuation is verified separately and deduplicated by persistent generation claims to bound spending.
- Think checked bank covers levels 1–50; English singles and intuition chains (bank_variant 21–26) come from deterministic `src/lib/iq-bank-extra.ts`, upserted per level on first round, so the seed stays small and idempotent. Rounds keep chains whole via `pickRoundQuestions`.
