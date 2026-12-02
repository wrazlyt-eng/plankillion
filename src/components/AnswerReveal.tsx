import { useEffect, useRef } from 'react';
import type { AnsweredQuestion } from '../types';
import { accuracyLabel, QUESTIONS_PER_DAY, tier } from '../utils/scoring';
import { formatDistance, formatValue } from '../utils/timeline';
import { TimelineSlider } from './TimelineSlider';

interface Props {
  answer: AnsweredQuestion;
  fellNow: boolean;
  overboard: boolean;
  onNext: () => void;
}

export function AnswerReveal({ answer, fellNow, overboard, onNext }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus({ preventScroll: true }); }, [answer.order]);
  const t = tier(answer.points);
  const fmt = answer.format;
  const err = Number(answer.error);
  const last = answer.order >= QUESTIONS_PER_DAY;

  let plankNote = '';
  if (fellNow) plankNote = 'That last step was one too many. You fell into the sea, but you can keep answering from the water!';
  else if (overboard) plankNote = 'Still in the water. Every point still counts toward your score.';
  else if (answer.movement === 0) plankNote = 'You hold your ground on the plank.';
  else plankNote = `You shuffle ${answer.movement} step${answer.movement > 1 ? 's' : ''} toward the edge.`;

  return (
    <section className="card" aria-live="polite" aria-labelledby="verdict">
      <span className="category">{answer.category}</span>
      <h1 className="question-text">{answer.text}</h1>
      <TimelineSlider
        min={Number(answer.min)} max={Number(answer.max)} step={Number(answer.step)} format={fmt}
        value={Number(answer.guess)} onChange={() => undefined} disabled label="Your guess"
        reveal={{ guess: Number(answer.guess), correct: Number(answer.correct), uncertainty: Number(answer.uncertainty) }}
      />
      <div className="reveal-head">
        <span id="verdict" className={`verdict ${t}`}>{accuracyLabel(answer.points)}</span>
        <span className="points-badge">+{answer.points}</span>
      </div>
      <dl className="compare">
        <div><dt>Your guess</dt><dd>{formatValue(Number(answer.guess), fmt)}</dd></div>
        <div><dt>Answer</dt><dd>{answer.answerDisplay}</dd></div>
        <div><dt>Off by</dt><dd>{err === 0 ? 'Exact!' : formatDistance(err, fmt)}</dd></div>
      </dl>
      <p className="plank-note">{plankNote}</p>
      <p className="fact">{answer.explanation}</p>
      <p style={{ margin: '0 0 12px' }}>
        <a className="learn-more" href={answer.sourceUrl} target="_blank" rel="noopener noreferrer">Learn more ↗</a>
      </p>
      <button className="btn navy" type="button" onClick={onNext} ref={btn}>
        {last ? 'SEE ME RESULTS' : 'NEXT QUESTION'}
      </button>
    </section>
  );
}
