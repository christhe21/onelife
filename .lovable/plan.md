# IQ Test plugin ("Think")

A new plugin, switched on from Plugins like Books and Journal, that trains thinking across subjects and lets players compete on a worldwide leaderboard.

## What the player sees
- **Sections**: General IQ (patterns, logic, sequences), Math Ability, Science: Biology, Science: Chemistry, Science: Physics, Economics. Each section has its own level.
- **Practice round**: 10 questions, one at a time, multiple choice, with a small optional timer display (never a countdown that pressures). After each answer: right/wrong plus a short explanation.
- **Unlimited levels, very slow difficulty**: difficulty rises in tiny steps. A level is passed after answering enough questions correctly in a row of rounds (e.g. 8/10 twice). Wrong answers never drop you a level; they only slow progress.
- **Think points + ranks**: same rank ladder and SVG rank badges as OneLife, with a separate "Thinker" score per player and per section.
- **Leaderboard**: worldwide top players (overall and per section), plus "this week". Shows display name, country flag, rank badge, points. Player chooses a display name and country the first time; can stay hidden from the leaderboard.
- **My stats**: accuracy per section, average time per question, level history.
- Works well on low-end phones and slow internet: small pages, questions loaded a round at a time.

## Questions: mixed source
- **Checked bank** for the first levels of each section (about 30 levels × 20 questions per section to start, growing over time), stored in the database.
- **AI questions** once a player passes the bank's top level for that section: generated in batches by the Lovable AI Gateway, checked automatically (second AI pass verifies the answer) before showing, then saved so other players reuse them. A "Report question" button lets players flag wrong ones; flagged questions are hidden after a few reports.

## Timing per question (recorded internally)
For every question shown: when the player first saw it, when they answered, total time spent (pauses when the tab is hidden), answer chosen, correct or not. Used for stats, fair scoring, and tuning difficulty.

## Scoring
- Points per correct answer scale with question difficulty.
- Small speed bonus capped low, so careful thinkers aren't punished.
- Answers faster than a human could read are not scored (anti-cheat).
- Points and answers are scored on the server, so the leaderboard can't be faked.

## Technical details
- Tables (Lovable Cloud, RLS + grants):
  - `iq_questions` (section, level, difficulty, prompt, choices jsonb, correct_index, explanation, source bank|ai, report_count, active). Readable by signed-in users **without** the correct answer (served via server function).
  - `iq_attempts` (user_id, question_id, seen_at, answered_at, time_spent_ms, choice, correct, points). Own rows only.
  - `iq_progress` (user_id, section, level, streak data, points). Own rows; written only by server.
  - `iq_players` (user_id, display_name, country, show_on_leaderboard).
  - Leaderboard via a view/server function returning only public fields of opted-in players.
- Server functions (`createServerFn`, auth required): `startRound`, `submitAnswer` (scores, updates progress), `getLeaderboard`, `reportQuestion`, `generateAiQuestions` (Gateway, default model, structured output + verification).
- Level rule lives in `src/lib/iq-levels.ts` (pure, unit tested): difficulty step per level, pass threshold, points formula, min-time anti-cheat.
- UI: `src/components/life/plugins/IqView.tsx` (sections, round, results, leaderboard, stats), reuses `RankIcon`/rank tiers.
- Plugin catalog entry `iq`, sidebar nav entry, voice assistant read-only tool `iq_progress` registered in `ASSISTANT_TOOLS`.
- Seed bank inserted with the table-creation migration.
- Tests: level progression, points formula, anti-cheat threshold, answer never sent to client before submit.

## Optional ideas
- Offline practice pack for poor connections.
- Languages beyond English (French, Swahili, Hausa).
- School/classroom leaderboards.
