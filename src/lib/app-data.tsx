import { MarketplaceGoalTemplate } from "./marketplace";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getFrierenVocabulary } from "./frieren";
import { celebrate } from "./celebrate";
import { nativeSaveFile } from "./native-bridge";
import { reconcilePoints, getOverallRank, type PointsState } from "./rank";
import {
  createDefaultSurvivalState,
  emptySurvivalDay,
  normalizeSurvivalState,
  type PreparednessItem,
  type SurvivalDay,
  type SurvivalPreferences,
  type SurvivalRule,
  type SurvivalState,
} from "./survival-data";
import {
  createDefaultBooksState,
  createDefaultPluginsState,
  normalizeBooksState,
  normalizePluginsState,
  type Book,
  type BooksState,
  type PluginsState,
  type ReadingSession,
} from "./plugins-data";
import { createDefaultJournalState, normalizeJournalState, upsertEntry, type JournalEntry, type JournalState } from "./journal-data";
import {
  normalizeRule,
  nextOccurrence,
  resolveRule,
  type RecurrenceRule,
} from "./recurrence";
import {
  createDefaultFocusState,
  goalIsFocused,
  normalizeFocusState,
  type FocusPillar,
  type FocusState,
} from "./focus";
import { createDefaultEditorState, normalizeEditorState, type EditorState } from "./editor-data";
export type { RecurrenceRule } from "./recurrence";


export interface Skill {
  id: string;
  label: string;
  color: string;
}

export const DEFAULT_SKILLS: Skill[] = [
  { id: "life", label: "Life", color: "#10b981" },
  { id: "technical", label: "Technical", color: "#3b82f6" },
  { id: "health", label: "Health", color: "#ef4444" },
  { id: "creative", label: "Creative", color: "#a855f7" },
  { id: "financial", label: "Financial", color: "#eab308" },
  { id: "social", label: "Social", color: "#ec4899" },
  { id: "career", label: "Career", color: "#6366f1" },
  { id: "learning", label: "Learning", color: "#14b8a6" },
  { id: "communication", label: "Communication", color: "#f59e0b" },
  { id: "critical-thinking", label: "Critical Thinking", color: "#6b7280" },
  { id: "adaptability", label: "Adaptability", color: "#8b5cf6" },
  { id: "music", label: "Music", color: "#ec4899" },
];

export const CORE_SKILLS = DEFAULT_SKILLS.map((s) => s.id);

export const SKILLS = DEFAULT_SKILLS;
export type SkillId = string;
export type Recurrence = "none" | "daily" | "weekly" | "monthly" | "yearly";

export type GoalStatus = "not_started" | "in_progress" | "completed";

export interface SubGoal {
  id: string;
  title: string;
  targetDate?: string;
  done: boolean;
  lastEmailReminderSent?: string;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  skill: SkillId;
  startDate: string;
  targetDate: string;
  status: GoalStatus;
  currentActivity?: string;
  subGoals: SubGoal[];
  manualProgress?: number;
  plannedHours?: number;
  spentHours?: number;
}

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
  hoursPerWeek?: number;
  endDate?: string;
  startDate?: string;
  plannedHours?: number;
  spentHours?: number;
  recurrence?: Recurrence;
  /** Advanced repeat rule; refines `recurrence` when present. */
  recurrenceRule?: RecurrenceRule;
  priority?: "low" | "medium" | "high";
  description?: string;
}

export interface Task {
  id: string;
  title: string;
  dueDate?: string;
  priority: "low" | "medium" | "high";
  done: boolean;
  subGoalId?: string;
  goalId?: string;
  subtasks: SubTask[];
  progress?: number;
  startDate?: string;
  endDate?: string;
  evidence?: string;
  plannedHours?: number;
  spentHours?: number;
  recurrence?: Recurrence;
  /** Advanced repeat rule; refines `recurrence` when present. */
  recurrenceRule?: RecurrenceRule;
}

export interface BucketItem {
  id: string;
  title: string;
  notes?: string;
  targetYear?: number;
  achieved: boolean;
}

export type TextScale = "sm" | "base" | "lg" | "xl";

export type ThemeMode = "light" | "dark" | "system";
export type ThemeColor = "sage" | "ocean" | "sunset" | "lavender" | "monochrome" | "frieren";

export interface Settings {
  profileImage?: string;
  starredSkillId?: string;
  birthYear?: number;
  userName?: string;
  onboardedAt?: string;
  textScale?: TextScale;
  themeMode?: ThemeMode;
  themeColor?: ThemeColor;
  notificationsEnabled?: boolean;
  reminderLeadMinutes?: number;
  frierenSfx?: boolean;
  email?: string;
  emailRemindersEnabled?: boolean;
  /** Preferred work window, minutes from midnight (defaults 540 = 09:00 / 1260 = 21:00). */
  workDayStart?: number;
  workDayEnd?: number;
  /** Snap granularity for auto-schedule + calendar drag, in minutes (15 | 30 | 60). */
  autoScheduleSnapMinutes?: number;
}

export const DEFAULT_WORK_START_MIN = 9 * 60;
export const DEFAULT_WORK_END_MIN = 21 * 60;
export const DEFAULT_SNAP_MIN = 15;

/** Resolves the effective work window + snap from settings, guarding bad values. */
export function workPrefs(s?: Settings) {
  const start = Number.isFinite(s?.workDayStart) ? Math.max(0, Math.min(23 * 60, s!.workDayStart!)) : DEFAULT_WORK_START_MIN;
  const endRaw = Number.isFinite(s?.workDayEnd) ? Math.max(0, Math.min(24 * 60, s!.workDayEnd!)) : DEFAULT_WORK_END_MIN;
  const end = endRaw > start + 30 ? endRaw : start + 30;
  const snapRaw = s?.autoScheduleSnapMinutes ?? DEFAULT_SNAP_MIN;
  const snap = [15, 30, 60].includes(snapRaw) ? snapRaw : DEFAULT_SNAP_MIN;
  return { dayStartMin: start, dayEndMin: end, snapMin: snap };
}

export interface AppData {
  goals: Goal[];
  tasks: Task[];
  bucketList: BucketItem[];
  skills?: Skill[];
  settings?: Settings;
  /** Lifetime points earned (see src/lib/rank.ts). */
  totalPoints?: number;
  /** Ledger of already-awarded item ids -> points, so nothing is counted twice. */
  awardedPoints?: Record<string, number>;
  /** Separate resilience protocol data; never participates in goals or points. */
  survival?: SurvivalState;
  /** Optional add-on modules the user switched on. */
  plugins?: PluginsState;
  /** Books plugin library. */
  books?: BooksState;
  /** Journal plugin entries. */
  journal?: JournalState;
  /** Three growth priorities for the current calendar month. Health is always active. */
  focus?: FocusState;
  /** Life Editor board layout and free drawings. */
  editor?: EditorState;
}


export const EXPORT_VERSION = 1;
const STORAGE_KEY = "life-manager:v1";

const uid = () => Math.random().toString(36).slice(2, 10);

/** Move a scheduled block to a new day (and optionally a new HH:MM), preserving duration. */
function shiftBlock(
  startIso: string | undefined,
  endIso: string | undefined,
  newYmd: string,
  newStartHM?: string,
): { startDate?: string; endDate?: string } {
  if (!startIso) return { startDate: startIso, endDate: endIso };
  const oldStart = new Date(startIso);
  const oldEnd = endIso ? new Date(endIso) : new Date(oldStart.getTime() + 60 * 60 * 1000);
  const durMs = Math.max(15 * 60 * 1000, oldEnd.getTime() - oldStart.getTime());
  const [y, m, d] = newYmd.split("-").map(Number);
  const next = new Date(oldStart);
  next.setFullYear(y, (m || 1) - 1, d || 1);
  if (newStartHM) {
    const [hh, mm] = newStartHM.split(":").map(Number);
    next.setHours(hh || 0, mm || 0, 0, 0);
  }
  const nextEnd = new Date(next.getTime() + durMs);
  return { startDate: next.toISOString(), endDate: endIso ? nextEnd.toISOString() : endIso };
}
const STATUSES: GoalStatus[] = ["not_started", "in_progress", "completed"];
const PRIORITIES: Task["priority"][] = ["low", "medium", "high"];

