import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  AUTO_HIDE_REPORT_COUNT,
  IQ_SECTIONS,
  ROUND_SIZE,
  calculateQuestionPoints,
  evaluateRoundOutcome,
  isIqSection,
  toClientQuestion,
  type ClientQuestion,
  type IqSectionId,
} from "./iq-levels";

export interface IqPlayerProfile {
  displayName: string;
  country: string;
  showOnLeaderboard: boolean;
  totalPoints: number;
}

export interface IqSectionProgress {
  section: IqSectionId;
  level: number;
  consecutivePasses: number;
  roundsCompleted: number;
  totalCorrect: number;
  totalAnswered: number;
  points: number;
  avgTimeMs: number | null;
}

export interface IqDashboardData {
  player: IqPlayerProfile | null;
  sections: IqSectionProgress[];
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  country: string;
  points: number;
  isMe: boolean;
}

const sectionSchema = z.enum([
  "general",
  "math",
  "biology",
  "chemistry",
  "physics",
  "economics",
]);

export const getIqDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<IqDashboardData> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const [playerRes, progressRes, attemptsRes] = await Promise.all([
      supabaseAdmin
        .from("iq_players")
        .select("display_name, country, show_on_leaderboard, total_points")
        .eq("user_id", userId)
        .maybeSingle(),
      supabaseAdmin
        .from("iq_progress")
        .select("section, level, consecutive_passes, rounds_completed, total_correct, total_answered, points")
        .eq("user_id", userId),
      supabaseAdmin
        .from("iq_attempts")
        .select("section, time_spent_ms")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);

    const progressBySection = new Map(
      (progressRes.data ?? []).map((row) => [row.section, row]),
    );

    const timeTotals = new Map<string, { sum: number; count: number }>();
    for (const a of attemptsRes.data ?? []) {
      const cur = timeTotals.get(a.section) ?? { sum: 0, count: 0 };
      cur.sum += a.time_spent_ms;
      cur.count += 1;
      timeTotals.set(a.section, cur);
    }

    const sections: IqSectionProgress[] = IQ_SECTIONS.map((meta) => {
      const row = progressBySection.get(meta.id);
      const t = timeTotals.get(meta.id);
      return {
        section: meta.id,
        level: row?.level ?? 1,
        consecutivePasses: row?.consecutive_passes ?? 0,
        roundsCompleted: row?.rounds_completed ?? 0,
        totalCorrect: row?.total_correct ?? 0,
        totalAnswered: row?.total_answered ?? 0,
        points: row?.points ?? 0,
        avgTimeMs: t && t.count > 0 ? Math.round(t.sum / t.count) : null,
      };
    });

    const player: IqPlayerProfile | null = playerRes.data
      ? {
          displayName: playerRes.data.display_name,
          country: playerRes.data.country,
          showOnLeaderboard: playerRes.data.show_on_leaderboard,
          totalPoints: playerRes.data.total_points,
        }
      : null;

    return { player, sections };
  });

export const saveIqPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      displayName: z.string().trim().min(2).max(40),
      country: z.string().trim().max(2),
      showOnLeaderboard: z.boolean(),
    }),
  )
  .handler(async ({ data, context }): Promise<IqPlayerProfile> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;
    const country = /^[A-Za-z]{2}$/.test(data.country) ? data.country.toUpperCase() : "";

    const { data: existing } = await supabaseAdmin
      .from("iq_players")
      .select("total_points")
      .eq("user_id", userId)
      .maybeSingle();

    const totalPoints = existing?.total_points ?? 0;

    const { error } = await supabaseAdmin.from("iq_players").upsert(
      {
        user_id: userId,
        display_name: data.displayName,
        country,
        show_on_leaderboard: data.showOnLeaderboard,
        total_points: totalPoints,
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);

    return {
      displayName: data.displayName,
      country,
      showOnLeaderboard: data.showOnLeaderboard,
      totalPoints,
    };
  });

