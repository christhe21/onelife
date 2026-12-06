import { describe, expect, it } from "vitest";
import {
  MIN_HUMAN_TIME_MS,
  PASSES_TO_LEVEL_UP,
  ROUND_PASS_SCORE,
  calculateQuestionPoints,
  evaluateRoundOutcome,
  targetDifficultyForLevel,
  toClientQuestion,
} from "../iq-levels";

describe("iq-levels rules", () => {
  it("increases difficulty very slowly with no upper cap", () => {
    expect(targetDifficultyForLevel(1)).toBe(1);
    expect(targetDifficultyForLevel(2)).toBe(1);
    expect(targetDifficultyForLevel(10)).toBe(1);
    expect(targetDifficultyForLevel(11)).toBe(2);
    expect(targetDifficultyForLevel(10)).toBe(targetDifficultyForLevel(5));
    expect(targetDifficultyForLevel(100)).toBeGreaterThan(targetDifficultyForLevel(50));
  });

  it("requires two consecutive 8/10 passes to level up and never drops a level on failure", () => {
    const firstPass = evaluateRoundOutcome({
      currentLevel: 3,
      consecutivePasses: 0,
      correctInRound: ROUND_PASS_SCORE,
    });
    expect(firstPass.passedRound).toBe(true);
    expect(firstPass.leveledUp).toBe(false);
    expect(firstPass.nextLevel).toBe(3);
    expect(firstPass.nextConsecutivePasses).toBe(1);

    const secondPass = evaluateRoundOutcome({
      currentLevel: 3,
      consecutivePasses: firstPass.nextConsecutivePasses,
      correctInRound: 9,
    });
    expect(secondPass.leveledUp).toBe(true);
    expect(secondPass.nextLevel).toBe(4);
    expect(secondPass.nextConsecutivePasses).toBe(0);
    expect(PASSES_TO_LEVEL_UP).toBe(2);

    const failed = evaluateRoundOutcome({
      currentLevel: 4,
      consecutivePasses: 1,
      correctInRound: 5,
    });
    expect(failed.passedRound).toBe(false);
    expect(failed.leveledUp).toBe(false);
    expect(failed.nextLevel).toBe(4);
    expect(failed.nextConsecutivePasses).toBe(0);
  });

  it("never advances from an incomplete round", () => {
    expect(
      evaluateRoundOutcome({
        currentLevel: 1,
        consecutivePasses: 1,
        correctInRound: 5,
        roundSize: 5,
      }).nextLevel,
    ).toBe(1);
  });

  it("scales points with difficulty, caps speed bonus low, and blocks inhumanly fast answers", () => {
    const tooFast = calculateQuestionPoints({
      correct: true,
      difficulty: 5,
      timeSpentMs: MIN_HUMAN_TIME_MS - 1,
    });
    expect(tooFast.points).toBe(0);
    expect(tooFast.flaggedTooFast).toBe(true);

    const careful = calculateQuestionPoints({
      correct: true,
      difficulty: 1,
      timeSpentMs: 60_000,
    });
    const quick = calculateQuestionPoints({
      correct: true,
      difficulty: 1,
      timeSpentMs: 8_000,
    });
    expect(careful.points).toBe(10);
    expect(quick.points - careful.points).toBeLessThanOrEqual(5);
    expect(quick.points).toBeGreaterThan(careful.points);

    const harder = calculateQuestionPoints({
      correct: true,
      difficulty: 10,
      timeSpentMs: 60_000,
    });
    expect(harder.points).toBeGreaterThan(careful.points);

    const wrong = calculateQuestionPoints({
      correct: false,
      difficulty: 10,
      timeSpentMs: 10_000,
    });
    expect(wrong.points).toBe(0);
  });

  it("rotates choices without disclosing the answer key", () => {
    const result = toClientQuestion(
      {
        id: "q",
        section: "math",
        level: 1,
        difficulty: 1,
        prompt: "Sum?",
        choices: ["1", "2", "3", "4"],
        correct_index: 2,
        source: "bank",
      },
      1,
    );
    expect(result.choices).toEqual(["2", "3", "4", "1"]);
    expect("correct_index" in result).toBe(false);
  });

  it("never sends correct_index or explanation to the client before submit", () => {
    const clientQ = toClientQuestion({
      id: "q-1",
      section: "math",
      level: 1,
      difficulty: 2,
      prompt: "What is 2 + 2?",
      choices: ["3", "4", "5", "6"],
      correct_index: 1,
      explanation: "2 + 2 = 4",
      source: "bank",
    });
    expect("correct_index" in clientQ).toBe(false);
    expect("explanation" in clientQ).toBe(false);
    expect(clientQ.choices).toEqual(["3", "4", "5", "6"]);
  });
});
