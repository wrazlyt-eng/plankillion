import type { TimelineFormat } from '../types';

/**
 * Year questions are stored in astronomical numbering: 1 AD = 1, 1 BC = 0, 2 BC = -1.
 * That keeps distances across the BC/AD boundary correct (1 BC to 1 AD is one year)
 * while the UI never shows a "year zero".
 *
 * "mya" questions store millions of years ago as negative numbers (66 mya = -66),
 * so older is always further left on the timeline.
 */

/** Historical year (positive AD, negative BC, no zero) to astronomical. */
export function historicalToAstronomical(year: number): number {
  if (year === 0) throw new Error('There is no year 0');
  return year > 0 ? year : year + 1;
}

/** Astronomical year to historical year (positive AD, negative BC, never 0). */
export function astronomicalToHistorical(astro: number): number {
  return astro > 0 ? astro : astro - 1;
}

function trimNumber(n: number, maxDecimals = 2): string {
  return Number(n.toFixed(maxDecimals)).toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
}

/** Human label for a value on a given timeline. */
export function formatValue(value: number, format: TimelineFormat, compact = false): string {
  if (format === 'year') {
    const y = astronomicalToHistorical(Math.round(value));
    if (y < 0) return `${Math.abs(y)} BC`;
    // Use "AD" only where it's needed to avoid confusion with BC dates
    return y < 1000 ? `AD ${y}` : String(y);
  }
  const mya = Math.abs(value);
  if (mya === 0) return 'Today';
  if (mya >= 1000) {
    const b = trimNumber(mya / 1000, 2);
    return compact ? `${b} bya` : `${b} billion years ago`;
  }
  const m = trimNumber(mya, 1);
  return compact ? `${m} mya` : `${m} million years ago`;
}

/** Difference between two values in natural words, e.g. "12 years" or "3.5 million years". */
export function formatDistance(diff: number, format: TimelineFormat): string {
  const d = Math.abs(diff);
  if (format === 'year') return `${trimNumber(d, 0)} year${d === 1 ? '' : 's'}`;
  if (d >= 1000) return `${trimNumber(d / 1000, 2)} billion years`;
  return `${trimNumber(d, 1)} million years`;
}

/** Snap to the slider grid anchored at min, clamped into range. */
export function snap(value: number, min: number, max: number, step: number): number {
  const steps = Math.round((value - min) / step);
  const v = min + steps * step;
  return clamp(Number(v.toFixed(4)), min, max);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Smallest adjustment for the +/- buttons: single years, or 0.1 million years. */
export function fineStep(format: TimelineFormat, step: number): number {
  if (format === 'year') return 1;
  return Math.min(step, step >= 10 ? 1 : 0.1);
}

/** Neutral starting point: the middle of the range, snapped. Reveals nothing about the answer. */
export function neutralStart(min: number, max: number, step: number): number {
  return snap((min + max) / 2, min, max, step);
}

/** Evenly spaced, nicely rounded tick values for the timeline. */
export function ticks(min: number, max: number, count = 5): number[] {
  const span = max - min;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) ?? raw;
  const out: number[] = [];
  const start = Math.ceil(min / nice) * nice;
  for (let v = start; v <= max + 1e-9; v += nice) {
    if (v > min + span * 0.04 && v < max - span * 0.04) out.push(Number(v.toFixed(4)));
  }
  return out;
}

/** Tick label: astronomical values look odd as ticks, so label the nearest round historical year. */
export function tickLabel(value: number, format: TimelineFormat): string {
  return formatValue(value, format, true);
}

/**
 * Parse what a player types into the precise-entry box.
 * Accepts "1969", "2560 BC", "-2560", "AD 79", "66" (mya), "4.5b" / "4500" (mya).
 * Returns an internal value or null.
 */
export function parseInput(text: string, format: TimelineFormat): number | null {
  const t = text.trim().toLowerCase().replace(/,/g, '');
  if (!t) return null;
  if (format === 'year') {
    const m = t.match(/^(ad\s*)?(-?\d+)\s*(bc|bce|ad|ce)?$/);
    if (!m) return null;
    let y = parseInt(m[2], 10);
    if (y === 0) return null;
    const era = m[3];
    if (era === 'bc' || era === 'bce') y = -Math.abs(y);
    return historicalToAstronomical(y);
  }
  const m = t.match(/^(\d+(?:\.\d+)?)\s*(b|bya|billion|m|mya|million)?/);
  if (!m) return null;
  let mya = parseFloat(m[1]);
  if (m[2] && m[2].startsWith('b')) mya *= 1000;
  return -mya;
}
