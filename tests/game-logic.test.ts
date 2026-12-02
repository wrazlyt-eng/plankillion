import { describe, expect, it } from 'vitest';
import { accuracyLabel, calcPoints, MAX_SCORE, plankMove, scoreTitle } from '../src/utils/scoring';
import {
  astronomicalToHistorical, formatDistance, formatValue, historicalToAstronomical, neutralStart, parseInput, snap, ticks,
} from '../src/utils/timeline';
import { buildShareText, shareEmoji } from '../src/utils/share';
import { humanToRow, normalizeImport, parseCsv, rowToHuman } from '../src/services/admin';

describe('scoring formula', () => {
  it('matches the spec example with a 25-year threshold', () => {
    expect(calcPoints(0, 0, 25)).toBe(1000);
    expect(calcPoints(1, 0, 25)).toBe(960);
    expect(calcPoints(5, 0, 25)).toBe(800);
    expect(calcPoints(10, 0, 25)).toBe(600);
    expect(calcPoints(20, 0, 25)).toBe(200);
    expect(calcPoints(25, 0, 25)).toBe(0);
    expect(calcPoints(400, 0, 25)).toBe(0);
  });
  it('gives full marks inside the accepted uncertainty', () => {
    expect(calcPoints(30, 60, 600)).toBe(1000);
    expect(calcPoints(120, 60, 600)).toBe(900);
  });
  it('normalizes by scale: 5 million years off a dinosaur question is fine', () => {
    expect(calcPoints(5, 1, 60)).toBe(933);
  });
  it('never leaves 0..1000', () => {
    for (const e of [-50, 0, 3.3, 1e9]) {
      const p = calcPoints(e, 0, 10);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1000);
    }
  });
  it('max score is 6,000 for six questions', () => expect(MAX_SCORE).toBe(6000));
});

describe('plank movement', () => {
  it('follows the bands', () => {
    expect(plankMove(1000)).toBe(0);
    expect(plankMove(800)).toBe(0);
    expect(plankMove(799)).toBe(1);
    expect(plankMove(600)).toBe(1);
    expect(plankMove(599)).toBe(2);
    expect(plankMove(400)).toBe(2);
    expect(plankMove(399)).toBe(3);
    expect(plankMove(200)).toBe(3);
    expect(plankMove(199)).toBe(4);
    expect(plankMove(0)).toBe(4);
  });
  it('two awful answers put the pirate in the sea', () => {
    expect(plankMove(0) + plankMove(50)).toBeGreaterThanOrEqual(8);
  });
  it('labels', () => {
    expect(accuracyLabel(960)).toBe('Dead On!');
    expect(accuracyLabel(850)).toBe("Captain's Guess!");
    expect(accuracyLabel(100)).toBe('Shark Bait!');
    expect(scoreTitle(5500)).toBe('Pirate Legend');
    expect(scoreTitle(1000)).toBe('Shark Bait');
  });
});

describe('BC / AD timeline', () => {
  it('has no year zero', () => {
    expect(historicalToAstronomical(1)).toBe(1);
    expect(historicalToAstronomical(-1)).toBe(0);
    expect(historicalToAstronomical(-44)).toBe(-43);
    expect(astronomicalToHistorical(0)).toBe(-1);
    expect(astronomicalToHistorical(-43)).toBe(-44);
    expect(() => historicalToAstronomical(0)).toThrow();
  });
  it('1 BC to AD 1 is one year apart', () => {
    expect(historicalToAstronomical(1) - historicalToAstronomical(-1)).toBe(1);
  });
  it('formats years', () => {
    expect(formatValue(1969, 'year')).toBe('1969');
    expect(formatValue(79, 'year')).toBe('AD 79');
    expect(formatValue(0, 'year')).toBe('1 BC');
    expect(formatValue(-2599, 'year')).toBe('2600 BC');
  });
  it('formats deep time', () => {
    expect(formatValue(-66, 'mya')).toBe('66 million years ago');
    expect(formatValue(-4540, 'mya')).toBe('4.54 billion years ago');
    expect(formatValue(-66, 'mya', true)).toBe('66 mya');
    expect(formatDistance(2.5, 'mya')).toBe('2.5 million years');
    expect(formatDistance(1, 'year')).toBe('1 year');
  });
  it('parses typed guesses', () => {
    expect(parseInput('1969', 'year')).toBe(1969);
    expect(parseInput('44 BC', 'year')).toBe(-43);
    expect(parseInput('AD 79', 'year')).toBe(79);
    expect(parseInput('-753', 'year')).toBe(-752);
    expect(parseInput('0', 'year')).toBeNull();
    expect(parseInput('66', 'mya')).toBe(-66);
    expect(parseInput('4.5b', 'mya')).toBe(-4500);
    expect(parseInput('banana', 'year')).toBeNull();
  });
  it('snaps and starts neutral', () => {
    expect(snap(1234.4, 1000, 2026, 1)).toBe(1234);
    expect(snap(-10000, -3999, 500, 10)).toBe(-3999);
    expect(neutralStart(1900, 2026, 1)).toBe(1963);
    expect(ticks(1900, 2026, 4).length).toBeGreaterThan(1);
  });
});

describe('share text', () => {
  it('uses pirate emoji and no answers', () => {
    const text = buildShareText({ puzzleNumber: 7, points: [1000, 700, 450, 100, 820, 0], total: 3070, survived: false, streak: 4, url: 'https://plankillion.netlify.app' });
    expect(text).toContain('PLANKILLION #007');
    expect(text).toContain('💰⚓🌊🦈💰🦈');
    expect(text).toContain('3,070 / 6,000');
    expect(text).toContain('Walked the plank');
    expect(text).toContain('4-day streak');
    expect(shareEmoji(800)).toBe('💰');
  });
});

describe('admin conversions', () => {
  it('round-trips a BC question', () => {
    const row = humanToRow({
      question_text: 'Test question about Caesar?', category: 'Ancient Civilizations', difficulty: 2, format: 'year',
      answer: -44, min: -1000, max: 1000, step: 5, threshold: 250, uncertainty: 0, explanation: 'x', source_url: 'https://e.com',
    });
    expect(row.correct_value).toBe(-43);
    expect(row.timeline_min).toBe(-999);
    expect(row.answer_display).toBe('44 BC');
    const h = rowToHuman(row);
    expect(h.answer).toBe(-44);
    expect(h.min).toBe(-1000);
  });
  it('rejects year zero', () => {
    expect(() => humanToRow({ question_text: 'x', category: 'x', difficulty: 1, format: 'year', answer: 0, min: -10, max: 10, step: 1, threshold: 5, uncertainty: 0, explanation: '', source_url: '' })).toThrow();
  });
  it('parses CSV with quotes', () => {
    const rows = parseCsv('question_text,category,difficulty,format,answer,min,max,step,threshold,uncertainty,explanation,source_url\n"When, exactly?",Music,2,year,1969,1900,2026,1,25,0,"A ""quoted"" fact",https://e.com\n');
    expect(rows).toHaveLength(1);
    expect(rows[0].question_text).toBe('When, exactly?');
    expect(rows[0].explanation).toBe('A "quoted" fact');
    const [r] = normalizeImport(rows);
    expect(r.correct_value).toBe(1969);
    expect(r.verification_status).toBe('pending');
  });
});
