export type IqSectionId = "general" | "math" | "biology" | "chemistry" | "physics" | "economics" | "english";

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
  {
    id: "english",
    name: "English",
    shortName: "English",
    description: "Vocabulary, grammar, reading, analogies, and word building.",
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
 * Rises by just one difficulty step per ten levels, starting at 1, with no upper cap.
 */
export function targetDifficultyForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.max(1, 1 + Math.floor((safeLevel - 1) / 10));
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
  const passedRound = size === ROUND_SIZE && params.correctInRound >= ROUND_PASS_SCORE;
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
  reference?: string | null;
  topic?: string | null;
  chain_id?: string | null;
  chain_step?: number | null;
}

export interface ClientQuestion {
  id: string;
  section: IqSectionId;
  level: number;
  difficulty: number;
  prompt: string;
  choices: string[];
  source: "bank" | "ai";
  reference?: string;
  chainStep?: number;
  chainLength?: number;
}

/** Strips answer key and explanation so the client never receives them before submitting. */
export function toClientQuestion(
  row: RawQuestionRow,
  choiceOffset = 0,
  chainLength = 0,
): ClientQuestion {
  const choices = Array.isArray(row.choices) ? row.choices.slice(0, 4).map((c) => String(c)) : [];
  const extra: Partial<ClientQuestion> = {};
  if (row.reference) extra.reference = row.reference;
  if (row.chain_id && row.chain_step && chainLength > 1) {
    extra.chainStep = row.chain_step;
    extra.chainLength = chainLength;
  }
  return {
    ...extra,
    id: row.id,
    section: isIqSection(row.section) ? row.section : "general",
    level: row.level,
    difficulty: row.difficulty,
    prompt: row.prompt,
    choices: choices.map((_, i) => choices[(i + choiceOffset) % 4] ?? ""),
    source: row.source === "ai" ? "ai" : "bank",
  };
}

/** Convert an ISO 3166-1 alpha-2 country code (e.g. "KE") into a flag emoji. */
export function countryFlag(code: string): string {
  const clean = (code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return "🌍";
  const base = 0x1f1e6;
  return String.fromCodePoint(base + (clean.charCodeAt(0) - 65), base + (clean.charCodeAt(1) - 65));
}

const COUNTRY_CODES =
  "AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW";
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
export const COUNTRY_OPTIONS: { code: string; name: string }[] = [
  { code: "", name: "Prefer not to say" },
  ...COUNTRY_CODES.split(" ")
    .map((code) => ({ code, name: countryNames.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name)),
];

interface UnitQuestion {
  id: string;
  chain_id?: string | null;
  chain_step?: number | null;
}

/**
 * Picks ROUND_SIZE questions, keeping each connected chain together and in step order.
 * Unseen units come first; `random` decides order inside the seen/unseen groups.
 */
export function pickRoundQuestions<T extends UnitQuestion>(
  pool: T[],
  seenIds: Set<string>,
  random: () => number = Math.random,
  size = ROUND_SIZE,
): T[] {
  const units: T[][] = [];
  const chains = new Map<string, T[]>();
  for (const q of pool) {
    if (q.chain_id) {
      const list = chains.get(q.chain_id) ?? [];
      list.push(q);
      chains.set(q.chain_id, list);
    } else units.push([q]);
  }
  for (const list of chains.values()) {
    units.push([...list].sort((a, b) => (a.chain_step ?? 0) - (b.chain_step ?? 0)));
  }
  const ordered = units
    .map((u) => ({ u, seen: u.every((q) => seenIds.has(q.id)), tie: random() }))
    .sort((a, b) => Number(a.seen) - Number(b.seen) || a.tie - b.tie);
  const out: T[] = [];
  for (const { u } of ordered) {
    if (out.length + u.length <= size) out.push(...u);
    if (out.length === size) break;
  }
  // Fill any gap with single questions by dropping the last chain if needed.
  if (out.length < size) {
    const singles = ordered.filter(({ u }) => u.length === 1).map(({ u }) => u[0]!);
    for (const q of singles) {
      if (out.length >= size) break;
      if (!out.includes(q)) out.push(q);
    }
    while (out.length < size) {
      const lastChain = [...out].reverse().find((q) => q.chain_id)?.chain_id;
      const spare = singles.filter((q) => !out.includes(q));
      if (!lastChain || spare.length === 0) break;
      const kept = out.filter((q) => q.chain_id !== lastChain);
      out.length = 0;
      out.push(...kept, ...spare.slice(0, size - kept.length));
    }
  }
  return out;
}
