import { MAX_SCORE } from './scoring';

/** One pirate emoji per question, no spoilers. */
export function shareEmoji(points: number): string {
  if (points >= 800) return '💰'; // treasure
  if (points >= 600) return '⚓'; // steady
  if (points >= 400) return '🌊'; // rough waters
  return '🦈'; // shark bait
}

export interface ShareInput {
  puzzleNumber: number;
  points: number[];
  total: number;
  survived: boolean;
  streak: number;
  url: string;
}

export function buildShareText({ puzzleNumber, points, total, survived, streak, url }: ShareInput): string {
  const lines = [
    `🏴‍☠️ PLANKILLION #${String(puzzleNumber).padStart(3, '0')}`,
    '',
    points.map(shareEmoji).join(''),
    '',
    `${total.toLocaleString('en-US')} / ${MAX_SCORE.toLocaleString('en-US')}`,
    survived ? '⚓ Survived the plank!' : '☠️ Walked the plank!',
  ];
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  lines.push('', 'Can you survive?', url);
  return lines.join('\n');
}
