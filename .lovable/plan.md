# Think: intuition chains, English section, 1,000 checked questions per section

## Goals
- Build intuition, not only recall: add connected question chains where each step builds on the last.
- Add a new English section.
- Grow the checked (manual) bank to 1,000 questions per section, from ~610 today.
- Base content on trusted, openly licensed sources.

## What players see
- New section: English (vocabulary, grammar, reading comprehension, analogies, sentence logic).
- "Chain" questions: 2–4 linked steps shown together with a small "Step 2 of 3" label. Example: estimate a cell's surface area, then volume, then why small cells exchange nutrients faster.
- After a chain, a short "The idea" note explains the intuition behind it.
- Each question shows a small source line (e.g. "Based on OpenStax Biology 2e").
- Progression stays slow: same 10-question rounds, 8/10 twice to pass, difficulty rising one step every ten levels.

## Content plan
- 7 sections x 1,000 checked questions = 7,000 checked questions.
- Spread over levels 1–50 (20 per level), so the checked bank lasts longer before AI questions start at level 51.
- About 1 in 4 questions belongs to a chain.
- Trusted sources (free to use with credit):
  - OpenStax (CC BY 4.0): Biology 2e, Chemistry 2e, College Physics, Principles of Economics, Prealgebra/Algebra.
  - Project Gutenberg public-domain texts for English reading passages.
  - Wiktionary / WordNet (open licences) for vocabulary.
  - Pattern and logic questions for General IQ are written to standard matrix/series formats.
- Every question stores its source and topic; facts are checked against the source before saving.

## Technical details
- New columns on the questions table: section `english`, `source`, `topic`, `chain_id`, `chain_step`. Additive only.
- Chains are dealt into rounds as a unit; each step is still scored and timed separately with the existing atomic answer function.
- Extend the deterministic seed helper to produce variants to 20 per level for levels 1–50 in all 7 sections, plus chain templates.
- AI continuation starts after level 50; generated questions also follow the chain format and keep the independent verification pass.
- Leaderboard section filter, stats and assistant progress tool include English.
- Tests: English section progression, chains scored per step, chains never split across rounds, answer keys still hidden.

## Your database question
- Yes. Think already uses Lovable Cloud, which includes a free monthly allowance (20 credits/month for Cloud, 4 for AI). Storing 7,000 questions fits well within it; costs only grow with heavy traffic or lots of AI-generated questions.
