import type {ReviewItemRecord, SkillKey} from '../types/index.ts';

const INTERVAL_LADDER = [1, 3, 7, 14, 30];
const DAY_MS = 24 * 60 * 60 * 1000;

export function createReviewItem(params: {
  id: string;
  itemType: ReviewItemRecord['itemType'];
  refId: string;
  skill: SkillKey;
  fen: string;
  solutionUci: string;
  prompt: string;
  explanation: string;
}): ReviewItemRecord {
  const now = Date.now();
  return {
    ...params,
    intervalDays: 1,
    repetitions: 0,
    easeFactor: 2.5,
    dueAt: now + DAY_MS,
    lastResult: 'wrong',
    updatedAt: now,
  };
}

export function scheduleNextReview(
  item: ReviewItemRecord,
  succeeded: boolean,
): ReviewItemRecord {
  const now = Date.now();
  if (!succeeded) {
    return {
      ...item,
      repetitions: 0,
      intervalDays: 1,
      easeFactor: Math.max(1.3, Number((item.easeFactor - 0.2).toFixed(2))),
      dueAt: now + DAY_MS,
      lastResult: 'wrong',
      updatedAt: now,
    };
  }
  const nextReps = item.repetitions + 1;
  const ladderIdx = Math.min(INTERVAL_LADDER.length - 1, nextReps - 1);
  const intervalDays = INTERVAL_LADDER[ladderIdx];
  return {
    ...item,
    repetitions: nextReps,
    intervalDays,
    easeFactor: Math.min(3.0, Number((item.easeFactor + 0.08).toFixed(2))),
    dueAt: now + intervalDays * DAY_MS,
    lastResult: 'correct',
    updatedAt: now,
  };
}

export function getDueReviews(items: ReviewItemRecord[], now = Date.now()): ReviewItemRecord[] {
  return items
    .filter((i) => i.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt);
}