export const startIqRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ section: sectionSchema }))
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      section: IqSectionId;
      level: number;
      questions: ClientQuestion[];
      aiFallbackNotice?: string;
    }> => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const userId = context.userId;

      const { data: prog } = await supabaseAdmin
        .from("iq_progress")
        .select("level")
        .eq("user_id", userId)
        .eq("section", data.section)
        .maybeSingle();

      const level = prog?.level ?? 1;

      const [seenRes, levelQsRes] = await Promise.all([
        supabaseAdmin
          .from("iq_attempts")
          .select("question_id")
          .eq("user_id", userId)
          .eq("section", data.section)
          .order("created_at", { ascending: false })
          .limit(500),
        supabaseAdmin
          .from("iq_questions")
          .select("id, section, level, difficulty, prompt, choices, source")
          .eq("section", data.section)
          .eq("level", level)
          .eq("active", true)
          .order("difficulty", { ascending: true })
          .limit(60),
      ]);

      const seenIds = new Set((seenRes.data ?? []).map((r) => r.question_id));
      const allAtLevel = levelQsRes.data ?? [];
      let unseen = allAtLevel.filter((q) => !seenIds.has(q.id));
      let aiFallbackNotice: string | undefined;

      // If not enough unseen questions exist at this level, generate and AI-verify fresh ones.
      if (unseen.length < ROUND_SIZE) {
        const needed = ROUND_SIZE - unseen.length;
        try {
          const { generateVerifiedIqQuestions } = await import("./iq-ai.server");
          const generated = await generateVerifiedIqQuestions({
            section: data.section,
            level,
            count: Math.max(6, needed + 2),
            existingPrompts: allAtLevel.map((q) => q.prompt),
          });
          if (generated.length > 0) {
            const { data: inserted } = await supabaseAdmin
              .from("iq_questions")
              .insert(
                generated.map((g) => ({
                  section: data.section,
                  level,
                  difficulty: g.difficulty,
                  prompt: g.prompt,
                  choices: g.choices,
                  correct_index: g.correct_index,
                  explanation: g.explanation,
                  source: "ai",
                })),
              )
              .select("id, section, level, difficulty, prompt, choices, source");
            if (inserted?.length) {
              unseen = [...unseen, ...inserted];
            }
          }
        } catch (err) {
          console.error("AI question generation failed:", err);
          aiFallbackNotice =
            "Could not generate new AI questions right now, so this round uses review questions.";
        }
      }

      // Fill any remaining slots with active questions from this section if needed.
      let picked = unseen.slice(0, ROUND_SIZE);
      if (picked.length < ROUND_SIZE) {
        const pickedIds = new Set(picked.map((q) => q.id));
        const { data: extra } = await supabaseAdmin
          .from("iq_questions")
          .select("id, section, level, difficulty, prompt, choices, source")
          .eq("section", data.section)
          .eq("active", true)
          .order("level", { ascending: false })
          .limit(40);
        for (const q of extra ?? []) {
          if (picked.length >= ROUND_SIZE) break;
          if (!pickedIds.has(q.id)) {
            picked.push(q);
            pickedIds.add(q.id);
          }
        }
      }

      return {
        section: data.section,
        level,
        questions: picked.map(toClientQuestion),
        ...(aiFallbackNotice ? { aiFallbackNotice } : {}),
      };
    },
  );

