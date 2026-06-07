/**
 * spacedRepetition.ts — SM-2 algorithm with daily cap and leech detection.
 *
 * SM-2 spec: https://www.supermemo.com/en/blog/application-of-a-computer-to-improve-the-results-obtained-in-working-with-the-supermemo-method
 *
 * Safeguards beyond the base algorithm:
 *   - Daily review cap (default 20): weak cards (lowest EF) surfaced first
 *   - Leech detection: 3+ incorrect answers suspends the card immediately
 *   - 14-day overdue reset: treats severely overdue cards as due-today
 */
import { getSettings } from "./settings";

// ========== Types ==========

export interface SpacedRepetitionCard {
  id: string;              // "{roadmapSlug}:{topicSlug}"
  topicName: string;
  roadmapSlug: string;
  topicSlug: string;
  roadmapDomain: string;
  /** Easiness Factor — minimum 1.3, starts at 2.5 */
  ef: number;
  /** Current interval in days */
  interval: number;
  /** Number of times reviewed */
  repetitions: number;
  /** ISO date YYYY-MM-DD — next review date */
  nextReviewDate: string;
  /** Number of incorrect answers (quality < 3) */
  incorrectCount: number;
  /** Whether this card has been suspended as a leech */
  suspended: boolean;
  /** Date this card was first created */
  createdAt: string;
}

export interface ReviewResult {
  card: SpacedRepetitionCard;
  becameLeech: boolean;
}

const SR_CARDS_KEY = "roadmaphub_sr_cards";
const SR_LEECHES_KEY = "roadmaphub_sr_leeches";
const LEECH_THRESHOLD = 3;
const OVERDUE_THRESHOLD_DAYS = 14;
const MIN_EF = 1.3;
const INITIAL_EF = 2.5;

// ========== SM-2 core algorithm ==========

/**
 * Apply the SM-2 algorithm.
 * quality: 0-5 (0-2 = incorrect, 3-5 = correct, 5 = perfect)
 */
function sm2Update(card: SpacedRepetitionCard, quality: number): SpacedRepetitionCard {
  const q = Math.max(0, Math.min(5, quality));
  const correct = q >= 3;

  let { ef, interval, repetitions, incorrectCount } = card;

  if (correct) {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * ef);
    }
    repetitions += 1;
  } else {
    // Incorrect: reset repetitions but keep EF degraded
    interval = 1;
    repetitions = 0;
    incorrectCount += 1;
  }

  // SM-2 EF update formula
  ef = ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  ef = Math.max(MIN_EF, ef);

  const nextDate = addDays(localToday(), interval);

  return {
    ...card,
    ef,
    interval,
    repetitions,
    incorrectCount,
    nextReviewDate: nextDate,
  };
}

// ========== Date helpers ==========

function localToday(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date());
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + n);
  return new Intl.DateTimeFormat("en-CA").format(d);
}

function daysBetween(a: string, b: string): number {
  const da = new Date(a + "T12:00:00");
  const db = new Date(b + "T12:00:00");
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

// ========== Storage helpers ==========

async function getCards(): Promise<Record<string, SpacedRepetitionCard>> {
  const r = await chrome.storage.local.get(SR_CARDS_KEY);
  return r[SR_CARDS_KEY] || {};
}

async function saveCards(cards: Record<string, SpacedRepetitionCard>): Promise<void> {
  await chrome.storage.local.set({ [SR_CARDS_KEY]: cards });
}

async function getLeeches(): Promise<Record<string, SpacedRepetitionCard>> {
  const r = await chrome.storage.local.get(SR_LEECHES_KEY);
  return r[SR_LEECHES_KEY] || {};
}

async function saveLeeches(leeches: Record<string, SpacedRepetitionCard>): Promise<void> {
  await chrome.storage.local.set({ [SR_LEECHES_KEY]: leeches });
}

// ========== Public API ==========

/**
 * Create an SR card for a newly committed topic.
 * The first review is scheduled for the next day.
 */
export async function createCard(
  topicName: string,
  roadmapSlug: string,
  topicSlug: string,
  roadmapDomain: string
): Promise<SpacedRepetitionCard> {
  const cards = await getCards();
  const id = `${roadmapSlug}:${topicSlug}`;

  if (cards[id]) return cards[id]; // Already exists

  const today = localToday();
  const card: SpacedRepetitionCard = {
    id,
    topicName,
    roadmapSlug,
    topicSlug,
    roadmapDomain,
    ef: INITIAL_EF,
    interval: 1,
    repetitions: 0,
    nextReviewDate: addDays(today, 1),
    incorrectCount: 0,
    suspended: false,
    createdAt: today,
  };

  cards[id] = card;
  await saveCards(cards);
  return card;
}

/**
 * Get cards due for review today, respecting the daily cap.
 * Prioritizes weakest cards (lowest EF) when more than the cap are due.
 * Also handles overdue cards: resets 14+ day overdue to due-today.
 */
export async function getDueCards(): Promise<SpacedRepetitionCard[]> {
  const settings = await getSettings();
  if (!settings.spacedRepetitionEnabled) return [];

  const cards = await getCards();
  const today = localToday();
  let due: SpacedRepetitionCard[] = [];

  const updatedCards = { ...cards };
  let needsSave = false;

  for (const card of Object.values(cards)) {
    if (card.suspended) continue;

    const daysOverdue = daysBetween(card.nextReviewDate, today);

    if (daysOverdue >= OVERDUE_THRESHOLD_DAYS) {
      // Reset severely overdue card to due-today without compounding the interval
      updatedCards[card.id] = { ...card, nextReviewDate: today };
      needsSave = true;
      due.push(updatedCards[card.id]);
    } else if (daysOverdue >= 0) {
      due.push(card);
    }
  }

  if (needsSave) await saveCards(updatedCards);

  // Sort by EF ascending (weakest first) for cap prioritization
  due.sort((a, b) => a.ef - b.ef);

  return due.slice(0, settings.srsDailyReviewCap);
}

/**
 * Record a review response and update the card's SM-2 state.
 * Returns the updated card and whether it just became a leech.
 */
export async function recordReview(cardId: string, quality: number): Promise<ReviewResult> {
  const cards = await getCards();
  const card = cards[cardId];
  if (!card) throw new Error(`SR card not found: ${cardId}`);

  const updated = sm2Update(card, quality);
  let becameLeech = false;

  if (updated.incorrectCount >= LEECH_THRESHOLD && !updated.suspended) {
    // Suspend the card and move it to leeches
    updated.suspended = true;
    becameLeech = true;

    const leeches = await getLeeches();
    leeches[cardId] = updated;
    await saveLeeches(leeches);
  }

  cards[cardId] = updated;
  await saveCards(cards);

  return { card: updated, becameLeech };
}

/**
 * Get all suspended leech cards (for display in the popup or quiz generation).
 */
export async function getLeeches_(): Promise<SpacedRepetitionCard[]> {
  const leeches = await getLeeches();
  return Object.values(leeches);
}

/**
 * Tighten the SR interval for a topic that scored < 60% on a quiz.
 * Sets next review to tomorrow and drops the interval to 1.
 */
export async function tightenAfterPoorQuiz(cardId: string): Promise<void> {
  const cards = await getCards();
  const card = cards[cardId];
  if (!card) return;

  cards[cardId] = {
    ...card,
    interval: 1,
    nextReviewDate: addDays(localToday(), 1),
    // Slightly reduce EF to signal weak retention
    ef: Math.max(MIN_EF, card.ef - 0.2),
  };

  await saveCards(cards);
}
