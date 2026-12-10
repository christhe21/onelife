import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  IQ_SECTIONS,
  ROUND_SIZE,
  pickRoundQuestions,
  toClientQuestion,
  type IqSectionId,
} from "./iq-levels";
import { CHECKED_BANK_TOP_LEVEL, checkedExtraQuestions } from "./iq-bank-extra";

const sectionSchema = z.enum(["general", "math", "biology", "chemistry", "physics", "economics", "english"]);
const answerSchema = z.object({
  attemptId: z.string(),
  correct: z.boolean(),
  correctIndex: z.number(),
  explanation: z.string(),
  points: z.number(),
  flaggedTooFast: z.boolean(),
  review: z.boolean().optional(),
});
const summarySchema = z.object({
  correctCount: z.number(),
  scoredCorrectCount: z.number(),
  totalCount: z.number(),
  pointsEarned: z.number(),
  avgTimeMs: z.number(),
  passedRound: z.boolean(),
  leveledUp: z.boolean(),
  nextLevel: z.number(),
  nextConsecutivePasses: z.number(),
});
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
  history: { section: string; level: number; date: string }[];
}
export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  country: string;
  points: number;
  isMe: boolean;
}

export const getIqDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<IqDashboardData> => {
    const [pr, sr, hr] = await Promise.all([
      context.supabase
        .from("iq_players")
        .select("display_name,country,show_on_leaderboard,total_points")
        .eq("user_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("iq_progress")
        .select(
          "section,level,consecutive_passes,rounds_completed,total_correct,total_answered,points,total_time_ms",
        )
        .eq("user_id", context.userId)
        .limit(6),
      context.supabase
        .from("iq_rounds")
        .select("section,level,finished_at")
        .eq("user_id", context.userId)
        .not("finished_at", "is", null)
        .order("finished_at", { ascending: false })
        .limit(30),
    ]);
    if (pr.error || sr.error || hr.error)
      throw new Error("Could not load Think progress. Please try again.");
    const p = pr.data;
    return {
      player: p
        ? {
            displayName: p.display_name,
            country: p.country,
            showOnLeaderboard: p.show_on_leaderboard,
            totalPoints: p.total_points,
          }
        : null,
      sections: IQ_SECTIONS.map((s) => {
        const r = sr.data?.find((x) => x.section === s.id);
        return {
          section: s.id,
          level: r?.level ?? 1,
          consecutivePasses: r?.consecutive_passes ?? 0,
          roundsCompleted: r?.rounds_completed ?? 0,
          totalCorrect: r?.total_correct ?? 0,
          totalAnswered: r?.total_answered ?? 0,
          points: r?.points ?? 0,
          avgTimeMs: r && r.total_answered ? Math.round(r.total_time_ms / r.total_answered) : null,
        };
      }),
      history: (hr.data ?? []).map((r) => ({
        section: r.section,
        level: r.level,
        date: r.finished_at ?? "",
      })),
    };
  });

export const saveIqPlayer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      displayName: z.string().trim().min(2).max(40),
      country: z.string().regex(/^([A-Za-z]{2})?$/),
      showOnLeaderboard: z.boolean(),
    }),
  )
  .handler(async ({ data, context }): Promise<IqPlayerProfile> => {
    // Only profile fields are privileged writes; never copy a client-supplied score.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const row = {
      display_name: data.displayName,
      country: data.country.toUpperCase(),
      show_on_leaderboard: data.showOnLeaderboard,
    };
    const { error: insErr } = await supabaseAdmin
      .from("iq_players")
      .upsert(
        { user_id: context.userId, ...row },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    if (insErr) throw new Error("Could not save Thinker profile.");
    const { data: p, error } = await supabaseAdmin
      .from("iq_players")
      .update(row)
      .eq("user_id", context.userId)
      .select("total_points")
      .single();
    if (error || !p) throw new Error("Could not save Thinker profile.");
    return {
      displayName: data.displayName,
      country: row.country,
      showOnLeaderboard: data.showOnLeaderboard,
      totalPoints: p.total_points,
    };
  });

