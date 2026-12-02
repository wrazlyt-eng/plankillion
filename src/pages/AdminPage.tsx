import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  adminApi, defaultDisplay, humanToRow, normalizeImport, parseCsv, rowToHuman,
  type AdminPuzzle, type Analytics, type ContentStatus, type HumanQuestion, type QuestionRow,
} from '../services/admin';
import { calcPoints, plankMove } from '../utils/scoring';
import { formatValue, parseInput } from '../utils/timeline';
import { TimelineSlider } from '../components/TimelineSlider';
import '../styles/admin.css';

const SESSION_KEY = 'plankillion.adminKey';
const CATEGORIES = [
  'Ancient Civilizations', 'World History', 'American History', 'Dinosaurs & Prehistoric Life', 'Scientific Discoveries',
  'Inventions', 'Technology', 'Pop Culture', 'Movies & Entertainment', 'Music', 'Sports History', 'Famous People',
  'Exploration', 'Architecture', 'Historical Disasters', 'Space Exploration', 'Companies & Brands',
];
type Tab = 'dashboard' | 'questions' | 'schedule' | 'import' | 'scoring';

export function AdminPage() {
  const [key, setKey] = useState<string>(() => sessionStorage.getItem(SESSION_KEY) ?? '');
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(Boolean(key));
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState<Tab>('dashboard');
  const api = useMemo(() => adminApi(key), [key]);

  useEffect(() => {
    document.title = 'Plankillion Admin';
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (!key || authed) return;
    setChecking(true);
    api.check().then(() => setAuthed(true)).catch((e) => { setLoginError((e as Error).message); sessionStorage.removeItem(SESSION_KEY); })
      .finally(() => setChecking(false));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = String(new FormData(e.currentTarget).get('key') ?? '');
    setLoginError('');
    sessionStorage.setItem(SESSION_KEY, v);
    setAuthed(false);
    setKey(v);
  };
  const logout = () => { sessionStorage.removeItem(SESSION_KEY); setKey(''); setAuthed(false); };

  if (!authed) {
    return (
      <div className="admin">
        <h1>Plankillion Admin</h1>
        <form className="admin-card login" onSubmit={login}>
          <label htmlFor="key">Admin passphrase</label>
          <input id="key" name="key" type="password" autoComplete="current-password" required minLength={12} />
          <button type="submit" disabled={checking}>{checking ? 'Checking…' : 'Sign in'}</button>
          {loginError && <p className="err">{loginError}</p>}
          <p className="muted">Access is checked on the server for every action. Set the passphrase in the Supabase SQL editor (see README).</p>
        </form>
      </div>
    );
  }

  return (
    <div className="admin">
      <header className="admin-head">
        <h1>Plankillion Admin</h1>
        <nav>
          {(['dashboard', 'questions', 'schedule', 'import', 'scoring'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
          <button onClick={logout}>Sign out</button>
        </nav>
      </header>
      {tab === 'dashboard' && <Dashboard api={api} />}
      {tab === 'questions' && <Questions api={api} />}
      {tab === 'schedule' && <Schedule api={api} />}
      {tab === 'import' && <Import api={api} />}
      {tab === 'scoring' && <ScoringLab />}
    </div>
  );
}

type Api = ReturnType<typeof adminApi>;

function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const run = useCallback(() => {
    setLoading(true);
    fn().then((d) => { setData(d); setError(''); }).catch((e) => setError((e as Error).message)).finally(() => setLoading(false));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { run(); }, [run]);
  return { data, error, loading, reload: run };
}

// ---------------------------------------------------------------- dashboard
function Dashboard({ api }: { api: Api }) {
  const status = useAsync<ContentStatus>(() => api.status(), [api]);
  const analytics = useAsync<Analytics>(() => api.analytics(14), [api]);
  const s = status.data, a = analytics.data;
  const returning = a && a.totals.players ? Math.round((100 * a.totals.returningPlayers) / a.totals.players) : 0;
  return (
    <>
      <section className="admin-card">
        <h2>Content supply</h2>
        {status.error && <p className="err">{status.error}</p>}
        {s && (
          <>
            {s.low && <p className="warn">Supply is running low: fewer than 21 days of fresh puzzles. Add more verified questions.</p>}
            <div className="kpis">
              <Kpi n={`#${s.todayPuzzleNumber}`} l={`Today (${s.today})`} />
              <Kpi n={s.daysScheduledAhead} l="Days scheduled ahead" />
              <Kpi n={s.verifiedQuestions} l="Verified questions" />
              <Kpi n={s.unusedVerifiedQuestions} l="Never used" />
              <Kpi n={s.totalDaysOfFreshContent} l="Days of fresh content left" />
            </div>
          </>
        )}
      </section>
      <section className="admin-card">
        <h2>Players (last 14 days)</h2>
        {analytics.error && <p className="err">{analytics.error}</p>}
        {a && (
          <>
            <div className="kpis">
              <Kpi n={a.totals.players} l="Unique players (all time)" />
              <Kpi n={a.totals.completed} l="Completed games" />
              <Kpi n={`${a.totals.sessions ? Math.round((100 * a.totals.completed) / a.totals.sessions) : 0}%`} l="Completion rate" />
              <Kpi n={`${returning}%`} l="Returning players" />
            </div>
            <table>
              <thead><tr><th>Date</th><th>#</th><th>Players</th><th>Completed</th><th>Completion</th><th>Survival</th><th>Avg score</th></tr></thead>
              <tbody>
                {a.daily.map((d) => (
                  <tr key={d.date}><td>{d.date}</td><td>{d.puzzle_number}</td><td>{d.players}</td><td>{d.completed}</td>
                    <td>{d.completion_rate ?? '–'}%</td><td>{d.survival_rate ?? '–'}%</td><td>{d.avg_score ?? '–'}</td></tr>
                ))}
              </tbody>
            </table>
            <h3>Hardest questions</h3>
            {a.hardestQuestions.length === 0 ? <p className="muted">No answers yet.</p> : (
              <table>
                <thead><tr><th>Question</th><th>Answers</th><th>Avg points</th></tr></thead>
                <tbody>{a.hardestQuestions.map((h) => <tr key={h.id}><td>{h.question_text}</td><td>{h.answers}</td><td>{h.avg_points}</td></tr>)}</tbody>
              </table>
            )}
          </>
        )}
      </section>
    </>
  );
}

const Kpi = ({ n, l }: { n: number | string; l: string }) => <div className="kpi"><b>{n}</b><span>{l}</span></div>;

// ---------------------------------------------------------------- questions
const BLANK: HumanQuestion = {
  question_text: '', category: 'World History', difficulty: 2, format: 'year', answer: 1900, min: 1000, max: 2026,
  step: 1, threshold: 100, uncertainty: 0, explanation: '', source_url: 'https://', verification_status: 'pending', active: true,
};

function Questions({ api }: { api: Api }) {
  const list = useAsync(() => api.questions(), [api]);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState<{ id?: number; h: HumanQuestion } | null>(null);
  const [msg, setMsg] = useState('');
  const rows = (list.data?.questions ?? []).filter((q) =>
    !filter || `${q.id} ${q.question_text} ${q.category} ${q.verification_status}`.toLowerCase().includes(filter.toLowerCase()));

  const remove = async (q: QuestionRow) => {
    if (!confirm(`Delete or deactivate question #${q.id}?\n\n${q.question_text}`)) return;
    try { const r = await api.remove(q.id!); setMsg(`Question #${q.id} ${r.result}.`); list.reload(); }
    catch (e) { setMsg((e as Error).message); }
  };

  if (editing) {
    return <QuestionEditor api={api} initial={editing} onDone={(m) => { setEditing(null); setMsg(m); list.reload(); }} />;
  }
  return (
    <section className="admin-card">
      <div className="row">
        <h2>Questions ({list.data?.questions.length ?? '…'})</h2>
        <button onClick={() => setEditing({ h: { ...BLANK } })}>+ Add question</button>
      </div>
      {msg && <p className="ok">{msg}</p>}
      {list.error && <p className="err">{list.error}</p>}
      <input placeholder="Search…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <table>
        <thead><tr><th>#</th><th>Question</th><th>Category</th><th>Diff</th><th>Answer</th><th>Status</th><th>Used</th><th>Avg pts</th><th /></tr></thead>
        <tbody>
          {rows.map((q) => (
            <tr key={q.id} className={q.active ? '' : 'inactive'}>
              <td>{q.id}</td>
              <td>{q.question_text}</td>
              <td>{q.category}</td>
              <td>{q.difficulty}</td>
              <td>{q.answer_display}</td>
              <td>{q.verification_status}{q.active ? '' : ' (inactive)'}</td>
              <td>{q.times_scheduled}</td>
              <td>{q.avg_points ?? '–'}</td>
              <td className="actions">
                <button onClick={() => setEditing({ id: q.id, h: rowToHuman(q) })}>Edit</button>
                <button className="danger" onClick={() => remove(q)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function QuestionEditor({ api, initial, onDone }: { api: Api; initial: { id?: number; h: HumanQuestion }; onDone: (msg: string) => void }) {
  const [h, setH] = useState<HumanQuestion>(initial.h);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState<number | null>(null);
  const set = <K extends keyof HumanQuestion>(k: K, v: HumanQuestion[K]) => setH((x) => ({ ...x, [k]: v }));
  let row: QuestionRow | null = null;
  let rowErr = '';
  try { row = humanToRow(h, initial.id); } catch (e) { rowErr = (e as Error).message; }

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!row) return setErr(rowErr);
    try { const r = await api.save(row); onDone(`Saved question #${r.id}.`); } catch (e2) { setErr((e2 as Error).message); }
  };
  const unit = h.format === 'year' ? 'year (negative = BC)' : 'million years ago';

  return (
    <form className="admin-card editor" onSubmit={save}>
      <h2>{initial.id ? `Edit question #${initial.id}` : 'New question'}</h2>
      <label>Question<textarea required value={h.question_text} onChange={(e) => set('question_text', e.target.value)} /></label>
      <div className="grid">
        <label>Category<select value={h.category} onChange={(e) => set('category', e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>Difficulty (1–5)<input type="number" min={1} max={5} value={h.difficulty} onChange={(e) => set('difficulty', Number(e.target.value))} /></label>
        <label>Timeline format<select value={h.format} onChange={(e) => set('format', e.target.value as HumanQuestion['format'])}>
          <option value="year">Year (BC/AD)</option><option value="mya">Millions of years ago</option></select></label>
        <label>Correct answer ({unit})<input type="number" step="any" value={h.answer} onChange={(e) => set('answer', Number(e.target.value))} /></label>
        <label>Timeline start ({unit})<input type="number" step="any" value={h.min} onChange={(e) => set('min', Number(e.target.value))} /></label>
        <label>Timeline end ({unit})<input type="number" step="any" value={h.max} onChange={(e) => set('max', Number(e.target.value))} /></label>
        <label>Slider step<input type="number" step="any" min={0.01} value={h.step} onChange={(e) => set('step', Number(e.target.value))} /></label>
        <label>Zero-point threshold<input type="number" step="any" min={0.01} value={h.threshold} onChange={(e) => set('threshold', Number(e.target.value))} /></label>
        <label>Accepted uncertainty (±)<input type="number" step="any" min={0} value={h.uncertainty} onChange={(e) => set('uncertainty', Number(e.target.value))} /></label>
        <label>Answer display<input value={h.answer_display ?? ''} placeholder={defaultDisplay(h.answer, h.format, h.uncertainty)} onChange={(e) => set('answer_display', e.target.value)} /></label>
        <label>Verification<select value={h.verification_status} onChange={(e) => set('verification_status', e.target.value as HumanQuestion['verification_status'])}>
          <option value="pending">pending</option><option value="verified">verified</option><option value="rejected">rejected</option></select></label>
        <label className="check"><input type="checkbox" checked={h.active ?? true} onChange={(e) => set('active', e.target.checked)} /> Active</label>
      </div>
      <label>Fact shown after answering<textarea required value={h.explanation} onChange={(e) => set('explanation', e.target.value)} /></label>
      <label>Source URL<input type="url" required value={h.source_url} onChange={(e) => set('source_url', e.target.value)} /></label>

      {row && (
        <div className="preview">
          <h3>Timeline preview</h3>
          <TimelineSlider min={row.timeline_min} max={row.timeline_max} step={row.timeline_step} format={row.timeline_format}
            value={preview ?? row.timeline_min} onChange={setPreview} label="Preview" />
          {preview !== null && (() => {
            const pts = calcPoints(Math.abs(preview - row.correct_value), row.accepted_uncertainty, row.scoring_threshold);
            return <p>Guess {formatValue(preview, row.timeline_format)} → <b>{pts} points</b>, plank +{plankMove(pts)}</p>;
          })()}
        </div>
      )}
      {(err || rowErr) && <p className="err">{err || rowErr}</p>}
      <div className="row">
        <button type="submit" disabled={!row}>Save</button>
        <button type="button" onClick={() => onDone('')}>Cancel</button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- schedule
function Schedule({ api }: { api: Api }) {
  const puzzles = useAsync(() => api.puzzles(null, 60), [api]);
  const [days, setDays] = useState(45);
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState({ date: '', ids: '' });

  const schedule = async () => {
    try { const r = await api.schedule(days); setMsg(`Created ${r.created} new puzzle(s).`); puzzles.reload(); }
    catch (e) { setMsg((e as Error).message); }
  };
  const setPuzzle = async (e: FormEvent) => {
    e.preventDefault();
    const ids = manual.ids.split(/[\s,]+/).filter(Boolean).map(Number);
    try { await api.setPuzzle(manual.date, ids); setMsg(`Puzzle for ${manual.date} set.`); puzzles.reload(); }
    catch (e2) { setMsg((e2 as Error).message); }
  };

  return (
    <>
      <section className="admin-card">
        <h2>Schedule</h2>
        <p className="muted">A daily job keeps the next 36 days scheduled automatically. Scheduling never changes puzzles that already exist.</p>
        <div className="row">
          <label>Days ahead <input type="number" min={1} max={400} value={days} onChange={(e) => setDays(Number(e.target.value))} /></label>
          <button onClick={schedule}>Schedule now</button>
        </div>
        <form className="row" onSubmit={setPuzzle}>
          <label>Date <input type="date" required value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })} /></label>
          <label>6 question IDs <input required placeholder="12, 40, 77, 101, 150, 199" value={manual.ids} onChange={(e) => setManual({ ...manual, ids: e.target.value })} /></label>
          <button type="submit">Set puzzle</button>
        </form>
        {msg && <p className="ok">{msg}</p>}
      </section>
      <section className="admin-card">
        <h2>Upcoming puzzles</h2>
        {puzzles.error && <p className="err">{puzzles.error}</p>}
        {(puzzles.data?.puzzles ?? []).map((p: AdminPuzzle) => (
          <details key={p.id}>
            <summary>#{p.puzzle_number} · {p.puzzle_date} · {p.players} player(s)</summary>
            <ol>{(p.questions ?? []).map((q) => <li key={q.order}>[{q.id}] {q.text} <span className="muted">({q.category}, d{q.difficulty}) → {q.answer}</span></li>)}</ol>
          </details>
        ))}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- import
function Import({ api }: { api: Api }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const onFile = async (f: File | undefined) => { if (f) setText(await f.text()); };
  const run = async () => {
    setBusy(true); setMsg('');
    try {
      const trimmed = text.trim();
      const items = trimmed.startsWith('[') ? JSON.parse(trimmed) : parseCsv(trimmed);
      const rows = normalizeImport(items);
      let imported = 0; const errors: string[] = [];
      for (let i = 0; i < rows.length; i += 100) {
        const r = await api.importRows(rows.slice(i, i + 100));
        imported += r.imported;
        r.errors.forEach((e) => errors.push(`row ${i + e.row}: ${e.message}`));
      }
      setMsg(`Imported ${imported} of ${rows.length}.${errors.length ? ` Errors:\n${errors.join('\n')}` : ''}`);
    } catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section className="admin-card">
      <h2>Bulk import</h2>
      <p className="muted">
        Paste JSON (an array) or CSV with headers: <code>question_text, category, difficulty, format, answer, min, max, step, threshold,
        uncertainty, explanation, source_url, verification_status</code>. Years use negative numbers for BC; <code>format</code> is
        <code>year</code> or <code>mya</code>. Imports default to <b>pending</b> unless marked verified. Duplicate question text is rejected.
      </p>
      <input type="file" accept=".json,.csv,text/csv,application/json" onChange={(e) => onFile(e.target.files?.[0])} />
      <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={run} disabled={busy || !text.trim()}>{busy ? 'Importing…' : 'Import'}</button>
      {msg && <pre className="ok">{msg}</pre>}
    </section>
  );
}

// ---------------------------------------------------------------- scoring lab
function ScoringLab() {
  const [p, setP] = useState({ answer: '1969', guess: '1975', threshold: 25, uncertainty: 0, format: 'year' as 'year' | 'mya' });
  const a = parseInput(p.answer, p.format), g = parseInput(p.guess, p.format);
  const pts = a !== null && g !== null ? calcPoints(Math.abs(g - a), p.uncertainty, p.threshold) : null;
  return (
    <section className="admin-card">
      <h2>Test scoring</h2>
      <div className="grid">
        <label>Format<select value={p.format} onChange={(e) => setP({ ...p, format: e.target.value as 'year' | 'mya' })}><option value="year">Year</option><option value="mya">Millions of years ago</option></select></label>
        <label>Correct answer<input value={p.answer} onChange={(e) => setP({ ...p, answer: e.target.value })} /></label>
        <label>Guess<input value={p.guess} onChange={(e) => setP({ ...p, guess: e.target.value })} /></label>
        <label>Zero-point threshold<input type="number" value={p.threshold} onChange={(e) => setP({ ...p, threshold: Number(e.target.value) })} /></label>
        <label>Accepted uncertainty<input type="number" value={p.uncertainty} onChange={(e) => setP({ ...p, uncertainty: Number(e.target.value) })} /></label>
      </div>
      {pts === null ? <p className="err">Enter values like 1969, 44 BC or 66.</p> : (
        <p className="big">{pts} points · plank +{plankMove(pts)} · off by {Math.abs((g as number) - (a as number))}</p>
      )}
      <p className="muted">Uses the same formula as the server: points = round(1000 × max(0, 1 − max(0, error − uncertainty) ÷ threshold)).</p>
    </section>
  );
}
