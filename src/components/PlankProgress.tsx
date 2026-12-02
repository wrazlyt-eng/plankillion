import type { AnsweredQuestion } from '../types';
import { PLANK_SEGMENTS, QUESTIONS_PER_DAY, tier } from '../utils/scoring';
import { ScoreDisplay } from './ScoreDisplay';

const SYMBOL = { great: '✓', good: '~', rough: '!', bad: '✕' };

interface Props {
  current: number;
  answers: AnsweredQuestion[];
  score: number;
  plank: number;
}

export function PlankProgress({ current, answers, score, plank }: Props) {
  const fallen = plank >= PLANK_SEGMENTS;
  const dangerText = fallen ? 'Overboard!' : plank === 0 ? 'Safe' : plank <= 3 ? 'Wobbly' : plank <= 5 ? 'Danger' : 'On the edge';
  return (
    <section className="progress" aria-label="Game progress">
      <span className="q-count">Q {Math.min(current, QUESTIONS_PER_DAY)}/{QUESTIONS_PER_DAY}</span>
      <ol className="pips" aria-label="Question results">
        {Array.from({ length: QUESTIONS_PER_DAY }).map((_, i) => {
          const a = answers[i];
          const t = a ? tier(a.points) : null;
          const cls = t ?? (i + 1 === current ? 'current' : '');
          return (
            <li key={i} className={`pip ${cls}`} aria-label={a ? `Question ${i + 1}: ${a.points} points` : `Question ${i + 1}: ${i + 1 === current ? 'current' : 'not answered'}`}>
              {t ? SYMBOL[t] : ''}
            </li>
          );
        })}
      </ol>
      <span className="score-pill"><ScoreDisplay value={score} /> <small>pts</small></span>
      <div className="danger" aria-label={`Plank danger: ${dangerText}, ${Math.min(plank, PLANK_SEGMENTS)} of ${PLANK_SEGMENTS} steps`}>
        <span aria-hidden="true">Plank</span>
        <div className="danger-bar" aria-hidden="true">
          {Array.from({ length: PLANK_SEGMENTS }).map((_, i) => (
            <span key={i} className={`danger-seg${i < plank ? ` on${i >= 5 ? ' crit' : i >= 3 ? ' hot' : ''}` : ''}`} />
          ))}
        </div>
        <span aria-hidden="true">{dangerText}</span>
      </div>
    </section>
  );
}
