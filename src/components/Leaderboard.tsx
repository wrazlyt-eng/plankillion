import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fetchLeaderboard, setPirateName, type LeaderboardData } from '../services/api';
import { MAX_SCORE } from '../utils/scoring';

export function Leaderboard({ puzzleNumber }: { puzzleNumber: number }) {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await fetchLeaderboard(puzzleNumber);
      if (d.error) { setError(d.message || 'Could not load the leaderboard.'); return; }
      setData(d);
      setError('');
    } catch {
      setError('Could not reach the leaderboard. Check your connection.');
    }
  }, [puzzleNumber]);

  useEffect(() => { void load(); }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNameError('');
    try {
      const r = await setPirateName(name);
      if (r.error) { setNameError(r.message || 'That name won\'t do.'); return; }
      setEditing(false);
      await load();
    } catch {
      setNameError('Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="board" aria-labelledby="board-title">
      <div className="board-head">
        <h2 id="board-title">Today's Crew</h2>
        {data && <span className="board-count">{data.totalPlayers} {data.totalPlayers === 1 ? 'pirate' : 'pirates'}</span>}
      </div>

      {error && (
        <p className="fine">{error} <button type="button" className="link-btn" onClick={load}>Retry</button></p>
      )}
      {!data && !error && <p className="fine">Unrolling the scroll…</p>}

      {data && (
        <>
          {data.you && (
            <div className="board-you">
              {editing ? (
                <form onSubmit={save} className="name-form">
                  <label className="sr-only" htmlFor="pirate-name">Your pirate name</label>
                  <input id="pirate-name" value={name} maxLength={24} autoFocus onChange={(e) => setName(e.target.value)} />
                  <button type="submit" className="link-btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                  <button type="button" className="link-btn" onClick={() => setEditing(false)}>Cancel</button>
                </form>
              ) : (
                <p>
                  You're <b>#{data.you.rank}</b> of {data.totalPlayers} as <b>{data.you.name}</b>{' '}
                  <button type="button" className="link-btn" onClick={() => { setName(data.you!.name); setEditing(true); }}>Rename</button>
                </p>
              )}
              {nameError && <p className="input-error" role="alert">{nameError}</p>}
            </div>
          )}
          <ol className="board-list">
            {data.top.map((r, i) => (
              <li key={i} className={r.isYou ? 'you' : ''}>
                <span className="b-rank">{r.rank}</span>
                <span className="b-name">{r.name}{r.isYou ? ' (you)' : ''}</span>
                <span className="b-surv" aria-label={r.survived ? 'Survived' : 'Fell overboard'}>{r.survived ? '⚓' : '☠️'}</span>
                <span className="b-score">{r.score.toLocaleString('en-US')}</span>
              </li>
            ))}
          </ol>
          {data.you && data.you.rank > 20 && (
            <p className="fine">Your score: {data.you.score.toLocaleString('en-US')} / {MAX_SCORE.toLocaleString('en-US')}</p>
          )}
        </>
      )}
    </section>
  );
}
