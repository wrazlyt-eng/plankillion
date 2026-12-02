import { useEffect, useState } from 'react';

/** Counts down to the next puzzle. `target` comes from the server (next midnight Eastern, DST-safe).
 *  `skewMs` corrects for a device clock that is off. */
export function CountdownTimer({ target, skewMs, onDone }: { target: string; skewMs: number; onDone?: () => void }) {
  const end = new Date(target).getTime();
  const [now, setNow] = useState(() => Date.now() + skewMs);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + skewMs), 1000);
    return () => clearInterval(id);
  }, [skewMs]);
  const left = Math.max(0, end - now);
  useEffect(() => { if (left === 0) onDone?.(); }, [left, onDone]);
  const h = Math.floor(left / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <div className="countdown" role="timer" aria-label={`Next puzzle in ${h} hours ${m} minutes`}>
      Next puzzle sets sail in
      <span className="time">{pad(h)}:{pad(m)}:{pad(s)}</span>
    </div>
  );
}
