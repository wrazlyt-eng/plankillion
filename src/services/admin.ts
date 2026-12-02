import { rpc } from './api';
import { astronomicalToHistorical, historicalToAstronomical } from '../utils/timeline';
import type { TimelineFormat } from '../types';

export interface QuestionRow {
  id?: number;
  question_text: string;
  category: string;
  difficulty: number;
  correct_value: number;
  accepted_uncertainty: number;
  timeline_min: number;
  timeline_max: number;
  timeline_step: number;
  timeline_format: TimelineFormat;
  scoring_threshold: number;
  answer_display: string;
  explanation: string;
  source_url: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  active: boolean;
  times_scheduled?: number;
  times_answered?: number;
  avg_points?: number | null;
}

/** Fields as an editor types them: years as historical years (negative = BC), prehistory as millions of years ago. */
export interface HumanQuestion {
  question_text: string;
  category: string;
  difficulty: number;
  format: TimelineFormat;
  answer: number;
  min: number;
  max: number;
  step: number;
  threshold: number;
  uncertainty: number;
  answer_display?: string;
  explanation: string;
  source_url: string;
  verification_status?: 'pending' | 'verified' | 'rejected';
  active?: boolean;
}

const toInternal = (v: number, f: TimelineFormat) => (f === 'year' ? historicalToAstronomical(v) : -Math.abs(v));
const toHuman = (v: number, f: TimelineFormat) => (f === 'year' ? astronomicalToHistorical(v) : Math.abs(v));

export function defaultDisplay(answer: number, f: TimelineFormat, uncertainty: number): string {
  const c = uncertainty > 0 ? 'c. ' : '';
  if (f === 'mya') return answer >= 1000 ? `${c}${Number((answer / 1000).toFixed(2))} billion years ago` : `${c}${answer} million years ago`;
  if (answer < 0) return `${c}${-answer} BC`;
  return answer < 1000 ? `${c}AD ${answer}` : `${c}${answer}`;
}

export function humanToRow(h: HumanQuestion, id?: number): QuestionRow {
  if (h.format === 'year' && (h.answer === 0 || h.min === 0 || h.max === 0)) throw new Error('There is no year 0. Use 1 (AD 1) or -1 (1 BC).');
  let min = toInternal(h.min, h.format);
  let max = toInternal(h.max, h.format);
  if (min > max) [min, max] = [max, min];
  return {
    id,
    question_text: h.question_text.trim(),
    category: h.category.trim(),
    difficulty: Number(h.difficulty),
    correct_value: toInternal(h.answer, h.format),
    accepted_uncertainty: Number(h.uncertainty) || 0,
    timeline_min: min,
    timeline_max: max,
    timeline_step: Number(h.step),
    timeline_format: h.format,
    scoring_threshold: Number(h.threshold),
    answer_display: h.answer_display?.trim() || defaultDisplay(h.answer, h.format, Number(h.uncertainty) || 0),
    explanation: h.explanation.trim(),
    source_url: h.source_url.trim(),
    verification_status: h.verification_status ?? 'pending',
    active: h.active ?? true,
  };
}

export function rowToHuman(r: QuestionRow): HumanQuestion {
  const f = r.timeline_format;
  const a = toHuman(Number(r.timeline_min), f);
  const b = toHuman(Number(r.timeline_max), f);
  return {
    question_text: r.question_text, category: r.category, difficulty: r.difficulty, format: f,
    answer: toHuman(Number(r.correct_value), f), min: Math.min(a, b), max: Math.max(a, b),
    step: Number(r.timeline_step), threshold: Number(r.scoring_threshold), uncertainty: Number(r.accepted_uncertainty),
    answer_display: r.answer_display, explanation: r.explanation, source_url: r.source_url,
    verification_status: r.verification_status, active: r.active,
  };
}

/** Minimal CSV parser supporting quoted fields, commas and newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

/** Accepts internal rows (with correct_value) or editor-style rows (with answer). */
export function normalizeImport(items: Record<string, unknown>[]): QuestionRow[] {
  return items.map((it, i) => {
    try {
      if (it.correct_value !== undefined && it.correct_value !== '') {
        const r = it as unknown as QuestionRow;
        return { ...r, active: r.active === undefined ? true : String(r.active) !== 'false' } as QuestionRow;
      }
      const n = (k: string) => Number(it[k]);
      return humanToRow({
        question_text: String(it.question_text ?? ''), category: String(it.category ?? ''), difficulty: n('difficulty'),
        format: (String(it.format ?? 'year') as TimelineFormat), answer: n('answer'), min: n('min'), max: n('max'),
        step: n('step') || 1, threshold: n('threshold'), uncertainty: n('uncertainty') || 0,
        answer_display: it.answer_display ? String(it.answer_display) : undefined, explanation: String(it.explanation ?? ''),
        source_url: String(it.source_url ?? ''),
        verification_status: (it.verification_status as HumanQuestion['verification_status']) || 'pending',
      });
    } catch (e) {
      throw new Error(`Row ${i + 1}: ${(e as Error).message}`);
    }
  });
}

type AdminResp<T> = T & { error?: string; message?: string };

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await rpc<AdminResp<T>>(fn, args, 30000);
  if (res && res.error) throw new Error(res.message || res.error);
  return res;
}

export const adminApi = (key: string) => ({
  check: () => call<{ ok: boolean }>('admin_check', { p_key: key }),
  questions: () => call<{ questions: QuestionRow[] }>('admin_questions', { p_key: key }),
  save: (q: QuestionRow) => call<{ id: number }>('admin_save_question', { p_key: key, p_question: q }),
  remove: (id: number) => call<{ result: string }>('admin_delete_question', { p_key: key, p_id: id }),
  importRows: (rows: QuestionRow[]) => call<{ imported: number; errors: { row: number; message: string }[] }>('admin_import_questions', { p_key: key, p_rows: rows }),
  schedule: (days: number) => call<{ created: number }>('admin_schedule', { p_key: key, p_days: days }),
  puzzles: (from: string | null, limit: number) => call<{ puzzles: AdminPuzzle[] }>('admin_puzzles', { p_key: key, p_from: from, p_limit: limit }),
  setPuzzle: (date: string, ids: number[]) => call<{ puzzle_id: number }>('admin_set_puzzle', { p_key: key, p_date: date, p_question_ids: ids }),
  status: () => call<ContentStatus>('admin_content_status', { p_key: key }),
  analytics: (days: number) => call<Analytics>('admin_analytics', { p_key: key, p_days: days }),
});

export interface AdminPuzzle {
  id: number; puzzle_number: number; puzzle_date: string; status: string; players: number;
  questions: { order: number; id: number; text: string; category: string; difficulty: number; answer: string }[] | null;
}
export interface ContentStatus {
  today: string; todayPuzzleNumber: number; lastScheduledDate: string | null; daysScheduledAhead: number;
  verifiedQuestions: number; unusedVerifiedQuestions: number; daysOfUnusedContent: number;
  totalDaysOfFreshContent: number; low: boolean;
}
export interface Analytics {
  daily: { date: string; puzzle_number: number; players: number; completed: number; completion_rate: number | null; survival_rate: number | null; avg_score: number | null }[];
  totals: { players: number; returningPlayers: number; sessions: number; completed: number };
  hardestQuestions: { id: number; question_text: string; category: string; answers: number; avg_points: number; avg_error: number }[];
  questionAccuracy: { id: number; question_text: string; answers: number; avg_accuracy_pct: number }[];
}
