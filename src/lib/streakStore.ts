import { getSettings } from "./settings";

export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  /** Total unique days with any commit — never decreases */
  totalLearningDays: number;
  /** ISO date string (YYYY-MM-DD local time) of the last recorded commit */
  lastCommitDate: string;
  /** All unique commit dates (YYYY-MM-DD local time), sorted ascending */
  commitDates: string[];
}

const STREAK_KEY = "roadmaphub_streak";

// ========== Date helpers (timezone-aware) ==========

/** Return today's date in local timezone as YYYY-MM-DD */
function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date()); // en-CA gives YYYY-MM-DD
}

/** Return a date N days before the given YYYY-MM-DD string */
function subtractDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + "T12:00:00"); // noon to avoid DST edge cases
  d.setDate(d.getDate() - n);
  return new Intl.DateTimeFormat("en-CA").format(d);
}

/** Return the day of week (0 = Sunday, 6 = Saturday) for a YYYY-MM-DD string */
function dayOfWeek(dateStr: string): number {
  return new Date(dateStr + "T12:00:00").getDay();
}

function isWeekend(dateStr: string): boolean {
  const dow = dayOfWeek(dateStr);
  return dow === 0 || dow === 6;
}

// ========== Storage ==========

export async function getStreakData(): Promise<StreakData> {
  const r = await chrome.storage.local.get([STREAK_KEY]);
  const raw = r[STREAK_KEY];

  if (!raw) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalLearningDays: 0,
      lastCommitDate: "",
      commitDates: [],
    };
  }

  // Migration: old format had no totalLearningDays field
  return migrateIfNeeded(raw);
}

function migrateIfNeeded(raw: any): StreakData {
  if (typeof raw.totalLearningDays === "number") return raw as StreakData;

  // Old format: { currentStreak, longestStreak, lastCommitDate, commitDates }
  const commitDates: string[] = raw.commitDates || [];
  return {
    currentStreak: raw.currentStreak || 0,
    longestStreak: raw.longestStreak || 0,
    totalLearningDays: commitDates.length,
    lastCommitDate: raw.lastCommitDate || "",
    commitDates,
  };
}

// ========== Streak logic ==========

/**
 * Record today's activity and recalculate streak.
 * Safe to call multiple times in a day — idempotent for the same date.
 */
export async function recordCommitForStreak(): Promise<StreakData> {
  const today = localToday();
  const settings = await getSettings();
  const data = await getStreakData();

  // Idempotent: already recorded today
  if (data.lastCommitDate === today) return data;

  const commitDates = Array.from(new Set([...data.commitDates, today])).sort();
  const streak = calculateCurrentStreak(commitDates, settings.weekendFreezeEnabled);
  const longestStreak = Math.max(data.longestStreak, streak);

  const updated: StreakData = {
    currentStreak: streak,
    longestStreak,
    totalLearningDays: commitDates.length,
    lastCommitDate: today,
    commitDates,
  };

  await chrome.storage.local.set({ [STREAK_KEY]: updated });
  return updated;
}

/**
 * Calculate the current streak from sorted commit dates.
 *
 * Weekend freeze logic:
 * - If enabled, Sat/Sun never count as "missed" days.
 * - A streak active on Friday survives to Monday even with no weekend commits.
 * - Weekend commits do count as bonus days and extend the streak.
 *
 * Streak resets to 1 (not 0) on a break — the current day's commit starts a new streak.
 */
function calculateCurrentStreak(sortedDates: string[], weekendFreeze: boolean): number {
  if (sortedDates.length === 0) return 0;

  const today = localToday();
  const yesterday = subtractDays(today, 1);

  const last = sortedDates[sortedDates.length - 1];

  // Streak is only active if the last commit was today or yesterday
  // (or we need to backtrack through frozen weekend days to find yesterday)
  if (!isStreakStillActive(last, today, weekendFreeze)) {
    // Current streak is broken — only the most recent commit starts a new streak of 1
    return 1;
  }

  // Walk backwards from the most recent date, counting consecutive active days
  let streak = 1;
  for (let i = sortedDates.length - 1; i > 0; i--) {
    const curr = sortedDates[i];
    const prev = sortedDates[i - 1];

    if (areDatesConsecutive(curr, prev, weekendFreeze)) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Determine if a streak is still active (not broken) given the last commit date and today.
 */
function isStreakStillActive(lastDate: string, today: string, weekendFreeze: boolean): boolean {
  if (lastDate === today) return true;

  let checkDate = subtractDays(today, 1);
  // Walk backwards through consecutive frozen days (weekends) to find yesterday
  for (let i = 0; i < 3; i++) {
    if (checkDate === lastDate) return true;
    if (!weekendFreeze || !isWeekend(checkDate)) break;
    checkDate = subtractDays(checkDate, 1);
  }

  return false;
}

/**
 * Check if `curr` and `prev` are "consecutive" for streak purposes.
 * With weekend freeze, Fri→Mon is consecutive (Sat+Sun skipped).
 */
function areDatesConsecutive(curr: string, prev: string, weekendFreeze: boolean): boolean {
  // Simple consecutive (1 day apart)
  if (subtractDays(curr, 1) === prev) return true;

  if (!weekendFreeze) return false;

  // With freeze: check if there are only weekend days between prev and curr
  const currDate = new Date(curr + "T12:00:00");
  const prevDate = new Date(prev + "T12:00:00");
  const diffDays = Math.round((currDate.getTime() - prevDate.getTime()) / 86400000);

  if (diffDays <= 0 || diffDays > 4) return false; // Max gap over a Sat+Sun is 3 days (Fri→Mon)

  // All days between prev and curr must be weekends
  for (let d = 1; d < diffDays; d++) {
    const intermediate = subtractDays(curr, d);
    if (!isWeekend(intermediate)) return false;
  }

  return true;
}
