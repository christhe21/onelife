export type IqSectionId =
  | "general"
  | "math"
  | "biology"
  | "chemistry"
  | "physics"
  | "economics";

export interface IqSectionMeta {
  id: IqSectionId;
  name: string;
  shortName: string;
  description: string;
}

export const IQ_SECTIONS: IqSectionMeta[] = [
  {
    id: "general",
    name: "General IQ",
    shortName: "General IQ",
    description: "Patterns, logic, sequences, and everyday reasoning.",
  },
  {
    id: "math",
    name: "Math Ability",
    shortName: "Math",
    description: "Arithmetic, algebra, ratios, geometry, and problem solving.",
  },
  {
    id: "biology",
    name: "Science: Biology",
    shortName: "Biology",
    description: "Cells, human body, plants, ecology, and genetics.",
  },
  {
    id: "chemistry",
    name: "Science: Chemistry",
    shortName: "Chemistry",
    description: "Elements, reactions, states of matter, acids, and atoms.",
  },
  {
    id: "physics",
    name: "Science: Physics",
    shortName: "Physics",
    description: "Motion, forces, energy, electricity, light, and waves.",
  },
  {
    id: "economics",
    name: "Economics",
    shortName: "Economics",
    description: "Supply, demand, prices, trade, savings, and markets.",
  },
];

export const IQ_SECTION_IDS = new Set<string>(IQ_SECTIONS.map((s) => s.id));

export function isIqSection(value: string): value is IqSectionId {
  return IQ_SECTION_IDS.has(value);
}

/** Questions per practice round. */
export const ROUND_SIZE = 10;

/** Minimum correct answers out of ROUND_SIZE to count as a passing round. */
export const ROUND_PASS_SCORE = 8;

/** Consecutive passing rounds needed to advance one level. */
export const PASSES_TO_LEVEL_UP = 2;

/** Minimum plausible reading+answering time in ms; faster answers earn 0 points. */
export const MIN_HUMAN_TIME_MS = 1200;

/** Reports needed from distinct players before a question is automatically hidden. */
export const AUTO_HIDE_REPORT_COUNT = 3;

/**
 * Target difficulty rating for a given level.
 * Rises very slowly (about +1.5 difficulty per level, starting at 1) with no upper cap.
 */
export function targetDifficultyForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.max(1, Math.round(1 + (safeLevel - 1) * 1.5));
}

/**
 * Points awarded for a single answer.
 * - Wrong answers earn 0.
 * - Answers faster than MIN_HUMAN_TIME_MS earn 0 (anti-cheat).
 * - Correct answers earn base points scaling slowly with difficulty,
 *   plus a small capped speed bonus (max +5) so careful thinkers aren't punished.
 */
export function calculateQuestionPoints(params: {
  correct: boolean;
  difficulty: number;
  timeSpentMs: number;
}): { points: number; flaggedTooFast: boolean } {
  if (!params.correct) return { points: 0, flaggedTooFast: false };
  const timeMs = Math.max(0, Math.round(params.timeSpentMs));
  if (timeMs < MIN_HUMAN_TIME_MS) {
    return { points: 0, flaggedTooFast: true };
  }
  const diff = Math.max(1, Math.round(params.difficulty));
  const base = 10 + Math.min(40, Math.floor((diff - 1) * 2));
  // Small speed bonus capped at +5: full +5 under 12s, tapering smoothly to 0 at 45s.
  let speedBonus = 0;
  if (timeMs <= 12_000) {
    speedBonus = 5;
  } else if (timeMs < 45_000) {
    speedBonus = Math.round(((45_000 - timeMs) / 33_000) * 5);
  }
  return { points: base + speedBonus, flaggedTooFast: false };
}

/**
 * Advances level only after PASSES_TO_LEVEL_UP consecutive passing rounds.
 * Wrong answers never drop the player's level — they only reset the pass streak.
 */
export function evaluateRoundOutcome(params: {
  currentLevel: number;
  consecutivePasses: number;
  correctInRound: number;
  roundSize?: number;
}): {
  passedRound: boolean;
  leveledUp: boolean;
  nextLevel: number;
  nextConsecutivePasses: number;
} {
  const size = params.roundSize ?? ROUND_SIZE;
  const level = Math.max(1, Math.floor(params.currentLevel));
  const passedRound = params.correctInRound >= Math.min(ROUND_PASS_SCORE, size);
  if (!passedRound) {
    return {
      passedRound: false,
      leveledUp: false,
      nextLevel: level,
      nextConsecutivePasses: 0,
    };
  }
  const passes = Math.max(0, Math.floor(params.consecutivePasses)) + 1;
  if (passes >= PASSES_TO_LEVEL_UP) {
    return {
      passedRound: true,
      leveledUp: true,
      nextLevel: level + 1,
      nextConsecutivePasses: 0,
    };
  }
  return {
    passedRound: true,
    leveledUp: false,
    nextLevel: level,
    nextConsecutivePasses: passes,
  };
}

export interface RawQuestionRow {
  id: string;
  section: string;
  level: number;
  difficulty: number;
  prompt: string;
  choices: unknown;
  correct_index?: number;
  explanation?: string;
  source: string;
}

export interface ClientQuestion {
  id: string;
  section: IqSectionId;
  level: number;
  difficulty: number;
  prompt: string;
  choices: string[];
  source: "bank" | "ai";
}

/** Strips answer key and explanation so the client never receives them before submitting. */
export function toClientQuestion(row: RawQuestionRow): ClientQuestion {
  const choices = Array.isArray(row.choices)
    ? row.choices.slice(0, 4).map((c) => String(c))
    : [];
  return {
    id: row.id,
    section: isIqSection(row.section) ? row.section : "general",
    level: row.level,
    difficulty: row.difficulty,
    prompt: row.prompt,
    choices,
    source: row.source === "ai" ? "ai" : "bank",
  };
}

/** Convert an ISO 3166-1 alpha-2 country code (e.g. "KE") into a flag emoji. */
export function countryFlag(code: string): string {
  const clean = (code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return "🌍";
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + (clean.charCodeAt(0) - 65),
    base + (clean.charCodeAt(1) - 65),
  );
}

export const COUNTRY_OPTIONS: { code: string; name: string }[] = [
  { code: "", name: "Prefer not to say" },
  { code: "NG", name: "Nigeria" },
  { code: "KE", name: "Kenya" },
  { code: "GH", name: "Ghana" },
  { code: "ZA", name: "South Africa" },
  { code: "ET", name: "Ethiopia" },
  { code: "TZ", name: "Tanzania" },
  { code: "UG", name: "Uganda" },
  { code: "RW", name: "Rwanda" },
  { code: "EG", name: "Egypt" },
  { code: "MA", name: "Morocco" },
  { code: "SN", name: "Senegal" },
  { code: "CM", name: "Cameroon" },
  { code: "CI", name: "Côte d'Ivoire" },
  { code: "ZW", name: "Zimbabwe" },
  { code: "ZM", name: "Zambia" },
  { code: "IN", name: "India" },
  { code: "PK", name: "Pakistan" },
  { code: "BD", name: "Bangladesh" },
  { code: "PH", name: "Philippines" },
  { code: "ID", name: "Indonesia" },
  { code: "BR", name: "Brazil" },
  { code: "MX", name: "Mexico" },
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "JP", name: "Japan" },
  { code: "AU", name: "Australia" },
];