export const submitIqAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      questionId: z.string().uuid(),
      choice: z.number().int().min(0).max(3),
      seenAt: z.string().datetime(),
      timeSpentMs: z.number().int().min(0).max(3_600_000),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { data: q, error: qErr } = await supabaseAdmin
      .from("iq_questions")
      .select("id, section, level, difficulty, correct_index, explanation")
      .eq("id", data.questionId)
      .single();

    if (qErr || !q) throw new Error("Question not found");

    const correct = data.choice === q.correct_index;
    const { points, flaggedTooFast } = calculateQuestionPoints({
      correct,
      difficulty: q.difficulty,
      timeSpentMs: data.timeSpentMs,
    });

    const { data: attempt, error: aErr } = await supabaseAdmin
      .from("iq_attempts")
      .insert({
        user_id: userId,
        question_id: q.id,
        section: q.section,
        level: q.level,
        seen_at: data.seenAt,
        answered_at: new Date().toISOString(),
        time_spent_ms: data.timeSpentMs,
        choice: data.choice,
        correct,
        points,
      })
      .select("id")
      .single();

    if (aErr || !attempt) throw new Error(aErr?.message ?? "Could not record attempt");

    // Update section progress
    const { data: existingProg } = await supabaseAdmin
      .from("iq_progress")
      .select("id, level, consecutive_passes, rounds_completed, total_correct, total_answered, points")
      .eq("user_id", userId)
      .eq("section", q.section)
      .maybeSingle();

    const nextSectionPoints = (existingProg?.points ?? 0) + points;
    const { error: pErr } = await supabaseAdmin.from("iq_progress").upsert(
      {
        user_id: userId,
        section: q.section,
        level: existingProg?.level ?? 1,
        consecutive_passes: existingProg?.consecutive_passes ?? 0,
        rounds_completed: existingProg?.rounds_completed ?? 0,
        total_correct: (existingProg?.total_correct ?? 0) + (correct ? 1 : 0),
        total_answered: (existingProg?.total_answered ?? 0) + 1,
        points: nextSectionPoints,
      },
      { onConflict: "user_id,section" },
    );
    if (pErr) throw new Error(pErr.message);

    // Update player total points
    const { data: existingPlayer } = await supabaseAdmin
      .from("iq_players")
      .select("display_name, country, show_on_leaderboard, total_points")
      .eq("user_id", userId)
      .maybeSingle();

    const nextTotalPoints = (existingPlayer?.total_points ?? 0) + points;
    if (existingPlayer) {
      await supabaseAdmin
        .from("iq_players")
        .update({ total_points: nextTotalPoints })
        .eq("user_id", userId);
    } else {
      await supabaseAdmin.from("iq_players").insert({
        user_id: userId,
        display_name: "Thinker",
        country: "",
        show_on_leaderboard: false,
        total_points: nextTotalPoints,
      });
    }

    return {
      attemptId: attempt.id,
      correct,
      correctIndex: q.correct_index,
      explanation: q.explanation,
      points,
      flaggedTooFast,
      sectionPoints: nextSectionPoints,
      totalPoints: nextTotalPoints,
    };
  });

export const finishIqRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      section: sectionSchema,
      attemptIds: z.array(z.string().uuid()).min(1).max(20),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const [{ data: attempts }, { data: prog }] = await Promise.all([
      supabaseAdmin
        .from("iq_attempts")
        .select("id, correct, points, time_spent_ms")
        .eq("user_id", userId)
        .eq("section", data.section)
        .in("id", data.attemptIds),
      supabaseAdmin
        .from("iq_progress")
        .select("level, consecutive_passes, rounds_completed, total_correct, total_answered, points")
        .eq("user_id", userId)
        .eq("section", data.section)
        .maybeSingle(),
    ]);

    const rows = attempts ?? [];
    const validCorrect = rows.filter((a) => a.correct && a.points > 0).length;
    const totalPointsInRound = rows.reduce((s, a) => s + a.points, 0);
    const avgTimeMs =
      rows.length > 0
        ? Math.round(rows.reduce((s, a) => s + a.time_spent_ms, 0) / rows.length)
        : 0;

    const currentLevel = prog?.level ?? 1;
    const outcome = evaluateRoundOutcome({
      currentLevel,
      consecutivePasses: prog?.consecutive_passes ?? 0,
      correctInRound: validCorrect,
      roundSize: rows.length,
    });

    await supabaseAdmin.from("iq_progress").upsert(
      {
        user_id: userId,
        section: data.section,
        level: outcome.nextLevel,
        consecutive_passes: outcome.nextConsecutivePasses,
        rounds_completed: (prog?.rounds_completed ?? 0) + 1,
        total_correct: prog?.total_correct ?? 0,
        total_answered: prog?.total_answered ?? 0,
        points: prog?.points ?? 0,
      },
      { onConflict: "user_id,section" },
    );

    return {
      correctCount: rows.filter((a) => a.correct).length,
      scoredCorrectCount: validCorrect,
      totalCount: rows.length,
      pointsEarned: totalPointsInRound,
      avgTimeMs,
      ...outcome,
    };
  });

