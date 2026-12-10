import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Clock, Flag, Sparkles, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  IQ_SECTIONS,
  PASSES_TO_LEVEL_UP,
  ROUND_PASS_SCORE,
  type ClientQuestion,
  type IqSectionId,
} from "@/lib/iq-levels";
import {
  finishIqRound,
  markIqQuestionSeen,
  reportIqQuestion,
  submitIqAnswer,
} from "@/lib/iq.functions";

interface Props {
  roundId: string;
  section: IqSectionId;
  level: number;
  questions: ClientQuestion[];
  aiFallbackNotice?: string;
  onExit: (refresh: boolean) => void;
  onPlayAgain: (section: IqSectionId) => void;
}

interface AnswerFeedback {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  points: number;
  flaggedTooFast: boolean;
  chosenIndex: number;
  review?: boolean;
}

interface RoundSummary {
  correctCount: number;
  scoredCorrectCount: number;
  totalCount: number;
  pointsEarned: number;
  avgTimeMs: number;
  passedRound: boolean;
  leveledUp: boolean;
  nextLevel: number;
  nextConsecutivePasses: number;
}

export function IqRound({
  roundId,
  section,
  level,
  questions,
  aiFallbackNotice,
  onExit,
  onPlayAgain,
}: Props) {
  const submitFn = useServerFn(submitIqAnswer);
  const markSeenFn = useServerFn(markIqQuestionSeen);
  const [timingReady, setTimingReady] = useState(false);
  const [timingError, setTimingError] = useState(false);
  const [timingRetry, setTimingRetry] = useState(0);
  const finishFn = useServerFn(finishIqRound);
  const reportFn = useServerFn(reportIqQuestion);

  const [index, setIndex] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [attemptIds, setAttemptIds] = useState<string[]>([]);
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [showTimer, setShowTimer] = useState(false);
  const [displaySec, setDisplaySec] = useState(0);

  // Per-question internal timing (pauses when tab is hidden)
  const activeMsRef = useRef<number>(0);
  const segmentStartRef = useRef<number | null>(null);

  const current = questions[index];
  const meta = IQ_SECTIONS.find((s) => s.id === section);

  useEffect(() => {
    let active = true;
    setTimingReady(false);
    setTimingError(false);
    activeMsRef.current = 0;
    segmentStartRef.current = null;
    setDisplaySec(0);
    if (current)
      markSeenFn({ data: { roundId, questionId: current.id } })
        .then(() => {
          if (!active) return;
          segmentStartRef.current = document.visibilityState === "hidden" ? null : Date.now();
          setTimingReady(true);
        })
        .catch(() => {
          if (active) setTimingError(true);
        });
    return () => {
      active = false;
    };
  }, [current?.id, roundId, markSeenFn, timingRetry]);

  useEffect(() => {
    if (feedback || summary || !timingReady) {
      if (segmentStartRef.current !== null) {
        activeMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = null;
      }
      return;
    }

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (segmentStartRef.current !== null) {
          activeMsRef.current += Date.now() - segmentStartRef.current;
          segmentStartRef.current = null;
        }
      } else if (segmentStartRef.current === null) {
        segmentStartRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    const id = window.setInterval(() => {
      const live =
        activeMsRef.current +
        (segmentStartRef.current !== null ? Date.now() - segmentStartRef.current : 0);
      setDisplaySec(Math.floor(live / 1000));
    }, 500);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(id);
    };
  }, [feedback, summary, timingReady]);

  const getElapsedMs = () => {
    const live =
      activeMsRef.current +
      (segmentStartRef.current !== null ? Date.now() - segmentStartRef.current : 0);
    return Math.max(0, Math.round(live));
  };

  const handleChoose = async (choice: number) => {
    if (!current || feedback || submitting || !timingReady) return;
    const elapsed = getElapsedMs();
    if (segmentStartRef.current !== null) {
      activeMsRef.current = elapsed;
      segmentStartRef.current = null;
    }
    setSubmitting(true);
    try {
      const res = await submitFn({
        data: {
          questionId: current.id,
          choice,
          roundId,
          timeSpentMs: elapsed,
        },
      });
      setAttemptIds((prev) => [...prev, res.attemptId]);
      setFeedback({
        correct: res.correct,
        correctIndex: res.correctIndex,
        explanation: res.explanation,
        points: res.points,
        flaggedTooFast: res.flaggedTooFast,
        chosenIndex: choice,
        review: res.review,
      });
    } catch (err) {
      segmentStartRef.current = document.visibilityState === "hidden" ? null : Date.now();
      toast.error(err instanceof Error ? err.message : "Could not submit answer");
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = async () => {
    if (index + 1 < questions.length) {
      setFeedback(null);
      setIndex((i) => i + 1);
      return;
    }
    setSubmitting(true);
    try {
      const res = await finishFn({ data: { roundId } });
      setSummary(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not finish round");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReport = async () => {
    if (!current || reportedIds.has(current.id)) return;
    try {
      const res = await reportFn({
        data: { questionId: current.id, reason: "Player flagged issue" },
      });
      setReportedIds((prev) => new Set(prev).add(current.id));
      toast.success(
        res.alreadyReported
          ? "You already reported this question."
          : "Question reported. Thank you for keeping the test fair.",
      );
    } catch {
      toast.error("Could not send report");
    }
  };

  if (summary) {
    return (
      <div className="mx-auto max-w-xl space-y-5 py-6">
        <div className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {meta?.name} · Level {level}
          </div>
          <h2 className="font-display text-2xl font-semibold">
            {summary.leveledUp
              ? `Level ${summary.nextLevel} unlocked!`
              : summary.passedRound
                ? "Strong round!"
                : "Round complete"}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">Correct</div>
            <div className="mt-1 font-display text-xl font-semibold">
              {summary.correctCount}/{summary.totalCount}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">Think points</div>
            <div className="mt-1 font-display text-xl font-semibold">+{summary.pointsEarned}</div>
          </div>
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">Avg. time</div>
            <div className="mt-1 font-display text-xl font-semibold">
              {(summary.avgTimeMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-sm text-muted-foreground">
          {summary.leveledUp ? (
            <span className="flex items-center gap-2 font-medium text-foreground">
              <Sparkles className="h-4 w-4 text-primary" />
              You passed {PASSES_TO_LEVEL_UP} rounds in a row and moved gently up to Level{" "}
              {summary.nextLevel}.
            </span>
          ) : summary.passedRound ? (
            <span>
              Pass {summary.nextConsecutivePasses} of {PASSES_TO_LEVEL_UP} for Level {level}. One
              more round of {ROUND_PASS_SCORE}+/{summary.totalCount} moves you to Level {level + 1}.
            </span>
          ) : (
            <span>
              You stay at Level {level} — wrong answers never drop your level. Score{" "}
              {ROUND_PASS_SCORE}/{summary.totalCount} twice in a row when you're ready to move up.
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onPlayAgain(section)}>Play another round</Button>
          <Button variant="outline" onClick={() => onExit(true)}>
            Back to sections
          </Button>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-card p-6 text-center space-y-3">
        <p className="text-sm text-muted-foreground">
          No questions available for this section right now.
        </p>
        <Button variant="outline" onClick={() => onExit(false)}>
          Back
        </Button>
      </div>
    );
  }

  const pct = Math.round(((index + (feedback ? 1 : 0)) / questions.length) * 100);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={() => onExit(attemptIds.length > 0)}>
          <ArrowLeft className="h-4 w-4" />
          Exit
        </Button>
        <div className="text-xs font-medium text-muted-foreground">
          {meta?.shortName} · Level {level} · Question {index + 1} of {questions.length}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowTimer((v) => !v)}
          className="text-xs text-muted-foreground"
        >
          <Clock className="h-3.5 w-3.5" />
          {showTimer ? `${displaySec}s` : "Timer"}
        </Button>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full bg-primary transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>

      {aiFallbackNotice && index === 0 && (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {aiFallbackNotice}
        </div>
      )}

      {!timingReady && !feedback ? (
        <div className="py-8 text-center text-sm text-muted-foreground" role="status">
          {timingError ? (
            <Button variant="outline" onClick={() => setTimingRetry((v) => v + 1)}>
              Retry question
            </Button>
          ) : (
            "Preparing question…"
          )}
        </div>
      ) : (
        <div className="space-y-5 py-5 sm:py-6">
          {current.chainStep && current.chainLength ? (
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Connected question · Step {current.chainStep} of {current.chainLength}
            </p>
          ) : null}
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-lg font-medium leading-snug sm:text-xl">
              {current.prompt}
            </h2>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {current.source === "ai" ? "AI-verified" : "Bank"}
            </span>
          </div>
          {current.reference ? (
            <p className="-mt-3 text-xs text-muted-foreground">Based on {current.reference}</p>
          ) : null}

          <div className="space-y-2.5">
            {current.choices.map((choice, idx) => {
              const letter = String.fromCharCode(65 + idx);
              const isCorrectChoice = feedback && idx === feedback.correctIndex;
              const isWrongChosen = feedback && idx === feedback.chosenIndex && !feedback.correct;
              return (
                <Button
                  variant="outline"
                  key={idx}
                  type="button"
                  disabled={Boolean(feedback) || submitting}
                  onClick={() => handleChoose(idx)}
                  className={cn(
                    "h-auto min-h-14 w-full justify-start gap-3 whitespace-normal px-4 py-3 text-left text-sm transition-colors",
                    !feedback && "border-border bg-background hover:bg-accent",
                    isCorrectChoice && "border-primary bg-primary/10 font-medium text-foreground",
                    isWrongChosen && "border-destructive bg-destructive/10 text-foreground",
                    feedback && !isCorrectChoice && !isWrongChosen && "border-border/60 opacity-60",
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-semibold">
                    {letter}
                  </span>
                  <span className="min-w-0 flex-1">{choice}</span>
                </Button>
              );
            })}
          </div>

          {feedback && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {feedback.correct ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                      <span>Correct{feedback.points > 0 ? ` · +${feedback.points} pts` : ""}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-destructive" />
                      <span>Not quite</span>
                    </>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleReport}
                  disabled={reportedIds.has(current.id)}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  <Flag className="h-3 w-3" />
                  {reportedIds.has(current.id) ? "Reported" : "Report question"}
                </Button>
              </div>
              {feedback.review && (
                <p className="text-xs text-muted-foreground">
                  Review question · points are awarded only on the first attempt.
                </p>
              )}
              {feedback.flaggedTooFast && (
                <p className="text-xs text-muted-foreground">
                  Answered faster than reading speed, so no points were awarded for this question.
                </p>
              )}
              <p className="text-sm leading-relaxed text-muted-foreground">
                {feedback.explanation}
              </p>
              <div className="pt-1">
                <Button onClick={handleNext} disabled={submitting}>
                  {index + 1 < questions.length ? "Next question" : "See round results"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
