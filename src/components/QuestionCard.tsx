import type { PublicQuestion } from '../types';
import { TimelineSlider } from './TimelineSlider';

interface Props {
  question: PublicQuestion;
  value: number;
  onChange: (v: number) => void;
  onSubmit: () => void;
  submitting: boolean;
  error?: string | null;
}

export function QuestionCard({ question, value, onChange, onSubmit, submitting, error }: Props) {
  return (
    <section className="card" aria-labelledby="question-text">
      <span className="category">{question.category}</span>
      <h1 className="question-text" id="question-text">{question.text}</h1>
      <TimelineSlider
        min={Number(question.min)}
        max={Number(question.max)}
        step={Number(question.step)}
        format={question.format}
        value={value}
        onChange={onChange}
        disabled={submitting}
        label="Your guess"
      />
      {error && <p className="input-error" role="alert">{error}</p>}
      <button className="btn" type="button" onClick={onSubmit} disabled={submitting}>
        {submitting ? 'LOCKING IN…' : 'LOCK IN ME GUESS'}
      </button>
    </section>
  );
}
