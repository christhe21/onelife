import { streamResponse } from "@lovable.dev/ai-gateway";
import { IQ_SECTIONS, targetDifficultyForLevel, type IqSectionId } from "./iq-levels";

export interface GeneratedQuestion {
  prompt: string;
  choices: [string, string, string, string];
  correct_index: number;
  explanation: string;
  difficulty: number;
}

const QUESTION_BATCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["prompt", "choices", "correct_index", "explanation"],
        properties: {
          prompt: { type: "string" },
          choices: {
            type: "array",
            items: { type: "string" },
            minItems: 4,
            maxItems: 4,
          },
          correct_index: { type: "integer", minimum: 0, maximum: 3 },
          explanation: { type: "string" },
        },
      },
    },
  },
} as const;

const VERIFY_BATCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdicts"],
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "valid", "verified_correct_index"],
        properties: {
          index: { type: "integer", minimum: 0 },
          valid: { type: "boolean" },
          verified_correct_index: { type: "integer", minimum: 0, maximum: 3 },
        },
      },
    },
  },
} as const;

async function collectStructuredJson<T>(params: {
  instructions: string;
  input: string;
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<T> {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions: params.instructions,
    input: params.input,
    text: {
      format: {
        type: "json_schema",
        name: params.schemaName,
        schema: params.schema,
        strict: true,
      },
    },
  });

  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      text += event.delta;
    }
  }
  return JSON.parse(text) as T;
}

/**
 * Generates a batch of multiple-choice questions for a section and level,
 * then runs a second independent verification pass to discard any ambiguous or wrong items.
 */
export async function generateVerifiedIqQuestions(params: {
  section: IqSectionId;
  level: number;
  count: number;
  existingPrompts?: string[];
}): Promise<GeneratedQuestion[]> {
  const meta = IQ_SECTIONS.find((s) => s.id === params.section);
  const sectionName = meta?.name ?? params.section;
  const difficulty = targetDifficultyForLevel(params.level);
  const requestCount = Math.max(4, Math.min(12, params.count));

  const avoidList = (params.existingPrompts ?? []).slice(0, 20);
  const avoidText = avoidList.length
    ? `\nAvoid repeating or closely paraphrasing these existing questions:\n- ${avoidList.join("\n- ")}`
    : "";

  const generated = await collectStructuredJson<{
    questions: {
      prompt: string;
      choices: string[];
      correct_index: number;
      explanation: string;
    }[];
  }>({
    schemaName: "iq_question_batch",
    schema: QUESTION_BATCH_SCHEMA as unknown as Record<string, unknown>,
    instructions:
      "You write crystal-clear, culturally fair, globally accessible multiple-choice reasoning and knowledge questions. " +
      "Avoid region-specific slang or trivia. Every question must have exactly 4 distinct choices, exactly one unambiguously correct answer, " +
      "and a concise 1-2 sentence explanation. Match the requested difficulty gently — level 1 is very approachable, and difficulty rises very slowly with level.",
    input:
      `Write ${requestCount} unique multiple-choice questions for section "${sectionName}" (${meta?.description ?? ""}).\n` +
      `Player level: ${params.level} (target difficulty score: ${difficulty} on an open-ended gentle scale where 1 = basic, 5 = middle school, 12 = high school, 25 = university, 40+ = competition).` +
      avoidText,
  });

  const candidates = (generated.questions ?? []).filter(
    (q) =>
      typeof q.prompt === "string" &&
      q.prompt.trim().length >= 8 &&
      Array.isArray(q.choices) &&
      q.choices.length === 4 &&
      new Set(q.choices.map((c) => c.trim().toLowerCase())).size === 4 &&
      Number.isInteger(q.correct_index) &&
      q.correct_index >= 0 &&
      q.correct_index <= 3 &&
      typeof q.explanation === "string" &&
      q.explanation.trim().length >= 5,
  );

  if (candidates.length === 0) return [];

  // Second independent pass: solve each question from scratch and confirm the answer key matches.
  const reviewPayload = candidates.map((q, index) => ({
    index,
    prompt: q.prompt,
    choices: q.choices,
  }));

  const verification = await collectStructuredJson<{
    verdicts: { index: number; valid: boolean; verified_correct_index: number }[];
  }>({
    schemaName: "iq_question_verification",
    schema: VERIFY_BATCH_SCHEMA as unknown as Record<string, unknown>,
    instructions:
      "You are a strict exam verifier. Solve each multiple-choice question independently. " +
      "Mark valid=true ONLY if there is one unambiguous, factually and mathematically correct choice among the 4 options. " +
      "Return the 0-based index of the true answer as verified_correct_index.",
    input: JSON.stringify(reviewPayload),
  });

  const verdictMap = new Map(
    (verification.verdicts ?? []).map((v) => [v.index, v]),
  );

  const verified: GeneratedQuestion[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const q = candidates[i];
    const v = verdictMap.get(i);
    if (!q || !v || !v.valid || v.verified_correct_index !== q.correct_index) {
      continue;
    }
    verified.push({
      prompt: q.prompt.trim(),
      choices: [
        q.choices[0]!.trim(),
        q.choices[1]!.trim(),
        q.choices[2]!.trim(),
        q.choices[3]!.trim(),
      ],
      correct_index: q.correct_index,
      explanation: q.explanation.trim(),
      difficulty,
    });
  }

  return verified;
}