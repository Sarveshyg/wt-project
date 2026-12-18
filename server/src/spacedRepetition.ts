export type RecallRating = 'again' | 'hard' | 'good' | 'easy';

export interface Sm2State {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
}

export interface Sm2Result extends Sm2State {
  confidence: number;
  nextReviewAt: Date;
}

const QUALITY_MAP: Record<RecallRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

const CONFIDENCE_MAP: Record<RecallRating, number> = {
  again: 15,
  hard: 55,
  good: 85,
  easy: 100,
};

export function computeSm2(current: Sm2State, rating: RecallRating, now = new Date()): Sm2Result {
  const quality = QUALITY_MAP[rating];
  let repetitions = current.repetitions || 0;
  let intervalDays = current.intervalDays || 0;
  let easeFactor = Number(current.easeFactor || 2.5);

  if (quality < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    if (repetitions === 0) intervalDays = 1;
    else if (repetitions === 1) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * easeFactor);
    repetitions += 1;
  }

  easeFactor = Number(
    Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2),
  );

  const nextReviewAt = new Date(now.getTime() + intervalDays * 86400000);
  return {
    intervalDays,
    easeFactor,
    repetitions,
    confidence: CONFIDENCE_MAP[rating],
    nextReviewAt,
  };
}