export const reportIqQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      questionId: z.string().uuid(),
      reason: z.string().trim().max(300).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { error: insErr } = await supabaseAdmin.from("iq_question_reports").insert({
      user_id: userId,
      question_id: data.questionId,
      reason: data.reason ?? "",
    });

    if (insErr) {
      if (insErr.code === "23505") {
        return { reported: true, alreadyReported: true };
      }
      throw new Error(insErr.message);
    }

    const { count } = await supabaseAdmin
      .from("iq_question_reports")
      .select("id", { count: "exact", head: true })
      .eq("question_id", data.questionId);

    const reportCount = count ?? 1;
    await supabaseAdmin
      .from("iq_questions")
      .update({
        report_count: reportCount,
        active: reportCount < AUTO_HIDE_REPORT_COUNT,
      })
      .eq("id", data.questionId);

    return { reported: true, alreadyReported: false };
  });

export const getIqLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      section: z.union([z.literal("all"), sectionSchema]).default("all"),
      period: z.enum(["all", "week"]).default("all"),
    }),
  )
  .handler(async ({ data, context }): Promise<{ entries: LeaderboardEntry[] }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    if (data.period === "week") {
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      let q = supabaseAdmin
        .from("iq_attempts")
        .select("user_id, points")
        .gte("created_at", weekAgo)
        .gt("points", 0)
        .limit(5000);
      if (data.section !== "all" && isIqSection(data.section)) {
        q = q.eq("section", data.section);
      }
      const { data: attempts } = await q;
      const totals = new Map<string, number>();
      for (const a of attempts ?? []) {
        totals.set(a.user_id, (totals.get(a.user_id) ?? 0) + a.points);
      }
      const userIds = Array.from(totals.keys());
      if (userIds.length === 0) return { entries: [] };

      const { data: players } = await supabaseAdmin
        .from("iq_players")
        .select("user_id, display_name, country, show_on_leaderboard")
        .in("user_id", userIds)
        .eq("show_on_leaderboard", true);

      const sorted = (players ?? [])
        .map((p) => ({
          userId: p.user_id,
          displayName: p.display_name,
          country: p.country,
          points: totals.get(p.user_id) ?? 0,
        }))
        .sort((a, b) => b.points - a.points)
        .slice(0, 50);

      return {
        entries: sorted.map((row, idx) => ({
          rank: idx + 1,
          displayName: row.displayName,
          country: row.country,
          points: row.points,
          isMe: row.userId === userId,
        })),
      };
    }

    if (data.section === "all") {
      const { data: players } = await supabaseAdmin
        .from("iq_players")
        .select("user_id, display_name, country, total_points")
        .eq("show_on_leaderboard", true)
        .gt("total_points", 0)
        .order("total_points", { ascending: false })
        .limit(50);

      return {
        entries: (players ?? []).map((p, idx) => ({
          rank: idx + 1,
          displayName: p.display_name,
          country: p.country,
          points: p.total_points,
          isMe: p.user_id === userId,
        })),
      };
    }

    // Per-section all-time leaderboard
    const { data: rows } = await supabaseAdmin
      .from("iq_progress")
      .select("user_id, points")
      .eq("section", data.section)
      .gt("points", 0)
      .order("points", { ascending: false })
      .limit(100);

    const ids = (rows ?? []).map((r) => r.user_id);
    if (ids.length === 0) return { entries: [] };

    const { data: players } = await supabaseAdmin
      .from("iq_players")
      .select("user_id, display_name, country, show_on_leaderboard")
      .in("user_id", ids)
      .eq("show_on_leaderboard", true);

    const playerMap = new Map((players ?? []).map((p) => [p.user_id, p]));
    const entries: LeaderboardEntry[] = [];
    for (const r of rows ?? []) {
      const p = playerMap.get(r.user_id);
      if (!p) continue;
      entries.push({
        rank: entries.length + 1,
        displayName: p.display_name,
        country: p.country,
        points: r.points,
        isMe: r.user_id === userId,
      });
      if (entries.length >= 50) break;
    }

    return { entries };
  });