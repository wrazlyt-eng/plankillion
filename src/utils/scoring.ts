/** Mirrors public._calc_points in the database. The server is the source of truth;
 *  this copy powers the admin "test scoring" tool and unit tests. */
export function calcPoints(error: number, uncertainty: number, threshold: number): number {
  const effective = Math.max(0, Math.abs(error) - uncertainty);
  const accuracy = Math.max(0, 1 - effective / threshold);
  return Math.min(1000, Math.max(0, Math.round(1000 * accuracy)));
}

/** Mirrors public._plank_move. */
export function plankMove(points: number): number {
  if (points >= 800) return 0;
  if (points >= 600) return 1;
  if (points >= 400) return 2;
  if (points >= 200) return 3;
  return 4;
}

export const QUESTIONS_PER_DAY = 6;
export const MAX_SCORE = QUESTIONS_PER_DAY * 1000;
export const PLANK_SEGMENTS = 8;

export function accuracyLabel(points: number): string {
  if (points >= 950) return 'Dead On!';
  if (points >= 800) return "Captain's Guess!";
  if (points >= 600) return 'Smooth Sailing!';
  if (points >= 400) return 'Rough Waters!';
  if (points >= 200) return 'Dangerous Waters!';
  return 'Shark Bait!';
}

export type Tier = 'great' | 'good' | 'rough' | 'bad';
export function tier(points: number): Tier {
  if (points >= 800) return 'great';
  if (points >= 600) return 'good';
  if (points >= 400) return 'rough';
  return 'bad';
}

export function scoreTitle(total: number): string {
  if (total >= 5400) return 'Pirate Legend';
  if (total >= 4800) return 'Captain';
  if (total >= 3900) return 'First Mate';
  if (total >= 3000) return 'Deckhand';
  if (total >= 1800) return 'Landlubber';
  return 'Shark Bait';
}
