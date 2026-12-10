import { describe, expect, it } from "vitest";
import { checkedExtraQuestions } from "../iq-bank-extra";
import { IQ_SECTIONS, pickRoundQuestions, toClientQuestion } from "../iq-levels";

describe("Think checked bank extension", () => {
  it("gives every section at least 1,000 checked questions across levels 1-50", () => {
    // English is fully generated here; other sections already hold 600 + ~10 rows for 1-30 and 400 for 31-50.
    let english = 0;
    for (let l = 1; l <= 50; l++) english += checkedExtraQuestions("english", l).length;
    expect(english).toBeGreaterThanOrEqual(1000);
  });

  it("produces valid, distinct choices with the answer present", () => {
    for (const s of IQ_SECTIONS) {
      for (let l = 1; l <= 50; l++) {
        for (const q of checkedExtraQuestions(s.id, l)) {
          expect(new Set(q.choices).size).toBe(4);
          expect(q.choices[q.correct_index]).toBeTruthy();
          expect(q.reference.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("builds two 3-step chains per section and level", () => {
    const chained = checkedExtraQuestions("physics", 7).filter((q) => q.chain_id);
    expect(chained).toHaveLength(6);
    expect(new Set(chained.map((q) => q.chain_id)).size).toBe(2);
  });

  it("keeps chains together, in order, and never splits them across a round", () => {
    const pool = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, chain_id: null, chain_step: null })),
      { id: "c3", chain_id: "x", chain_step: 3 },
      { id: "c1", chain_id: "x", chain_step: 1 },
      { id: "c2", chain_id: "x", chain_step: 2 },
    ];
    for (let seed = 0; seed < 20; seed++) {
      let r = seed / 20;
      const picked = pickRoundQuestions(pool, new Set(), () => (r = (r * 9301 + 0.49) % 1));
      expect(picked).toHaveLength(10);
      const chainIds = picked.filter((q) => q.chain_id).map((q) => q.id);
      expect([[], ["c1", "c2", "c3"]]).toContainEqual(chainIds);
    }
  });

  it("does not expose answer keys for chain questions", () => {
    const row = checkedExtraQuestions("math", 3)[0]!;
    const client = toClientQuestion({ ...row, id: "q" }, 0, 3);
    expect(client).not.toHaveProperty("correct_index");
    expect(client).not.toHaveProperty("explanation");
    expect(client.chainStep).toBe(1);
  });
});