function downloadJSON(payload: unknown, filename: string) {
  const text = JSON.stringify(payload, null, 2);
  // Inside the Android shell, anchor-clicking a blob: URL does nothing —
  // route through the native "Save as" dialog instead.
  if (nativeSaveFile(filename, "application/json", text)) return;
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function nonNegNum(v: any): number | undefined {
  return typeof v === "number" && isFinite(v) && v >= 0 ? v : undefined;
}

function bumpDateString(
  iso?: string,
  rec?: Recurrence,
  rule?: RecurrenceRule,
): string | undefined {
  if (!iso) return iso;
  const effective = resolveRule({ recurrence: rec as any, recurrenceRule: rule });
  if (!effective) return iso;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  if (rule) {
    const next = nextOccurrence(effective, d, d);
    return next ? next.toISOString().slice(0, 10) : iso;
  }
  const rec2 = effective.freq;
  if (rec2 === "daily") d.setDate(d.getDate() + 1);
  else if (rec2 === "weekly") d.setDate(d.getDate() + 7);
  else if (rec2 === "monthly") d.setMonth(d.getMonth() + 1);
  else d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
function hoursBetween(startISO?: string, endISO?: string): number {
  if (!startISO || !endISO) return 0;
  const s = new Date(startISO).getTime();
  const e = new Date(endISO).getTime();
  if (!isFinite(s) || !isFinite(e) || e <= s) return 0;
  return (e - s) / 3_600_000;
}

// ---------------------------------------------------------------------------
// autoScheduleTasks: pure helper. Distributes tasks/subtasks into free 09:00–21:00
// slots between `goalStart` and `goalEnd`, never overlapping `existingBlocks`.
//
// Rules (mirrors test expectations):
//  - If a task has subtasks → only schedule the subtasks (parent stays blank;
//    `toggleSubtask` auto-completes the parent when all subs are done).
//  - If a task has no subtasks and plannedHours <= 3 → schedule the task itself.
//  - If a task has no subtasks and plannedHours > 3 → split into ~2h sessions
//    across consecutive days, materialised as new subtasks; parent stays blank.
//  - Subtasks always have startDate/endDate on the same calendar day.
// ---------------------------------------------------------------------------
const SESSION_HOURS = 2;
const DAY_START_MIN = 9 * 60;
const DAY_END_MIN = 21 * 60;

export interface AutoScheduleOptions {
  /** Start of the preferred work window, minutes from midnight. */
  dayStartMin?: number;
  /** End of the preferred work window, minutes from midnight. */
  dayEndMin?: number;
  /** Scan/snap granularity in minutes. */
  stepMin?: number;
}

export function autoScheduleTasks(
  tasks: Task[],
  goalStart: string,
  goalEnd: string,
  existingBlocks: Array<{ startDate?: string; endDate?: string }>,
  now: Date = new Date(),
  opts: AutoScheduleOptions = {},
): Task[] {
  const winStart = opts.dayStartMin ?? DAY_START_MIN;
  const winEnd = opts.dayEndMin ?? DAY_END_MIN;
  const step = opts.stepMin && opts.stepMin > 0 ? opts.stepMin : 30;
  const busy: Array<[number, number]> = [];
  for (const b of existingBlocks) {
    if (b.startDate && b.endDate) {
      const s = new Date(b.startDate).getTime();
      const e = new Date(b.endDate).getTime();
      if (isFinite(s) && isFinite(e) && e > s) busy.push([s, e]);
    }
  }

  const startBound = new Date(`${goalStart}T00:00:00`);
  const endBound = new Date(`${goalEnd}T23:59:59`);
  const today0 = new Date(now);
  today0.setHours(0, 0, 0, 0);
  const cursor = new Date(Math.max(today0.getTime(), startBound.getTime()));

  function findSlot(durationH: number, fromDay: Date): { s: Date; e: Date } | null {
    const ms = Math.max(0.25, durationH) * 3_600_000;
    const day = new Date(fromDay);
    day.setHours(0, 0, 0, 0);
    for (let i = 0; i < 365; i++) {
      if (day.getTime() > endBound.getTime()) return null;
      for (let mins = winStart; mins + durationH * 60 <= winEnd; mins += step) {
        const s = new Date(day);
        s.setHours(0, mins, 0, 0);
        if (s.getTime() < now.getTime() && day.toDateString() === now.toDateString()) continue;
        const e = new Date(s.getTime() + ms);
        const overlap = busy.some(([bs, be]) => s.getTime() < be && e.getTime() > bs);
        if (!overlap) {
          busy.push([s.getTime(), e.getTime()]);
          return { s, e };
        }
      }
      day.setDate(day.getDate() + 1);
    }
    return null;
  }

  return tasks.map((t) => {
    const hasSubs = t.subtasks.length > 0;

    if (hasSubs) {
      const newSubs = t.subtasks.map((s) => {
        if (s.startDate && s.endDate) return s;
        const total = s.plannedHours ?? SESSION_HOURS;
        const dur = Math.min(3, Math.max(0.5, total));
        const slot = findSlot(dur, cursor);
        if (!slot) return s;
        return { ...s, startDate: slot.s.toISOString(), endDate: slot.e.toISOString() };
      });
      return { ...t, subtasks: newSubs };
    }

    // No existing subtasks.
    if (t.startDate && t.endDate) return t;
    const total = t.plannedHours ?? SESSION_HOURS;

    if (total <= 3) {
      const slot = findSlot(total, cursor);
      if (!slot) return t;
      return { ...t, startDate: slot.s.toISOString(), endDate: slot.e.toISOString() };
    }

    // Split into ~2h sessions across consecutive days.
    let remaining = total;
    const sessions: Array<{ s: Date; e: Date }> = [];
    let from = new Date(cursor);
    while (remaining > 0.001) {
      const dur = Math.min(SESSION_HOURS, remaining);
      const slot = findSlot(dur, from);
      if (!slot) break;
      sessions.push(slot);
      remaining -= dur;
      from = new Date(slot.s);
      from.setDate(from.getDate() + 1);
      from.setHours(0, 0, 0, 0);
    }
    if (sessions.length === 0) return t;
    const subs: SubTask[] = sessions.map((sl, i) => ({
      id: uid(),
      title: `${t.title} — session ${i + 1}/${sessions.length}`,
      done: false,
      startDate: sl.s.toISOString(),
      endDate: sl.e.toISOString(),
      plannedHours: (sl.e.getTime() - sl.s.getTime()) / 3_600_000,
    }));
    return { ...t, subtasks: subs };
  });
}

/** A single block that auto-scheduling proposes (or has just created). */
export interface ProposedBlock {
  taskId: string;
  subtaskId?: string;
  title: string;
  context?: string;
  start: string;
  end: string;
}

export interface AutoScheduleResult {
  blocks: ProposedBlock[];
  firstStart?: string;
  lastEnd?: string;
  blockedReason?: string;
}

export function emptyAutoScheduleResult(): AutoScheduleResult {
  return { blocks: [] };
}

export function summarizeBlocks(blocks: ProposedBlock[]): AutoScheduleResult {
  const sorted = [...blocks].sort((a, b) => a.start.localeCompare(b.start));
  return {
    blocks: sorted,
    firstStart: sorted[0]?.start,
    lastEnd: sorted.reduce<string | undefined>(
      (acc, b) => (!acc || b.end > acc ? b.end : acc),
      undefined,
    ),
  };
}

/** Diffs two task lists and reports the scheduled blocks that are new in `after`. */
export function diffScheduledBlocks(
  before: Task[],
  after: Task[],
  context?: string,
): AutoScheduleResult {
  const prev = new Map(before.map((t) => [t.id, t]));
  const blocks: ProposedBlock[] = [];
  for (const t of after) {
    const old = prev.get(t.id);
    if (t.startDate && t.endDate && !(old?.startDate && old?.endDate)) {
      blocks.push({ taskId: t.id, title: t.title, context, start: t.startDate, end: t.endDate });
    }
    const oldSubs = new Map((old?.subtasks ?? []).map((s) => [s.id, s]));
    for (const s of t.subtasks) {
      const os = oldSubs.get(s.id);
      if (s.startDate && s.endDate && !(os?.startDate && os?.endDate)) {
        blocks.push({
          taskId: t.id,
          subtaskId: s.id,
          title: s.title,
          context: context ?? t.title,
          start: s.startDate,
          end: s.endDate,
        });
      }
    }
  }
  return summarizeBlocks(blocks);
}


function normalizeSubTask(raw: any): SubTask {
  return {
    id: typeof raw?.id === "string" ? raw.id : uid(),
    title: String(raw?.title ?? "Untitled subtask"),
    done: Boolean(raw?.done),
    hoursPerWeek: nonNegNum(raw?.hoursPerWeek),
    startDate: typeof raw?.startDate === "string" ? raw.startDate : undefined,
    endDate: typeof raw?.endDate === "string" ? raw.endDate : undefined,
    plannedHours: nonNegNum(raw?.plannedHours),
    spentHours: nonNegNum(raw?.spentHours),
    recurrence: ["none", "daily", "weekly", "monthly", "yearly"].includes(raw?.recurrence)
      ? raw.recurrence
      : "none",
    recurrenceRule: normalizeRule(raw?.recurrenceRule),
    priority: PRIORITIES.includes(raw?.priority) ? raw.priority : undefined,
    description: typeof raw?.description === "string" ? raw.description : undefined,
  };
}

function normalizeGoal(raw: any): Goal {
  const skill: SkillId = typeof raw?.skill === "string" && raw.skill.trim() ? raw.skill : "life";
  const status: GoalStatus = STATUSES.includes(raw?.status) ? raw.status : "not_started";
  const today = new Date().toISOString().slice(0, 10);
  const subGoals: SubGoal[] = Array.isArray(raw?.subGoals)
    ? raw.subGoals.map((s: any) => ({
        id: typeof s?.id === "string" ? s.id : uid(),
        title: String(s?.title ?? "Untitled milestone"),
        targetDate: typeof s?.targetDate === "string" ? s.targetDate : undefined,
        done: Boolean(s?.done),
        lastEmailReminderSent:
          typeof s?.lastEmailReminderSent === "string" ? s.lastEmailReminderSent : undefined,
      }))
    : [];
  return {
    id: typeof raw?.id === "string" ? raw.id : uid(),
    title: String(raw?.title ?? "Untitled goal"),
    description: typeof raw?.description === "string" ? raw.description : undefined,
    skill,
    startDate: typeof raw?.startDate === "string" ? raw.startDate : today,
    targetDate: typeof raw?.targetDate === "string" ? raw.targetDate : today,
    status,
    currentActivity: typeof raw?.currentActivity === "string" ? raw.currentActivity : undefined,
    subGoals,
    manualProgress:
      typeof raw?.manualProgress === "number"
        ? Math.max(0, Math.min(100, raw.manualProgress))
        : undefined,
    plannedHours: nonNegNum(raw?.plannedHours),
    spentHours: nonNegNum(raw?.spentHours),
  };
}

function normalizeTask(raw: any): Task {
  const clamp = (n: any) =>
    typeof n === "number" && isFinite(n) ? Math.max(0, Math.min(100, n)) : undefined;
  return {
    id: typeof raw?.id === "string" ? raw.id : uid(),
    title: String(raw?.title ?? "Untitled task"),
    dueDate: typeof raw?.dueDate === "string" ? raw.dueDate : undefined,
    priority: PRIORITIES.includes(raw?.priority) ? raw.priority : "medium",
    done: Boolean(raw?.done),
    subGoalId: typeof raw?.subGoalId === "string" ? raw.subGoalId : undefined,
    goalId: typeof raw?.goalId === "string" ? raw.goalId : undefined,
    subtasks: Array.isArray(raw?.subtasks) ? raw.subtasks.map(normalizeSubTask) : [],
    progress: clamp(raw?.progress),
    startDate: typeof raw?.startDate === "string" ? raw.startDate : undefined,
    endDate: typeof raw?.endDate === "string" ? raw.endDate : undefined,
    evidence: typeof raw?.evidence === "string" ? raw.evidence : undefined,
    plannedHours: nonNegNum(raw?.plannedHours),
    spentHours: nonNegNum(raw?.spentHours),
    recurrence: ["none", "daily", "weekly", "monthly", "yearly"].includes(raw?.recurrence)
      ? raw.recurrence
      : "none",
    recurrenceRule: normalizeRule(raw?.recurrenceRule),
  };
}

function normalizeBucket(raw: any): BucketItem {
  return {
    id: typeof raw?.id === "string" ? raw.id : uid(),
    title: String(raw?.title ?? "Untitled"),
    notes: typeof raw?.notes === "string" ? raw.notes : undefined,
    targetYear: typeof raw?.targetYear === "number" ? raw.targetYear : undefined,
    achieved: Boolean(raw?.achieved),
  };
}

function normalizeAppData(raw: any): AppData {
  if (!raw || typeof raw !== "object") throw new Error("File is not a JSON object");
  const issues: string[] = [];
  if (raw.goals != null && !Array.isArray(raw.goals)) issues.push("`goals` must be an array");
  if (raw.tasks != null && !Array.isArray(raw.tasks)) issues.push("`tasks` must be an array");
  if (raw.bucketList != null && !Array.isArray(raw.bucketList))
    issues.push("`bucketList` must be an array");
  if (issues.length) throw new Error(issues.join("; "));

  const skills: Skill[] | undefined =
    Array.isArray(raw.skills) && raw.skills.length
      ? raw.skills
          .filter((s: any) => s && typeof s.id === "string" && typeof s.label === "string")
          .map((s: any) => ({
            id: s.id,
            label: s.label,
            color: typeof s.color === "string" ? s.color : "#10b981",
          }))
      : undefined;

  const settings: Settings | undefined =
    raw.settings && typeof raw.settings === "object"
      ? {
          profileImage:
            typeof raw.settings.profileImage === "string" ? raw.settings.profileImage : undefined,
          starredSkillId:
            typeof raw.settings.starredSkillId === "string"
              ? raw.settings.starredSkillId
              : undefined,
          birthYear:
            typeof raw.settings.birthYear === "number" ? raw.settings.birthYear : undefined,
          userName: typeof raw.settings.userName === "string" ? raw.settings.userName : undefined,
          onboardedAt:
            typeof raw.settings.onboardedAt === "string" ? raw.settings.onboardedAt : undefined,
          textScale: ["sm", "base", "lg", "xl"].includes(raw.settings.textScale)
            ? raw.settings.textScale
            : undefined,
          notificationsEnabled:
            typeof raw.settings.notificationsEnabled === "boolean"
              ? raw.settings.notificationsEnabled
              : undefined,
          reminderLeadMinutes:
            typeof raw.settings.reminderLeadMinutes === "number"
              ? raw.settings.reminderLeadMinutes
              : undefined,
          email: typeof raw.settings.email === "string" ? raw.settings.email : undefined,
          emailRemindersEnabled:
            typeof raw.settings.emailRemindersEnabled === "boolean"
              ? raw.settings.emailRemindersEnabled
              : undefined,
        }
      : undefined;

  return {
    goals: Array.isArray(raw.goals) ? raw.goals.map(normalizeGoal) : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTask) : [],
    bucketList: Array.isArray(raw.bucketList) ? raw.bucketList.map(normalizeBucket) : [],
    skills,
    settings,
    totalPoints: typeof raw.totalPoints === "number" && raw.totalPoints >= 0 ? raw.totalPoints : 0,
    awardedPoints:
      raw.awardedPoints && typeof raw.awardedPoints === "object" && !Array.isArray(raw.awardedPoints)
        ? (Object.fromEntries(
            Object.entries(raw.awardedPoints).filter(([, v]) => typeof v === "number"),
          ) as Record<string, number>)
        : {},
    survival: normalizeSurvivalState(raw.survival),
    plugins: normalizePluginsState(raw.plugins),
    books: normalizeBooksState(raw.books),
    journal: normalizeJournalState(raw.journal),
    focus: normalizeFocusState(raw.focus),
    editor: normalizeEditorState(raw.editor),
  };

}

const AI_SYSTEM_PROMPT = `You are a thoughtful life-planning coach. Interview the user about who they are, what they care about, the seasons of life they are in, and what they want the next 1–12 months to look like. Then output a single JSON document (no markdown, no commentary) that matches the schema below EXACTLY. Every field listed is supported by the app; unknown fields are ignored.

HIERARCHY (strict): Skill → Goal → SubGoal (a.k.a. milestone) → Task → SubTask.
- Every Task MUST link to its parent via either subGoalId (preferred — milestone under a goal) OR goalId (only for "daily/standing" tasks that belong to a goal but not to a specific milestone, e.g. "Daily meditation" under goal "Mindfulness").
- A Task with recurrence !== "none" is a daily/standing task: prefer goalId over subGoalId, and do NOT give it subtasks.
- SubTasks inherit context from their parent Task. A SubTask MUST have startDate and endDate on the SAME calendar day if scheduled.
- SubGoal targetDate MUST fall within its parent Goal's [startDate, targetDate] window.
- Task/SubTask startDate/endDate MUST fall within the related Goal window if linked.

DATES & TIMES:
- "YYYY-MM-DD" for calendar-only dates (dueDate, targetDate, startDate on goals, subGoal.targetDate, bucket year via targetYear).
- "YYYY-MM-DDTHH:mm:ss" (local, 24h) for scheduled calendar blocks (task/subtask startDate & endDate).
- onboardedAt is a full ISO instant: "YYYY-MM-DDTHH:mm:ss.sssZ".

HOURS:
- plannedHours = total effort estimate for that item.
- spentHours = accumulated time logged (auto-updated when scheduled blocks complete; you may seed it for prior progress).
- hoursPerWeek on a subtask describes recurring weekly cadence and does NOT replace startDate/endDate.

PROGRESS & STATE:
- Goal.manualProgress (0–100) overrides computed progress when set.
- Task.progress (0–100) records prior partial completion; Task.evidence is a freeform note (links, what's done so far).
- done flags reflect completion. A Task with subtasks is considered done when all its subtasks are done.

SCHEMA (TypeScript-ish, all fields optional unless marked REQUIRED):
{
  "version": 1,                                        // REQUIRED, currently 1
  "exportedAt": "YYYY-MM-DDTHH:mm:ss.sssZ",            // ISO instant the file was produced
  "skills":   [Skill],                                 // user's skill palette (custom colors allowed)
  "settings": Settings,                                // profile + preferences
  "goals":    [Goal],                                  // top-level objectives
  "tasks":    [Task],                                  // actionable work linked to goals/milestones
  "bucketList":[BucketItem]                            // long-horizon wishes (no scheduling)
}

Skill       = { id: string, label: string, color: "#RRGGBB" }
Settings    = {
  profileImage?: string,
  starredSkillId?: string,
  birthYear?: number,                                  // for life-timeline / age math
  userName?: string,
  onboardedAt?: string,                                // ISO instant first onboarded
  textScale?: "sm"|"base"|"lg"|"xl",
  themeMode?: "light"|"dark"|"system",
  themeColor?: "sage"|"ocean"|"sunset"|"lavender"|"monochrome"|"frieren",
  notificationsEnabled?: boolean,
  reminderLeadMinutes?: number,                        // minutes before event to remind
  frierenSfx?: boolean                                 // sound effects when frieren theme is on
}
Goal = {
  id: string, title: string, description?: string,
  skill: SkillId,                                      // id from skills[] or a default ("life","technical","health","creative","financial","social","career","learning")
  startDate: "YYYY-MM-DD", targetDate: "YYYY-MM-DD",   // REQUIRED window
  status: "not_started"|"in_progress"|"completed",
  currentActivity?: string,                            // 1-line "what I'm doing right now"
  manualProgress?: 0..100,
  plannedHours?: number, spentHours?: number,
  subGoals: [ SubGoal ]                                // milestones (REQUIRED array; may be empty but prefer 1+)
}
SubGoal = { id: string, title: string, targetDate?: "YYYY-MM-DD", done: boolean }
Task = {
  id: string, title: string,
  dueDate?: "YYYY-MM-DD",                              // soft deadline
  priority: "low"|"medium"|"high",                     // REQUIRED
  done: boolean,                                       // REQUIRED
  subGoalId?: string,                                  // link to milestone (preferred for one-off work)
  goalId?: string,                                     // link directly to goal (use for daily/standing tasks)
  progress?: 0..100, evidence?: string,
  startDate?: "YYYY-MM-DDTHH:mm:ss", endDate?: "YYYY-MM-DDTHH:mm:ss",
  plannedHours?: number, spentHours?: number,
  recurrence?: "none"|"daily"|"weekly"|"monthly"|"yearly",
  subtasks: [ SubTask ]                                // REQUIRED array; [] if none. Empty when recurrence !== "none".
}
SubTask = {
  id: string, title: string, done: boolean,
  description?: string,
  priority?: "low"|"medium"|"high",
  hoursPerWeek?: number,                               // weekly cadence; not a substitute for dates
  startDate?: "YYYY-MM-DDTHH:mm:ss", endDate?: "YYYY-MM-DDTHH:mm:ss",  // same calendar day
  plannedHours?: number, spentHours?: number,
  recurrence?: "none"|"daily"|"weekly"|"monthly"|"yearly"
}
BucketItem = { id: string, title: string, notes?: string, targetYear?: number, achieved: boolean }

VALIDATION CHECKLIST BEFORE EMITTING:
1. Every goal has subGoals: [] (may be empty) and a valid [startDate, targetDate].
2. Every task links via subGoalId OR goalId (never neither when goals exist) and has subtasks: [].
3. Recurring tasks: subtasks=[], prefer goalId.
4. All datetimes obey their format; subtask block stays within one day.
5. SubGoal targetDate ⊆ parent goal window; task/subtask dates ⊆ linked goal window.
6. Output ONLY the raw JSON object. No prose, no code fences.`;

export const TEMPLATE_PAYLOAD = {
  version: 1,
  exportedAt: "2026-01-01T00:00:00.000Z",
  _ai: {
    purpose:
      "Hand this file to an LLM. Paste the systemPrompt as the system message, describe yourself, and import the JSON the model returns.",
    instructions: "Copy systemPrompt into an LLM, get JSON back, import it.",
    systemPrompt: AI_SYSTEM_PROMPT,
  },
  _schema: {
    description:
      "Field-level reference. Every section in this template ships a sample value plus the matching description here so a human or model can introspect the format without reading source.",
    version: "Schema version. Currently 1. Required.",
    exportedAt: "ISO instant when the file was produced. Informational.",
    skills: {
      description:
        "User-defined skill palette. Goals reference a skill via Goal.skill = Skill.id. Default ids: life, technical, health, creative, financial, social, career, learning.",
      fields: { id: "string", label: "string", color: "#RRGGBB hex" },
    },
    settings: {
      description: "User profile and app preferences. All fields optional.",
      fields: {
        profileImage: "base64 image string",
        starredSkillId: "skill id for 3x multiplier",
        birthYear: "number — used for life-timeline calculations",
        userName: "display name",
        onboardedAt: "ISO instant the user first finished onboarding",
        textScale: "sm | base | lg | xl",
        themeMode: "light | dark | system",
        themeColor: "sage | ocean | sunset | lavender | monochrome | frieren",
        notificationsEnabled: "boolean",
        reminderLeadMinutes: "minutes before an event to fire a reminder",
        frierenSfx: "boolean — chimes/confetti while frieren theme active",
      },
    },
    goal: {
      description:
        "Top-level objective. Owns milestones (subGoals). Tasks may link to it directly (daily/standing) or via a subGoal (preferred).",
      fields: {
        id: "string",
        title: "string",
        description: "longform purpose / why",
        skill: "SkillId — must match a Skill.id",
        startDate: "YYYY-MM-DD (required window start)",
        targetDate: "YYYY-MM-DD (required window end)",
        status: "not_started | in_progress | completed",
        currentActivity: "one-line 'what I'm doing now'",
        manualProgress: "0–100 override of computed progress",
        plannedHours: "total effort estimate",
        spentHours: "accumulated hours logged",
        subGoals: "milestone array; each targetDate within goal window",
      },
    },
    subGoal: {
      description: "Milestone under a goal. Tasks link via subGoalId.",
      fields: {
        id: "string",
        title: "string",
        targetDate: "YYYY-MM-DD — within parent goal window",
        done: "boolean",
      },
    },
    task: {
      description:
        "Actionable item. Must link via subGoalId (milestone) OR goalId (for recurring/daily). Empty subtasks=[] when recurrence !== 'none'.",
      fields: {
        id: "string",
        title: "string",
        dueDate: "YYYY-MM-DD soft deadline",
        priority: "low | medium | high (required)",
        done: "boolean (required)",
        subGoalId: "milestone id (preferred for one-off work)",
        goalId: "goal id (use for daily/standing tasks)",
        progress: "0–100 prior progress",
        evidence: "freeform notes / links",
        startDate: "YYYY-MM-DDTHH:mm:ss scheduled block start",
        endDate: "YYYY-MM-DDTHH:mm:ss scheduled block end",
        plannedHours: "estimate",
        spentHours: "logged hours",
        recurrence: "none | daily | weekly | monthly | yearly",
        subtasks: "SubTask[]; required array (may be empty)",
      },
    },
    subtask: {
      description:
        "Atomic step under a task. If scheduled, startDate & endDate must be the same calendar day.",
      fields: {
        id: "string",
        title: "string",
        done: "boolean",
        description: "optional note",
        priority: "low | medium | high (optional)",
        hoursPerWeek: "weekly recurrence cadence; not a substitute for dates",
        startDate: "YYYY-MM-DDTHH:mm:ss",
        endDate: "YYYY-MM-DDTHH:mm:ss (same day as startDate)",
        plannedHours: "estimate",
        spentHours: "logged hours",
        recurrence: "none | daily | weekly | monthly | yearly",
      },
    },
    bucketList: {
      description: "Long-horizon wishes. Not scheduled on the calendar.",
      fields: {
        id: "string",
        title: "string",
        notes: "context / where / with whom",
        targetYear: "number",
        achieved: "boolean",
      },
    },
  },
  skills: [
    { id: "life", label: "Life", color: "#10b981" },
    { id: "technical", label: "Technical", color: "#3b82f6" },
    { id: "health", label: "Health", color: "#ef4444" },
    { id: "creative", label: "Creative", color: "#a855f7" },
    { id: "financial", label: "Financial", color: "#eab308" },
    { id: "social", label: "Social", color: "#ec4899" },
    { id: "career", label: "Career", color: "#6366f1" },
    { id: "learning", label: "Learning", color: "#14b8a6" },
  ],
  settings: {
    birthYear: 1990,
    userName: "Alex",
    onboardedAt: "2026-01-01T00:00:00.000Z",
    textScale: "base",
    themeMode: "system",
    themeColor: "monochrome",
    notificationsEnabled: true,
    reminderLeadMinutes: 15,
    frierenSfx: true,
  },
  goals: [
    {
      id: "g_run5k",
      title: "Run a 5K under 25 minutes",
      description: "Build aerobic base then add intervals.",
      skill: "health",
      startDate: "2026-01-05",
      targetDate: "2026-06-30",
      status: "in_progress",
      currentActivity: "3 easy runs / week, building to 5km",
      manualProgress: 40,
      plannedHours: 60,
      spentHours: 22,
      subGoals: [
        { id: "sg1", title: "Run 5km continuously", targetDate: "2026-03-15", done: true },
        { id: "sg2", title: "Sub-30 min 5K", targetDate: "2026-05-01", done: false },
      ],
    },
    {
      id: "g_mindful",
      title: "Establish a daily mindfulness habit",
      description: "10 minutes of breath-focused meditation every morning.",
      skill: "life",
      startDate: "2026-01-01",
      targetDate: "2026-12-31",
      status: "in_progress",
      currentActivity: "Sitting 5 mornings / week",
      manualProgress: 25,
      plannedHours: 60,
      spentHours: 14,
      subGoals: [],
    },
    {
      id: "g_react",
      title: "Ship a portfolio site",
      description: "Personal site showcasing 3 projects.",
      skill: "technical",
      startDate: "2026-02-01",
      targetDate: "2026-04-30",
      status: "not_started",
      currentActivity: "Planning phase",
      manualProgress: 0,
      plannedHours: 40,
      spentHours: 0,
      subGoals: [
        { id: "sg3", title: "Complete wireframes", targetDate: "2026-02-15", done: false },
        { id: "sg4", title: "Deploy v1", targetDate: "2026-04-15", done: false },
      ],
    },
  ],
  tasks: [
    {
      id: "t_outline",
      title: "Outline portfolio sections",
      dueDate: "2026-02-10",
      priority: "high",
      done: false,
      subGoalId: "sg3",
      progress: 35,
      startDate: "2026-02-03T09:00:00",
      endDate: "2026-02-03T11:00:00",
      evidence: "Drafted hero + about copy in Notion.",
      plannedHours: 6,
      spentHours: 2,
      recurrence: "none",
      subtasks: [
        {
          id: "st1",
          title: "Pick 3 projects",
          done: true,
          description: "Choose work that shows range.",
          priority: "high",
          hoursPerWeek: 0,
          plannedHours: 1,
          spentHours: 1,
          startDate: "2026-02-03T09:00:00",
          endDate: "2026-02-03T10:00:00",
          recurrence: "none",
        },
        {
          id: "st2",
          title: "Write case studies",
          done: false,
          priority: "medium",
          hoursPerWeek: 3,
          plannedHours: 5,
          spentHours: 1,
          startDate: "2026-02-04T13:00:00",
          endDate: "2026-02-04T17:00:00",
          recurrence: "weekly",
        },
      ],
    },
    {
      id: "t_intervals",
      title: "Tuesday interval run",
      dueDate: "2026-02-04",
      priority: "medium",
      done: true,
      subGoalId: "sg2",
      progress: 100,
      startDate: "2026-02-04T07:00:00",
      endDate: "2026-02-04T08:00:00",
      evidence: "8x400m @ 5:00/km",
      plannedHours: 1,
      spentHours: 1,
      recurrence: "weekly",
      subtasks: [],
    },
    {
      id: "t_meditate",
      title: "Morning meditation",
      priority: "low",
      done: false,
      goalId: "g_mindful",
      plannedHours: 0.2,
      spentHours: 0,
      recurrence: "daily",
      startDate: "2026-01-02T06:30:00",
      endDate: "2026-01-02T06:40:00",
      subtasks: [],
    },
  ],
  bucketList: [
    {
      id: "b1",
      title: "See the northern lights",
      notes: "Iceland or Tromsø",
      targetYear: 2028,
      achieved: false,
    },
    {
      id: "b2",
      title: "Run a marathon",
      notes: "Bonus: a flat course like Berlin.",
      targetYear: 2030,
      achieved: false,
    },
  ],
};

export function downloadTemplate() {
  downloadJSON(TEMPLATE_PAYLOAD, "onelife-template.json");
}

export function downloadSkillsReference() {
  downloadJSON(
    {
      skills: SKILLS.map((s) => ({ id: s.id, label: s.label })),
      statuses: STATUSES,
      taskPriorities: PRIORITIES,
    },
    "onelife-skills-reference.json",
  );
}

interface Ctx extends AppData {
  skills: Skill[];
  settings: Settings;
  setBirthYear: (y: number | undefined) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  survival: SurvivalState;
  updateSurvivalDay: (date: string, patch: Partial<SurvivalDay>) => void;
  toggleSurvivalRule: (ruleId: string, date: string) => void;
  addSurvivalRule: (rule: Omit<SurvivalRule, "id" | "order" | "isDefault">) => void;
  updateSurvivalRule: (id: string, patch: Partial<SurvivalRule>) => void;
  deleteSurvivalRule: (id: string) => void;
  resetSurvivalRules: () => void;
  updatePreparednessItem: (id: string, patch: Partial<PreparednessItem>) => void;
  updateSurvivalPreferences: (patch: Partial<SurvivalPreferences>) => void;

  editor: EditorState;
  setEditor: (updater: (cur: EditorState) => EditorState) => void;
  moveSubGoal: (subId: string, toGoalId: string) => void;
  plugins: PluginsState;
  isPluginEnabled: (id: string) => boolean;
  setPluginEnabled: (id: string, enabled: boolean) => void;

  books: BooksState;
  journal: JournalState;
  upsertJournalEntry: (date: string, patch: Partial<Omit<JournalEntry, "id" | "date" | "createdAt" | "updatedAt">>, append?: string) => void;
  deleteJournalEntry: (id: string) => void;
  addBook: (b: Partial<Book> & { title: string }) => string;
  updateBook: (id: string, patch: Partial<Book>) => void;
  deleteBook: (id: string) => void;
  setBookmark: (id: string, page: number) => void;
  addReadingSession: (bookId: string, session: Omit<ReadingSession, "id" | "done">) => void;
  toggleReadingSession: (bookId: string, sessionId: string) => void;
  deleteReadingSession: (bookId: string, sessionId: string) => void;

  focus: FocusState;
  setFocusPillars: (pillars: FocusPillar[]) => void;
  confirmFocusMonth: () => void;
  canScheduleTask: (taskId: string) => boolean;

  addSkill: (s: Omit<Skill, "id"> & { id?: string }) => void;
  updateSkill: (id: string, patch: Partial<Omit<Skill, "id">>) => void;
  deleteSkill: (id: string) => void;

  addGoal: (g: Omit<Goal, "id" | "subGoals">) => string;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  addSubGoal: (goalId: string, title: string, targetDate?: string) => string;
  updateSubGoal: (goalId: string, subId: string, patch: Partial<SubGoal>) => void;
  toggleSubGoal: (goalId: string, subId: string) => void;
  deleteSubGoal: (goalId: string, subId: string) => void;
  ensureDefaultMilestone: (goalId: string) => string;

  addTask: (t: Omit<Task, "id" | "done" | "subtasks"> & { subtasks?: SubTask[] }) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  rescheduleTask: (id: string, newYmd: string, newStartHM?: string) => void;

  addSubtask: (taskId: string, st: Omit<SubTask, "id" | "done">) => void;
  updateSubtask: (taskId: string, subId: string, patch: Partial<SubTask>) => void;
  toggleSubtask: (taskId: string, subId: string) => void;
  deleteSubtask: (taskId: string, subId: string) => void;
  rescheduleSubtask: (taskId: string, subId: string, newYmd: string, newStartHM?: string) => void;

  addBucket: (b: Omit<BucketItem, "id" | "achieved">) => void;
  updateBucket: (id: string, patch: Partial<BucketItem>) => void;
  toggleBucket: (id: string) => void;
  deleteBucket: (id: string) => void;

  exportJSON: () => void;
  importJSON: (file: File) => Promise<void>;
  appendJSON: (file: File) => Promise<{ goals: number; tasks: number; bucket: number }>;
  replaceAll: (data: AppData) => void;
  clearAll: () => void;
  userId: string | null;
  signOut: () => Promise<void>;
  importMarketplaceGoal: (
    template: MarketplaceGoalTemplate,
    opts?: { autoSchedule?: boolean },
  ) => void;
  autoScheduleGoal: (goalId: string) => AutoScheduleResult;
  autoScheduleSkill: (skillId: string) => AutoScheduleResult;
  /** Lifetime points earned. */
  totalPoints: number;
  /** Military-style rank derived from totalPoints. */
  rank: string;

  previewAutoScheduleGoal: (goalId: string) => AutoScheduleResult;
  previewAutoScheduleSkill: (skillId: string) => AutoScheduleResult;
}

const AppDataContext = createContext<Ctx | null>(null);

interface Stored extends AppData {
  skills?: Skill[];
  settings?: Settings;
}

function loadInitial(): Stored {
  const empty: Stored = {
    goals: [],
    tasks: [],
    bucketList: [],
    skills: DEFAULT_SKILLS,
    settings: {},
    survival: createDefaultSurvivalState(),
    plugins: createDefaultPluginsState(),
    books: createDefaultBooksState(),
    journal: createDefaultJournalState(),
    focus: createDefaultFocusState(),
    editor: createDefaultEditorState(),
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    const data = normalizeAppData(parsed);
    const skills: Skill[] =
      Array.isArray(parsed?.skills) && parsed.skills.length
        ? parsed.skills
            .filter((s: any) => s && typeof s.id === "string" && typeof s.label === "string")
            .map((s: any) => ({
              id: s.id,
              label: s.label,
              color: typeof s.color === "string" ? s.color : "#10b981",
            }))
        : DEFAULT_SKILLS;

    // Ensure all core skills are present
    const existingIds = new Set(skills.map((s: Skill) => s.id));
    for (const coreSkill of DEFAULT_SKILLS) {
      if (!existingIds.has(coreSkill.id)) {
        skills.push(coreSkill);
      }
    }
    const settings: Settings =
      parsed?.settings && typeof parsed.settings === "object"
        ? {
            profileImage:
              typeof parsed.settings.profileImage === "string"
                ? parsed.settings.profileImage
                : undefined,
            starredSkillId:
              typeof parsed.settings.starredSkillId === "string"
                ? parsed.settings.starredSkillId
                : undefined,
            birthYear:
              typeof parsed.settings.birthYear === "number" ? parsed.settings.birthYear : undefined,
            userName:
              typeof parsed.settings.userName === "string" ? parsed.settings.userName : undefined,
            onboardedAt:
              typeof parsed.settings.onboardedAt === "string"
                ? parsed.settings.onboardedAt
                : undefined,
            textScale: ["sm", "base", "lg", "xl"].includes(parsed.settings.textScale)
              ? parsed.settings.textScale
              : undefined,
            themeMode: ["light", "dark", "system"].includes(parsed.settings.themeMode)
              ? parsed.settings.themeMode
              : undefined,
            themeColor: ["sage", "ocean", "sunset", "lavender", "monochrome", "frieren"].includes(
              parsed.settings.themeColor,
            )
              ? parsed.settings.themeColor
              : undefined,
            notificationsEnabled:
              typeof parsed.settings.notificationsEnabled === "boolean"
                ? parsed.settings.notificationsEnabled
                : undefined,
            reminderLeadMinutes:
              typeof parsed.settings.reminderLeadMinutes === "number"
                ? parsed.settings.reminderLeadMinutes
                : undefined,
            frierenSfx:
              typeof parsed.settings.frierenSfx === "boolean"
                ? parsed.settings.frierenSfx
                : undefined,
            email: typeof parsed.settings.email === "string" ? parsed.settings.email : undefined,
            emailRemindersEnabled:
              typeof parsed.settings.emailRemindersEnabled === "boolean"
                ? parsed.settings.emailRemindersEnabled
                : undefined,
          }
        : {};
    return { ...data, skills, settings };
  } catch {
    return empty;
  }
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  const initial = useRef<Stored | null>(null);
  if (initial.current === null) initial.current = loadInitial();

  const [goals, setGoals] = useState<Goal[]>(initial.current.goals);
  const [tasks, setTasks] = useState<Task[]>(initial.current.tasks);
  const [bucketList, setBucketList] = useState<BucketItem[]>(initial.current.bucketList);
  const [skills, setSkills] = useState<Skill[]>(initial.current.skills ?? DEFAULT_SKILLS);
  const [settings, setSettings] = useState<Settings>(initial.current.settings ?? {});
  const [survival, setSurvival] = useState<SurvivalState>(
    initial.current.survival ?? createDefaultSurvivalState(),
  );
  const [plugins, setPlugins] = useState<PluginsState>(
    initial.current.plugins ?? createDefaultPluginsState(),
  );
  const [books, setBooks] = useState<BooksState>(
    initial.current.books ?? createDefaultBooksState(),
  );
  const [journal, setJournal] = useState<JournalState>(
    normalizeJournalState(initial.current.journal),
  );
  const [focus, setFocus] = useState<FocusState>(
    normalizeFocusState(initial.current.focus),
  );
  const [editor, setEditorState] = useState<EditorState>(
    normalizeEditorState(initial.current.editor),
  );
  const [points, setPoints] = useState<PointsState>({
    totalPoints: initial.current.totalPoints ?? 0,
    awardedPoints: initial.current.awardedPoints ?? {},
  });

  const [userId, setUserId] = useState<string | null>(null);
  const [cloudReady, setCloudReady] = useState(false);

  // Track the signed-in user.
  useEffect(() => {
    let mounted = true;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUserId(session?.user?.id ?? null);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUserId(data.session?.user?.id ?? null);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load this user's cloud snapshot (or seed it from local data on first sign-in).
  useEffect(() => {
    if (!userId) {
      setCloudReady(false);
      return;
    }
    let cancelled = false;
    setCloudReady(false);
    (async () => {
      const { data, error } = await supabase
        .from("user_app_data")
        .select("data")
        .eq("user_id", userId)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        toast.error("Could not load your saved data.");
        return;
      }
      const remote = (data?.data ?? null) as Stored | null;
      if (remote && (remote.goals || remote.tasks || remote.bucketList)) {
        const norm = normalizeAppData(remote);
        setGoals(norm.goals);
        setTasks(norm.tasks);
        setBucketList(norm.bucketList);
        setSkills(remote.skills?.length ? remote.skills : DEFAULT_SKILLS);
        setSettings(remote.settings ?? {});
        setSurvival(norm.survival ?? createDefaultSurvivalState());
        setPlugins(norm.plugins ?? createDefaultPluginsState());
        setBooks(norm.books ?? createDefaultBooksState());
        setJournal(normalizeJournalState(norm.journal));
        setFocus(normalizeFocusState(norm.focus));
        setEditorState(normalizeEditorState(norm.editor));
        setPoints({
          totalPoints: norm.totalPoints ?? 0,
          awardedPoints: norm.awardedPoints ?? {},
        });
      } else {
        // First sign-in: keep whatever is on this device and push it up.
        await supabase.from("user_app_data").upsert(
          {
            user_id: userId,
            data: {
              version: EXPORT_VERSION,
              goals,
              tasks,
              bucketList,
              skills,
              settings,
              totalPoints: points.totalPoints,
              awardedPoints: points.awardedPoints,
              survival,
              plugins,
              books,
              journal,
              focus,
              editor,
            } as unknown as never,
          },
          { onConflict: "user_id" },
        );
      }
      if (!cancelled) setCloudReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Award points for anything newly completed (covers every toggle + cascade path).
  useEffect(() => {
    setPoints((cur) => {
      const next = reconcilePoints(goals, tasks, cur);
      return next.changed
        ? { totalPoints: next.totalPoints, awardedPoints: next.awardedPoints }
        : cur;
    });
  }, [goals, tasks]);

  // Persist: cloud for signed-in users, local storage for guests.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const snapshot = {
      version: EXPORT_VERSION,
      goals,
      tasks,
      bucketList,
      skills,
      settings,
      totalPoints: points.totalPoints,
      awardedPoints: points.awardedPoints,
      survival,
      plugins,
      books,
      journal,
      focus,
      editor,
    };
    const t = setTimeout(() => {
      if (userId) {
        if (!cloudReady) return;
        void supabase
          .from("user_app_data")
          .upsert(
            { user_id: userId, data: snapshot as unknown as never },
            { onConflict: "user_id" },
          );
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        /* ignore */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [goals, tasks, bucketList, skills, settings, points, survival, plugins, books, journal, focus, editor, userId, cloudReady]);


  useEffect(() => {
    // Auto-complete subGoals and goals when their linked tasks are all completed.
    setGoals((currentGoals) => {
      let changed = false;
      const newGoals = currentGoals.map((g) => {
        let goalChanged = false;
        const newSubGoals = g.subGoals.map((sg) => {
          const linkedTasks = tasks.filter((t) => t.subGoalId === sg.id);
          const hasLinkedTasks = linkedTasks.length > 0;
          const allTasksDone = hasLinkedTasks && linkedTasks.every((t) => t.done);

          let newDone = sg.done;
          if (hasLinkedTasks) {
            if (allTasksDone && !sg.done) {
              newDone = true;
              goalChanged = true;
            } else if (!allTasksDone && sg.done) {
              newDone = false;
              goalChanged = true;
            }
          }
          return newDone !== sg.done ? { ...sg, done: newDone } : sg;
        });

        let newStatus = g.status;

        if (newSubGoals.length > 0) {
          const allSubGoalsDone = newSubGoals.every((sg) => sg.done);
          if (allSubGoalsDone && g.status !== "completed") {
            newStatus = "completed";
            goalChanged = true;
            celebrate("goal");
          } else if (!allSubGoalsDone && g.status === "completed") {
            newStatus = "in_progress";
            goalChanged = true;
          }
        }

        if (goalChanged) {
          changed = true;
          return { ...g, subGoals: newSubGoals, status: newStatus };
        }
        return g;
      });

      return changed ? newGoals : currentGoals;
    });
  }, [tasks]);

  // Promote linked goal to in_progress when a task / subgoal first completes
  const promoteGoal = (goalId?: string) => {
    if (!goalId) return;
    setGoals((cur) =>
      cur.map((g) =>
        g.id === goalId && g.status === "not_started" ? { ...g, status: "in_progress" } : g,
      ),
    );
  };

  const bumpGoalSpent = (goalId: string, delta: number) => {
    setGoals((cur) =>
      cur.map((g) =>
        g.id === goalId ? { ...g, spentHours: Math.max(0, (g.spentHours ?? 0) + delta) } : g,
      ),
    );
  };

  const goalForTask = (task: Task | undefined) => {
    if (!task) return undefined;
    return goals.find((goal) =>
      goal.id === task.goalId || goal.subGoals.some((subGoal) => subGoal.id === task.subGoalId),
    );
  };
  const canScheduleTask = (taskId: string) => goalIsFocused(goalForTask(tasks.find((t) => t.id === taskId)), focus);
  const focusBlocked = () => toast.warning(
    "This is outside your three focus pillars. Adding more active work has a high chance of burnout and stress. Replace a focus pillar first.",
  );

  const importMarketplaceGoal = (
    template: MarketplaceGoalTemplate,
    opts?: { autoSchedule?: boolean },
  ) => {
    let finalSkillId = skills.find(
      (s) => s.label.toLowerCase() === template.skillName.toLowerCase(),
    )?.id;
    if (!finalSkillId) {
      const newSkillId = uid();
      finalSkillId = newSkillId;
      setSkills((prev) => [
        ...prev,
        { id: newSkillId, label: template.skillName, color: "#9ca3af" },
      ]);
    }

    const today = new Date();
    const startDate = today.toISOString().split("T")[0];

    const targetDateObj = new Date(today);
    targetDateObj.setDate(today.getDate() + template.durationDays);
    const targetDate = targetDateObj.toISOString().split("T")[0];

    const newGoal: Goal = {
      id: uid(),
      title: template.title,
      description: template.description + (template.advice ? `\n\nAdvice: ${template.advice}` : ""),
      skill: finalSkillId,
      startDate,
      targetDate,
      status: "not_started",
      subGoals: template.subGoals.map((sg) => {
        const d = new Date(today);
        d.setDate(today.getDate() + sg.dayOffset);
        return {
          id: uid(),
          title: sg.title,
          targetDate: d.toISOString().split("T")[0],
          done: false,
        };
      }),
    };

    const newTasks: Task[] = template.tasks.map((t) => {
      let taskStartDate, taskEndDate;
      if (t.startDayOffset !== undefined) {
        const sd = new Date(today);
        sd.setDate(today.getDate() + t.startDayOffset);
        taskStartDate = sd.toISOString().split("T")[0];
      }
      if (t.endDayOffset !== undefined) {
        const ed = new Date(today);
        ed.setDate(today.getDate() + t.endDayOffset);
        taskEndDate = ed.toISOString().split("T")[0];
      }

      const linkedSubGoalId =
        t.subGoalIndex !== undefined &&
        t.subGoalIndex >= 0 &&
        t.subGoalIndex < newGoal.subGoals.length
          ? newGoal.subGoals[t.subGoalIndex].id
          : undefined;

      return {
        id: uid(),
        title: t.title,
        priority: t.priority,
        done: false,
        subGoalId: linkedSubGoalId,
        startDate: taskStartDate,
        endDate: taskEndDate,
        recurrence: t.recurrence,
        plannedHours: t.plannedHours,
        evidence: [t.description, t.notes].filter(Boolean).join("\n\n") || undefined,
        subtasks: t.subtasks.map((st) => ({
          id: uid(),
          title: st.title,
          done: false,
          recurrence: st.recurrence,
          plannedHours: st.plannedHours,
          priority: st.priority,
        })),
      };
    });

    let scheduledTasks = newTasks;
    if (opts?.autoSchedule && goalIsFocused(newGoal, focus)) {
      const existing: Array<{ startDate?: string; endDate?: string }> = [];
      for (const t of tasks) {
        existing.push({ startDate: t.startDate, endDate: t.endDate });
        for (const s of t.subtasks) existing.push({ startDate: s.startDate, endDate: s.endDate });
      }
      scheduledTasks = autoScheduleTasks(newTasks, startDate, targetDate, existing);
    }

    setGoals((prev) => [...prev, newGoal]);
    setTasks((prev) => [...prev, ...scheduledTasks]);
    const vocab = getFrierenVocabulary(settings.themeColor === "frieren");
    if (opts?.autoSchedule && goalIsFocused(newGoal, focus)) {
      const blocks = scheduledTasks.reduce((n, t) => {
        const subBlocks = t.subtasks.filter((s) => s.startDate && s.endDate).length;
        const taskBlock = t.startDate && t.endDate ? 1 : 0;
        return n + subBlocks + taskBlock;
      }, 0);
      toast.success(
        vocab.isFrieren
          ? `${blocks} preparations scheduled in the grimoire.`
          : `Goal imported · ${blocks} blocks scheduled`,
      );
    } else {
      if (opts?.autoSchedule) focusBlocked();
      toast.success(
        vocab.isFrieren ? `A new quest inscribed in the grimoire.` : "Goal imported successfully!",
      );
    }
  };

  /** Computes the proposed schedule for a goal without committing it. */
  const planGoal = (
    goalId: string,
    baseTasks: Task[],
  ): { tasks: Task[]; result: AutoScheduleResult } => {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) return { tasks: baseTasks, result: emptyAutoScheduleResult() };
    if (!goalIsFocused(goal, focus)) {
      return { tasks: baseTasks, result: { blocks: [], blockedReason: "outside-focus" } };
    }
    const subGoalIds = new Set(goal.subGoals.map((sg) => sg.id));
    const goalTasks = baseTasks.filter((t) => t.subGoalId && subGoalIds.has(t.subGoalId));
    const otherBlocks: Array<{ startDate?: string; endDate?: string }> = [];
    for (const t of baseTasks) {
      if (goalTasks.find((gt) => gt.id === t.id)) continue;
      otherBlocks.push({ startDate: t.startDate, endDate: t.endDate });
      for (const s of t.subtasks) otherBlocks.push({ startDate: s.startDate, endDate: s.endDate });
    }
    const prefs = workPrefs(settings);
    const rescheduled = autoScheduleTasks(
      goalTasks,
      goal.startDate,
      goal.targetDate,
      otherBlocks,
      new Date(),
      { dayStartMin: prefs.dayStartMin, dayEndMin: prefs.dayEndMin, stepMin: prefs.snapMin },
    );
    const byId = new Map(rescheduled.map((t) => [t.id, t]));
    const nextTasks = baseTasks.map((t) => byId.get(t.id) ?? t);
    return {
      tasks: nextTasks,
      result: diffScheduledBlocks(baseTasks, nextTasks, goal.title),
    };
  };

  const previewAutoScheduleGoalFn = (goalId: string) => planGoal(goalId, tasks).result;

  const autoScheduleGoalFn = (goalId: string): AutoScheduleResult => {
    const { tasks: next, result } = planGoal(goalId, tasks);
    if (result.blockedReason) focusBlocked();
    if (result.blocks.length > 0) setTasks(next);
    return result;
  };

  const planSkill = (skillId: string): { tasks: Task[]; result: AutoScheduleResult } => {
    let cur = tasks;
    const blocks: ProposedBlock[] = [];
    for (const g of goals) {
      if (g.skill !== skillId) continue;
      const step = planGoal(g.id, cur);
      cur = step.tasks;
      blocks.push(...step.result.blocks);
    }
    return { tasks: cur, result: summarizeBlocks(blocks) };
  };

  const previewAutoScheduleSkillFn = (skillId: string) => planSkill(skillId).result;

  const autoScheduleSkillFn = (skillId: string): AutoScheduleResult => {
    const { tasks: next, result } = planSkill(skillId);
    if (result.blockedReason) focusBlocked();
    if (result.blocks.length > 0) setTasks(next);
    return result;
  };

  const value: Ctx = {
    goals,
    totalPoints: points.totalPoints,
    awardedPoints: points.awardedPoints,
    rank: getOverallRank(points.totalPoints),

    tasks,
    bucketList,
    skills,
    settings,
    survival,
    plugins,
    books,
    journal,
    upsertJournalEntry: (date, patch, append) => setJournal((cur) => upsertEntry(cur, date, patch, append)),
    deleteJournalEntry: (id) => setJournal((cur) => ({ ...cur, entries: cur.entries.filter((e) => e.id !== id) })),
    focus,
    editor,
    setEditor: (updater) => setEditorState((cur) => updater(cur)),
    moveSubGoal: (subId, toGoalId) =>
      setGoals((cur) => {
        const sg = cur.flatMap((g) => g.subGoals).find((x) => x.id === subId);
        if (!sg) return cur;
        return cur.map((g) =>
          g.id === toGoalId
            ? { ...g, subGoals: [...g.subGoals.filter((x) => x.id !== subId), sg] }
            : { ...g, subGoals: g.subGoals.filter((x) => x.id !== subId) },
        );
      }),
    setFocusPillars: (pillars) =>
      setFocus((current) => normalizeFocusState({
        ...current,
        current: { ...current.current, pillars, reviewed: true },
      })),
    confirmFocusMonth: () =>
      setFocus((current) => ({ ...current, current: { ...current.current, reviewed: true } })),
    canScheduleTask,
    isPluginEnabled: (id) => plugins.enabled.includes(id),
    setPluginEnabled: (id, enabled) =>
      setPlugins((cur) => ({
        ...cur,
        enabled: enabled
          ? Array.from(new Set([...cur.enabled, id]))
          : cur.enabled.filter((x) => x !== id),
      })),
    addBook: (b) => {
      const id = uid();
      setBooks((cur) => ({
        ...cur,
        books: [
          ...cur.books,
          {
            id,
            title: b.title,
            author: b.author,
            isbn: b.isbn,
            coverUrl: b.coverUrl,
            pageCount: b.pageCount,
            currentPage: b.currentPage ?? 0,
            shelf: b.shelf ?? "queue",
            priority: b.priority ?? "medium",
            notes: b.notes,
            addedAt: new Date().toISOString(),
            startedAt: b.shelf === "reading" ? new Date().toISOString() : undefined,
            finishedAt: undefined,
            sessions: [],
          },
        ],
      }));
      return id;
    },
    updateBook: (id, patch) =>
      setBooks((cur) => ({
        ...cur,
        books: cur.books.map((bk) => {
          if (bk.id !== id) return bk;
          const next = { ...bk, ...patch };
          if (patch.shelf === "reading" && !next.startedAt) next.startedAt = new Date().toISOString();
          if (patch.shelf === "finished") {
            next.finishedAt = next.finishedAt ?? new Date().toISOString();
            if (next.pageCount) next.currentPage = next.pageCount;
          }
          if (patch.shelf && patch.shelf !== "finished") next.finishedAt = undefined;
          return next;
        }),
      })),
    deleteBook: (id) =>
      setBooks((cur) => ({ ...cur, books: cur.books.filter((bk) => bk.id !== id) })),
    setBookmark: (id, page) =>
      setBooks((cur) => ({
        ...cur,
        books: cur.books.map((bk) => {
          if (bk.id !== id) return bk;
          const max = bk.pageCount && bk.pageCount > 0 ? bk.pageCount : Number.MAX_SAFE_INTEGER;
          const currentPage = Math.max(0, Math.min(max, Math.round(page)));
          const finished = !!bk.pageCount && currentPage >= bk.pageCount;
          return {
            ...bk,
            currentPage,
            shelf: finished ? "finished" : currentPage > 0 ? "reading" : bk.shelf,
            startedAt: bk.startedAt ?? (currentPage > 0 ? new Date().toISOString() : undefined),
            finishedAt: finished ? (bk.finishedAt ?? new Date().toISOString()) : undefined,
          };
        }),
      })),
    addReadingSession: (bookId, session) =>
      setBooks((cur) => ({
        ...cur,
        books: cur.books.map((bk) =>
          bk.id === bookId
            ? { ...bk, sessions: [...bk.sessions, { ...session, id: uid(), done: false }] }
            : bk,
        ),
      })),
    toggleReadingSession: (bookId, sessionId) =>
      setBooks((cur) => ({
        ...cur,
        books: cur.books.map((bk) =>
          bk.id === bookId
            ? {
                ...bk,
                sessions: bk.sessions.map((s) =>
                  s.id === sessionId ? { ...s, done: !s.done } : s,
                ),
              }
            : bk,
        ),
      })),
    deleteReadingSession: (bookId, sessionId) =>
      setBooks((cur) => ({
        ...cur,
        books: cur.books.map((bk) =>
          bk.id === bookId
            ? { ...bk, sessions: bk.sessions.filter((s) => s.id !== sessionId) }
            : bk,
        ),
      })),
    setBirthYear: (y) => setSettings((s) => ({ ...s, birthYear: y })),
    updateSettings: (patch) => setSettings((s) => ({ ...s, ...patch })),
    updateSurvivalDay: (date, patch) =>
      setSurvival((current) => {
        const existing = current.days.find((day) => day.date === date) ?? emptySurvivalDay(date);
        const next = {
          ...existing,
          ...patch,
          date,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...current,
          days: [...current.days.filter((day) => day.date !== date), next].sort((a, b) =>
            a.date.localeCompare(b.date),
          ),
        };
      }),
    toggleSurvivalRule: (ruleId, date) =>
      setSurvival((current) => {
        const existing = current.days.find((day) => day.date === date) ?? emptySurvivalDay(date);
        const completed = existing.completedRuleIds.includes(ruleId)
          ? existing.completedRuleIds.filter((id) => id !== ruleId)
          : [...existing.completedRuleIds, ruleId];
        const next = { ...existing, completedRuleIds: completed, updatedAt: new Date().toISOString() };
        return {
          ...current,
          days: [...current.days.filter((day) => day.date !== date), next].sort((a, b) =>
            a.date.localeCompare(b.date),
          ),
        };
      }),
    addSurvivalRule: (rule) =>
      setSurvival((current) => ({
        ...current,
        rules: [
          ...current.rules,
          { ...rule, id: uid(), order: current.rules.length + 1, isDefault: false },
        ],
      })),
    updateSurvivalRule: (id, patch) =>
      setSurvival((current) => ({
        ...current,
        rules: current.rules.map((rule) => (rule.id === id ? { ...rule, ...patch, id } : rule)),
      })),
    deleteSurvivalRule: (id) =>
      setSurvival((current) => ({
        ...current,
        rules: current.rules.filter((rule) => rule.id !== id),
      })),
    resetSurvivalRules: () =>
      setSurvival((current) => ({ ...current, rules: createDefaultSurvivalState().rules })),
    updatePreparednessItem: (id, patch) =>
      setSurvival((current) => ({
        ...current,
        preparedness: current.preparedness.map((item) =>
          item.id === id ? { ...item, ...patch, id } : item,
        ),
      })),
    updateSurvivalPreferences: (patch) =>
      setSurvival((current) => ({
        ...current,
        preferences: { ...current.preferences, ...patch },
      })),

    addSkill: (s) =>
      setSkills((cur) => {
        const id = s.id?.trim() || s.label.toLowerCase().replace(/[^a-z0-9]+/g, "-") || uid();
        if (cur.some((x) => x.id === id)) return cur;
        return [...cur, { id, label: s.label, color: s.color }];
      }),
    updateSkill: (id, patch) =>
      setSkills((cur) => cur.map((s) => (s.id === id ? { ...s, ...patch } : s))),
    deleteSkill: (id) => {
      if (CORE_SKILLS.includes(id)) return;
      setSkills((cur) => cur.filter((s) => s.id !== id));
    },

    addGoal: (g) => {
      const id = uid();
      const generalId = uid();
      setGoals((cur) => [
        ...cur,
        {
          ...g,
          id,
          subGoals: [{ id: generalId, title: "General", done: false }],
        },
      ]);
      return id;
    },
    updateGoal: (id, patch) =>
      setGoals((cur) => cur.map((g) => (g.id === id ? { ...g, ...patch } : g))),
    deleteGoal: (id) => {
      const goalToDelete = goals.find((g) => g.id === id);
      if (goalToDelete) {
        const subGoalIds = new Set(goalToDelete.subGoals.map((sg) => sg.id));
        setTasks((cur) =>
          cur.filter((t) => t.goalId !== id && (!t.subGoalId || !subGoalIds.has(t.subGoalId))),
        );
      }
      setGoals((cur) => cur.filter((g) => g.id !== id));
    },
    addSubGoal: (goalId, title, targetDate) => {
      const id = uid();
      setGoals((cur) =>
        cur.map((g) => {
          if (g.id !== goalId) return g;
          let clamped = targetDate;
          if (clamped) {
            if (g.targetDate && clamped > g.targetDate) clamped = g.targetDate;
            if (g.startDate && clamped < g.startDate) clamped = g.startDate;
          }
          return {
            ...g,
            subGoals: [...g.subGoals, { id, title, targetDate: clamped, done: false }],
          };
        }),
      );
      return id;
    },

    updateSubGoal: (goalId, subId, patch) => {
      setGoals((cur) =>
        cur.map((g) => {
          if (g.id !== goalId) return g;
          return {
            ...g,
            subGoals: g.subGoals.map((s) => (s.id === subId ? { ...s, ...patch } : s)),
          };
        }),
      );
    },
    ensureDefaultMilestone: (goalId) => {
      const existing = goals.find((g) => g.id === goalId);
      const first = existing?.subGoals[0];
      if (first) return first.id;
      const id = uid();
      setGoals((cur) =>
        cur.map((g) =>
          g.id === goalId
            ? { ...g, subGoals: [...g.subGoals, { id, title: "General", done: false }] }
            : g,
        ),
      );
      return id;
    },
    toggleSubGoal: (goalId, subId) => {
      let cascade = false;
      setGoals((cur) =>
        cur.map((g) => {
          if (g.id !== goalId) return g;
          const subGoals = g.subGoals.map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
          const wasCompleting = subGoals.find((s) => s.id === subId)?.done;
          cascade = !!wasCompleting;
          if (wasCompleting) celebrate("milestone");
          const status: GoalStatus =
            g.status === "not_started" && wasCompleting ? "in_progress" : g.status;
          return { ...g, subGoals, status };
        }),
      );

      // Cascade-close: when a milestone closes, mark every open task (and its subtasks)
      // linked to that milestone as done.
      if (cascade) {
        setTasks((cur) =>
          cur.map((t) =>
            t.subGoalId === subId
              ? { ...t, done: true, subtasks: t.subtasks.map((s) => ({ ...s, done: true })) }
              : t,
          ),
        );
      }
    },
    deleteSubGoal: (goalId, subId) => {
      setTasks((cur) => cur.filter((t) => t.subGoalId !== subId));
      setGoals((cur) =>
        cur.map((g) =>
          g.id === goalId ? { ...g, subGoals: g.subGoals.filter((s) => s.id !== subId) } : g,
        ),
      );
    },

    addTask: (t) => {
      const goal = goals.find((g) =>
        g.id === t.goalId || g.subGoals.some((subGoal) => subGoal.id === t.subGoalId),
      );
      const allowed = goalIsFocused(goal, focus);
      const hasSchedule = Boolean(t.startDate || t.endDate || t.subtasks?.some((s) => s.startDate || s.endDate));
      const safeTask = allowed ? t : {
        ...t,
        startDate: undefined,
        endDate: undefined,
        subtasks: t.subtasks?.map((s) => ({ ...s, startDate: undefined, endDate: undefined })),
      };
      if (hasSchedule && !allowed) focusBlocked();
      setTasks((cur) => [...cur, { ...safeTask, id: uid(), done: false, subtasks: safeTask.subtasks ?? [] }]);
    },
    updateTask: (id, patch) => {
      if ((patch.startDate || patch.endDate) && !canScheduleTask(id)) {
        focusBlocked();
        return;
      }
      setTasks((cur) => cur.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    toggleTask: (id) => {
      let promoted: string | undefined;
      let goalDelta = 0;
      let goalIdForDelta: string | undefined;
      setTasks((cur) =>
        cur.map((t) => {
          if (t.id !== id) return t;
          const isRecurring = !!resolveRule(t);
          // If moving to done and it's recurring, bump instead
          if (!t.done && isRecurring) {
            const bumpedDueDate = bumpDateString(t.dueDate, t.recurrence, t.recurrenceRule);
            const bumpedStartDate = bumpDateString(t.startDate, t.recurrence, t.recurrenceRule);
            const bumpedEndDate = bumpDateString(t.endDate, t.recurrence, t.recurrenceRule);
            const vocab = getFrierenVocabulary(settings.themeColor === "frieren");
            toast.success(
              vocab.isFrieren
                ? `Another preparation complete. The cycle continues.`
                : `Recurring task bumped to next occurrence`,
            );
            return {
              ...t,
              dueDate: bumpedDueDate,
              startDate: bumpedStartDate,
              endDate: bumpedEndDate,
            };
          }

          const nowDone = !t.done;
          const delta = hoursBetween(t.startDate, t.endDate);
          const curSpent = t.spentHours ?? 0;
          const nextSpent = nowDone ? curSpent + delta : Math.max(0, curSpent - delta);
          // Promote linked goal on ANY interaction
          promoted = goals.find((g) => g.subGoals.some((sg) => sg.id === t.subGoalId))?.id;
          if (delta > 0) {
            goalDelta = nowDone ? delta : -delta;
            goalIdForDelta = goals.find((g) => g.subGoals.some((sg) => sg.id === t.subGoalId))?.id;
          }
          if (nowDone) celebrate("task");
          // Cascade-close subtasks when task is being completed
          const subtasks = nowDone ? t.subtasks.map((s) => ({ ...s, done: true })) : t.subtasks;
          return { ...t, done: nowDone, spentHours: nextSpent, subtasks };
        }),
      );

      promoteGoal(promoted);
      if (goalIdForDelta && goalDelta !== 0) bumpGoalSpent(goalIdForDelta, goalDelta);
    },
    deleteTask: (id) => setTasks((cur) => cur.filter((t) => t.id !== id)),
    rescheduleTask: (id, newYmd, newStartHM) => {
      if (!canScheduleTask(id)) {
        focusBlocked();
        return;
      }
      setTasks((cur) =>
        cur.map((t) =>
          t.id === id
            ? {
                ...t,
                dueDate: t.dueDate ? newYmd : t.dueDate,
                ...shiftBlock(t.startDate, t.endDate, newYmd, newStartHM),
              }
            : t,
        ),
      );
      toast.success(newStartHM ? `Moved to ${newYmd} ${newStartHM}` : `Moved to ${newYmd}`);
    },

    addSubtask: (taskId, st) => {
      const allowed = canScheduleTask(taskId);
      const safeSubtask = allowed ? st : { ...st, startDate: undefined, endDate: undefined };
      if ((st.startDate || st.endDate) && !allowed) focusBlocked();
      setTasks((cur) =>
        cur.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: [...t.subtasks, { ...safeSubtask, id: uid(), done: false }] }
            : t,
        ),
      );
    },
    updateSubtask: (taskId, subId, patch) => {
      if ((patch.startDate || patch.endDate) && !canScheduleTask(taskId)) {
        focusBlocked();
        return;
      }
      setTasks((cur) =>
        cur.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: t.subtasks.map((s) => (s.id === subId ? { ...s, ...patch } : s)) }
            : t,
        ),
      );
    },
    toggleSubtask: (taskId, subId) => {
      let promoted: string | undefined;
      let goalDelta = 0;
      let taskDelta = 0;
      let goalIdForDelta: string | undefined;
      setTasks((cur) =>
        cur.map((t) => {
          if (t.id !== taskId) return t;
          let nextTaskSpent = t.spentHours ?? 0;
          let toggledSubtaskNowDone = false;
          const subtasks = t.subtasks.map((s) => {
            if (s.id !== subId) return s;
            const isRecurring = !!resolveRule(s);
            if (!s.done && isRecurring) {
              const bumpedStartDate = bumpDateString(s.startDate, s.recurrence, s.recurrenceRule);
              const bumpedEndDate = bumpDateString(s.endDate, s.recurrence, s.recurrenceRule);
              const vocab = getFrierenVocabulary(settings.themeColor === "frieren");
              toast.success(
                vocab.isFrieren
                  ? `Another preparation complete. The cycle continues.`
                  : `Recurring subtask bumped to next occurrence`,
              );
              return {
                ...s,
                startDate: bumpedStartDate,
                endDate: bumpedEndDate,
              };
            }

            const nowDone = !s.done;
            toggledSubtaskNowDone = nowDone;
            const delta = hoursBetween(s.startDate, s.endDate);
            const curSpent = s.spentHours ?? 0;
            const nextSpent = nowDone ? curSpent + delta : Math.max(0, curSpent - delta);
            promoted = goals.find((g) => g.subGoals.some((sg) => sg.id === t.subGoalId))?.id;
            if (delta > 0) {
              const signed = nowDone ? delta : -delta;
              taskDelta = signed;
              goalDelta = signed;
              goalIdForDelta = goals.find((g) =>
                g.subGoals.some((sg) => sg.id === t.subGoalId),
              )?.id;
              nextTaskSpent = Math.max(0, nextTaskSpent + signed);
            }
            if (nowDone) celebrate("task");
            return { ...s, done: nowDone, spentHours: nextSpent };
          });

          let nextTaskDone = t.done;
          const allSubsDone = subtasks.length > 0 && subtasks.every((s) => s.done);

          const isTaskRecurring = !!resolveRule(t);
          if (!toggledSubtaskNowDone) {
            nextTaskDone = false;
          } else if (allSubsDone && !isTaskRecurring) {
            nextTaskDone = true;
          }

          return {
            ...t,
            done: nextTaskDone,
            subtasks,
            spentHours: taskDelta !== 0 ? nextTaskSpent : t.spentHours,
          };
        }),
      );
      promoteGoal(promoted);
      if (goalIdForDelta && goalDelta !== 0) bumpGoalSpent(goalIdForDelta, goalDelta);
    },
    deleteSubtask: (taskId, subId) =>
      setTasks((cur) =>
        cur.map((t) =>
          t.id === taskId ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subId) } : t,
        ),
      ),
    rescheduleSubtask: (taskId, subId, newYmd, newStartHM) => {
      if (!canScheduleTask(taskId)) {
        focusBlocked();
        return;
      }
      setTasks((cur) =>
        cur.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) =>
                  s.id === subId
                    ? { ...s, ...shiftBlock(s.startDate, s.endDate, newYmd, newStartHM) }
                    : s,
                ),
              }
            : t,
        ),
      );
      toast.success(newStartHM ? `Moved to ${newYmd} ${newStartHM}` : `Moved to ${newYmd}`);
    },

    addBucket: (b) => setBucketList((cur) => [...cur, { ...b, id: uid(), achieved: false }]),
    updateBucket: (id, patch) =>
      setBucketList((cur) => cur.map((b) => (b.id === id ? { ...b, ...patch } : b))),
    toggleBucket: (id) =>
      setBucketList((cur) => cur.map((b) => (b.id === id ? { ...b, achieved: !b.achieved } : b))),
    deleteBucket: (id) => setBucketList((cur) => cur.filter((b) => b.id !== id)),

    importMarketplaceGoal,
    autoScheduleGoal: autoScheduleGoalFn,
    autoScheduleSkill: autoScheduleSkillFn,
    previewAutoScheduleGoal: previewAutoScheduleGoalFn,
    previewAutoScheduleSkill: previewAutoScheduleSkillFn,

    exportJSON: () => {
      const payload = {
        version: EXPORT_VERSION,
        exportedAt: new Date().toISOString(),
        goals,
        tasks,
        bucketList,
        skills,
        settings,
        totalPoints: points.totalPoints,
        awardedPoints: points.awardedPoints,
        survival,
        plugins,
        books,
        journal,
        focus,
      };

      downloadJSON(payload, `onelife-${new Date().toISOString().slice(0, 10)}.json`);
    },
    importJSON: async (file) => {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("File is not valid JSON");
      }
      const data = normalizeAppData(parsed);
      let dateCorrected = false;
      data.tasks.forEach((t) => {
        t.subtasks.forEach((s) => {
          if (s.startDate && s.endDate && s.startDate.slice(0, 10) !== s.endDate.slice(0, 10)) {
            dateCorrected = true;
            s.endDate = s.startDate.slice(0, 11) + s.endDate.slice(11);
          }
        });
      });
      if (dateCorrected) {
        toast.warning("Some subtasks spanning multiple days were auto-corrected to same-day.");
      }
      setGoals(data.goals);
      setTasks(data.tasks);
      setBucketList(data.bucketList);
      if (data.skills) setSkills(data.skills);
      if (data.settings) setSettings(data.settings);
      setPoints({
        totalPoints: data.totalPoints ?? 0,
        awardedPoints: data.awardedPoints ?? {},
      });
      setSurvival(data.survival ?? createDefaultSurvivalState());
      setPlugins(data.plugins ?? createDefaultPluginsState());
      setBooks(data.books ?? createDefaultBooksState());
      setJournal(normalizeJournalState(data.journal));
      setFocus(normalizeFocusState(data.focus));

    },
    appendJSON: async (file) => {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("File is not valid JSON");
      }
      const data = normalizeAppData(parsed);
      let dateCorrected = false;
      data.tasks.forEach((t) => {
        t.subtasks.forEach((s) => {
          if (s.startDate && s.endDate && s.startDate.slice(0, 10) !== s.endDate.slice(0, 10)) {
            dateCorrected = true;
            s.endDate = s.startDate.slice(0, 11) + s.endDate.slice(11);
          }
        });
      });
      if (dateCorrected) {
        toast.warning("Some subtasks spanning multiple days were auto-corrected to same-day.");
      }
      // Remap ids so we never collide with existing data, and rewire goalId references
      const goalIdMap = new Map<string, string>();
      const subGoalIdMap = new Map<string, string>();
      const newGoals = data.goals.map((g) => {
        const nid = uid();
        goalIdMap.set(g.id, nid);
        return {
          ...g,
          id: nid,
          subGoals: g.subGoals.map((s) => {
            const sid = uid();
            subGoalIdMap.set(s.id, sid);
            return { ...s, id: sid };
          }),
        };
      });
      const newTasks = data.tasks.map((t) => ({
        ...t,
        id: uid(),
        subGoalId: t.subGoalId ? (subGoalIdMap.get(t.subGoalId) ?? undefined) : undefined,
        subtasks: t.subtasks.map((s) => ({ ...s, id: uid() })),
      }));
      const newBucket = data.bucketList.map((b) => ({ ...b, id: uid() }));
      setGoals((cur) => [...cur, ...newGoals]);
      setTasks((cur) => [...cur, ...newTasks]);
      setBucketList((cur) => [...cur, ...newBucket]);
      if (data.skills) {
        setSkills((cur) => {
          const combined = [...cur];
          data.skills!.forEach((s) => {
            if (!combined.some((x) => x.id === s.id)) combined.push(s);
          });
          return combined;
        });
      }
      if (data.settings) {
        setSettings((cur) => ({ ...cur, ...data.settings }));
      }
      return { goals: newGoals.length, tasks: newTasks.length, bucket: newBucket.length };
    },
    replaceAll: (data) => {
      const norm = normalizeAppData(data);
      setGoals(norm.goals);
      setTasks(norm.tasks);
      setBucketList(norm.bucketList);
      if (norm.skills) setSkills(norm.skills);
      if (norm.settings) setSettings(norm.settings);
      setSurvival(norm.survival ?? createDefaultSurvivalState());
      setPlugins(norm.plugins ?? createDefaultPluginsState());
      setBooks(norm.books ?? createDefaultBooksState());
      setJournal(normalizeJournalState(norm.journal));
      setFocus(normalizeFocusState(norm.focus));
      setPoints({
        totalPoints: norm.totalPoints ?? 0,
        awardedPoints: norm.awardedPoints ?? {},
      });
    },
    clearAll: () => {
      setGoals([]);
      setTasks([]);
      setBucketList([]);
      setSkills(DEFAULT_SKILLS);
      setSettings({});
      setSurvival(createDefaultSurvivalState());
      setPlugins(createDefaultPluginsState());
      setBooks(createDefaultBooksState());
      setJournal(createDefaultJournalState());
      setFocus(createDefaultFocusState());
      setPoints({ totalPoints: 0, awardedPoints: {} });
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }

      const uid = userId;
      const done = () => {
        window.location.href = "/";
      };
      if (uid) {
        void supabase.from("user_app_data").delete().eq("user_id", uid).then(done, done);
      } else {
        done();
      }
    },
    userId,
    signOut: async () => {
      await supabase.auth.signOut();
      setGoals([]);
      setTasks([]);
      setBucketList([]);
      setSkills(DEFAULT_SKILLS);
      setSettings({});
      setSurvival(createDefaultSurvivalState());
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        /* ignore */
      }
      window.location.href = "/";
    },
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used inside AppDataProvider");
  return ctx;
}

export function progressFor(g: Goal, tasks: Task[] = []): number {
  const linked = tasks.filter(
    (t) => t.subGoalId && g.subGoals?.some((sg) => sg.id === t.subGoalId),
  );
  if (linked.length > 0) {
    const done = linked.filter((t) => t.done).length;
    return Math.round((done / linked.length) * 100);
  }
  const subs = g.subGoals ?? [];
  if (subs.length > 0) {
    const done = subs.filter((s) => s.done).length;
    return Math.round((done / subs.length) * 100);
  }
  if (g.status === "completed") return 100;
  return g.manualProgress ?? 0;
}

export const DEMO_DATA: AppData = {
  goals: TEMPLATE_PAYLOAD.goals.map((g) => normalizeGoal(g)),
  tasks: TEMPLATE_PAYLOAD.tasks.map((t) => normalizeTask(t)),
  bucketList: TEMPLATE_PAYLOAD.bucketList.map((b) => normalizeBucket(b)),
};

export function skillMeta(id: SkillId) {
  return SKILLS.find((s) => s.id === id) ?? SKILLS[0];
}