export const startIqRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ section: sectionSchema }))
  .handler(async ({ data, context }) => {
    const { data: progress, error: progressErr } = await context.supabase
      .from("iq_progress")
      .select("level")
      .eq("user_id", context.userId)
      .eq("section", data.section)
      .maybeSingle();
    if (progressErr) throw new Error("Could not read your section level.");
    const level = progress?.level ?? 1;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: recent, error: recentErr } = await supabaseAdmin
      .from("iq_rounds")
      .select("id", { count: "exact" })
      .eq("user_id", context.userId)
      .gte("created_at", new Date(Date.now() - 60000).toISOString())
      .limit(5);
    if (recentErr) throw new Error("Could not start a round.");
    if ((recent?.length ?? 0) >= 5)
      throw new Error("Please wait a minute before starting another round.");
    // Checked English questions and intuition chains are created deterministically per level on first use.
    if (level <= CHECKED_BANK_TOP_LEVEL) {
      const { count, error: extraErr } = await supabaseAdmin
        .from("iq_questions")
        .select("id", { count: "exact", head: true })
        .eq("section", data.section)
        .eq("level", level)
        .not("chain_id", "is", null);
      if (extraErr) throw new Error("Could not load questions.");
      if ((count ?? 0) === 0) {
        const { error: seedErr } = await supabaseAdmin
          .from("iq_questions")
          .upsert(checkedExtraQuestions(data.section, level), {
            onConflict: "section,level,bank_variant",
            ignoreDuplicates: true,
          });
        if (seedErr) {
          console.error("Think checked bank seed failed", seedErr);
          throw new Error("Could not prepare questions.");
        }
      }
    }
    const { data: pool, error: poolErr } = await supabaseAdmin
      .from("iq_questions")
      .select("id,section,level,difficulty,prompt,choices,source,reference,chain_id,chain_step")
      .eq("section", data.section)
      .eq("level", level)
      .eq("active", true)
      .order("id")
      .limit(100);
    if (poolErr) throw new Error("Could not load questions.");
    let questions = pool ?? [];
    // A saved generation claim prevents concurrent requests or failures from repeatedly spending credits.
    if (questions.length < ROUND_SIZE && level > 1) {
      const { data: claimed, error: claimErr } = await supabaseAdmin.rpc("iq_claim_generation", {
        p_user: context.userId,
        p_section: data.section,
        p_level: level,
      });
      if (claimErr) throw new Error("Could not prepare questions.");
      if (claimed) {
        try {
          const { generateVerifiedIqQuestions } = await import("./iq-ai.server");
          const generated = await generateVerifiedIqQuestions({
            section: data.section,
            level,
            count: 12,
            existingPrompts: questions.map((q) => q.prompt),
          });
          if (generated.length < ROUND_SIZE)
            throw new Error("Not enough questions passed verification.");
          const { data: inserted, error } = await supabaseAdmin
            .from("iq_questions")
            .insert(generated.map((q) => ({ ...q, section: data.section, level, source: "ai" })))
            .select("id,section,level,difficulty,prompt,choices,source,reference,chain_id,chain_step");
          if (error) throw error;
          questions = [...questions, ...(inserted ?? [])];
          await supabaseAdmin
            .from("iq_generation_jobs")
            .update({ status: "completed" })
            .eq("section", data.section)
            .eq("level", level);
        } catch (error) {
          console.error("Think preparation failed", error);
          await supabaseAdmin
            .from("iq_generation_jobs")
            .update({ status: "failed" })
            .eq("section", data.section)
            .eq("level", level);
          throw new Error(
            "New questions could not be verified. Your progress is safe; please try a different section.",
          );
        }
      }
    }
    if (questions.length < ROUND_SIZE)
      throw new Error(
        "Questions for this level are still being prepared. Please try a different section.",
      );
    const { data: seen, error: seenErr } = await context.supabase
      .from("iq_attempts")
      .select("question_id")
      .eq("user_id", context.userId)
      .eq("section", data.section)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (seenErr) throw new Error("Could not read question history.");
    const seenIds = new Set((seen ?? []).map((x) => x.question_id));
    // Shuffle within new/review groups, preferring questions never answered before.
    const shuffled = pickRoundQuestions<(typeof questions)[number]>(questions, seenIds);
    if (shuffled.length < ROUND_SIZE) throw new Error("Could not build a full round.");
    const chainLengths = new Map<string, number>();
    for (const q of shuffled)
      if (q.chain_id) chainLengths.set(q.chain_id, (chainLengths.get(q.chain_id) ?? 0) + 1);
    const offsets: Record<string, number> = Object.fromEntries(
      shuffled.map((q) => [q.id, Math.floor(Math.random() * 4)]),
    );
    const { data: r, error: rErr } = await supabaseAdmin
      .from("iq_rounds")
      .insert({
        user_id: context.userId,
        section: data.section,
        level,
        question_ids: shuffled.map((q) => q.id),
        choice_offsets: offsets,
      })
      .select("id")
      .single();
    if (rErr || !r) throw new Error("Could not create a round.");
    return {
      roundId: r.id,
      section: data.section,
      level,
      questions: shuffled.map((q) =>
        toClientQuestion(q, offsets[q.id] ?? 0, q.chain_id ? (chainLengths.get(q.chain_id) ?? 0) : 0),
      ),
    };
  });

export const markIqQuestionSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ roundId: z.string().uuid(), questionId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: stamp, error } = await supabaseAdmin.rpc("iq_mark_seen", {
      p_user: context.userId,
      p_round: data.roundId,
      p_question: data.questionId,
    });
    if (error || !stamp) throw new Error("Could not start question timing. Please retry.");
    return { seenAt: stamp };
  });
export const submitIqAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      roundId: z.string().uuid(),
      questionId: z.string().uuid(),
      choice: z.number().int().min(0).max(3),
      timeSpentMs: z.number().int().min(0).max(3600000),
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("iq_submit_answer", {
      p_user: context.userId,
      p_round: data.roundId,
      p_question: data.questionId,
      p_choice: data.choice,
      p_active_ms: data.timeSpentMs,
    });
    if (error) throw new Error("Could not record this answer. Please retry this question.");
    return answerSchema.parse(result);
  });
export const finishIqRound = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ roundId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("iq_finish_round", {
      p_user: context.userId,
      p_round: data.roundId,
    });
    if (error) throw new Error("Complete all ten questions before finishing the round.");
    return summarySchema.parse(result);
  });
export const reportIqQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ questionId: z.string().uuid(), reason: z.string().trim().max(300).optional() }),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.rpc("iq_report", {
      p_user: context.userId,
      p_question: data.questionId,
      p_reason: data.reason ?? "",
    });
    if (error) throw new Error("Could not send report.");
    return { reported: true, alreadyReported: !created };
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
    const { data: rows, error } = await context.supabase.rpc("iq_leaderboard", {
      p_section: data.section,
      p_period: data.period,
    });
    if (error) throw new Error("Could not load worldwide rankings.");
    return {
      entries: (rows ?? []).map((r) => ({
        rank: Number(r.rank_position),
        displayName: r.display_name,
        country: r.country,
        points: Number(r.points),
        isMe: r.is_me,
      })),
    };
  });
