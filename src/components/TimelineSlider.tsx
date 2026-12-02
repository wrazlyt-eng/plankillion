import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { TimelineFormat } from '../types';
import { clamp, fineStep, formatValue, parseInput, snap, tickLabel, ticks } from '../utils/timeline';

interface Props {
  min: number;
  max: number;
  step: number;
  format: TimelineFormat;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  /** after submission */
  reveal?: { guess: number; correct: number; uncertainty: number } | null;
  label: string;
}

export function TimelineSlider({ min, max, step, format, value, onChange, disabled, reveal, label }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const [typed, setTyped] = useState('');
  const [typeError, setTypeError] = useState('');
  const fine = fineStep(format, step);
  const pct = (v: number) => ((clamp(v, min, max) - min) / (max - min)) * 100;

  const valueFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return value;
      const r = el.getBoundingClientRect();
      const ratio = clamp((clientX - r.left) / r.width, 0, 1);
      return snap(min + ratio * (max - min), min, max, step);
    },
    [min, max, step, value],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    setDragging(true);
    onChange(valueFromClientX(e.clientX));
    trackRef.current?.querySelector<HTMLButtonElement>('.slider-handle')?.focus({ preventScroll: true });
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    onChange(valueFromClientX(e.clientX));
  };
  const endDrag = () => setDragging(false);

  const nudge = (delta: number) => {
    if (disabled) return;
    onChange(clamp(Number((value + delta).toFixed(4)), min, max));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const big = Math.max(step * 10, (max - min) / 20);
    const map: Record<string, number | 'min' | 'max'> = {
      ArrowLeft: -fine, ArrowDown: -fine, ArrowRight: fine, ArrowUp: fine,
      PageDown: -big, PageUp: big, Home: 'min', End: 'max',
    };
    const k = map[e.key];
    if (k === undefined) return;
    e.preventDefault();
    if (k === 'min') onChange(min);
    else if (k === 'max') onChange(max);
    else nudge(e.shiftKey ? k * 10 : k);
  };

  useEffect(() => { setTyped(''); setTypeError(''); }, [min, max, format]);

  const applyTyped = () => {
    if (!typed.trim()) return;
    const v = parseInput(typed, format);
    if (v === null) { setTypeError(format === 'year' ? 'Try something like 1969 or 44 BC.' : 'Enter millions of years, e.g. 66.'); return; }
    if (v < min || v > max) { setTypeError(`Pick between ${formatValue(min, format)} and ${formatValue(max, format)}.`); return; }
    setTypeError('');
    onChange(format === 'year' ? Math.round(v) : Number(v.toFixed(2)));
    setTyped('');
  };

  const tickValues = ticks(min, max, 4);
  const valueText = formatValue(value, format);

  return (
    <div>
      <div className="selected-year" aria-hidden="true">{reveal ? formatValue(reveal.guess, format) : valueText}</div>
      <div
        className={`slider${dragging ? ' dragging' : ''}`}
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="slider-track" />
        {tickValues.map((t) => (
          <span key={t} className="slider-tick" style={{ left: `${pct(t)}%` }} aria-hidden="true">{tickLabel(t, format)}</span>
        ))}
        {reveal ? (
          <>
            {reveal.uncertainty > 0 && (
              <span className="answer-zone" style={{
                left: `${pct(reveal.correct - reveal.uncertainty)}%`,
                width: `${Math.max(1, pct(reveal.correct + reveal.uncertainty) - pct(reveal.correct - reveal.uncertainty))}%`,
              }} />
            )}
            <span className="marker guess" style={{ left: `${pct(reveal.guess)}%` }}>
              <span className="flag-label">You</span><span className="stem" />
            </span>
            <span className="marker answer" style={{ left: `${pct(reveal.correct)}%` }}>
              <span className="flag-label">Answer</span><span className="stem" />
            </span>
          </>
        ) : (
          <button
            type="button"
            className="slider-handle"
            role="slider"
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            aria-valuetext={valueText}
            disabled={disabled}
            style={{ left: `${pct(value)}%` }}
            onKeyDown={onKeyDown}
          >
            <svg viewBox="0 0 44 52" aria-hidden="true">
              <path d="M22 50 L10 32 A14 14 0 1 1 34 32 Z" fill="#ebc467" stroke="#352c27" strokeWidth="3" strokeLinejoin="round" />
              <circle cx="22" cy="21" r="7" fill="#fff3c4" stroke="#352c27" strokeWidth="2.5" />
              <path d="M22 16 L22 26 M17 21 L27 21" stroke="#352c27" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
      <div className="slider-ends" aria-hidden="true">
        <span>{formatValue(min, format)}</span>
        <span>{formatValue(max, format)}</span>
      </div>

      {!reveal && (
        <>
          <div className="precision">
            <button type="button" className="nudge" onClick={() => nudge(-fine)} disabled={disabled} aria-label={`Earlier by ${fine === 1 ? 'one year' : `${fine} million years`}`}>−</button>
            <form className="type-box" onSubmit={(e) => { e.preventDefault(); applyTyped(); }}>
              <label className="sr-only" htmlFor="type-guess">Type an exact {format === 'year' ? 'year' : 'number of millions of years ago'}</label>
              <input
                id="type-guess"
                inputMode={format === 'year' ? 'text' : 'decimal'}
                autoComplete="off"
                placeholder={format === 'year' ? 'Type a year' : 'Millions of yrs'}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onBlur={applyTyped}
                disabled={disabled}
              />
            </form>
            <button type="button" className="nudge" onClick={() => nudge(fine)} disabled={disabled} aria-label={`Later by ${fine === 1 ? 'one year' : `${fine} million years`}`}>+</button>
          </div>
          {typeError && <p className="input-error" role="alert">{typeError}</p>}
        </>
      )}
    </div>
  );
}
