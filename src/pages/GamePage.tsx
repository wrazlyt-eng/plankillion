import { useCallback, useEffect, useRef, useState } from 'react';
import { AnswerReveal } from '../components/AnswerReveal';
import { GameHeader } from '../components/GameHeader';
import { PirateScene } from '../components/PirateScene';
import { PlankProgress } from '../components/PlankProgress';
import { QuestionCard } from '../components/QuestionCard';
import { ResultsScreen } from '../components/ResultsScreen';
import { StatisticsModal } from '../components/StatisticsModal';
import { TutorialModal } from '../components/TutorialModal';
import { ApiError, apiConfigured, fetchStats, playToday, submitGuess } from '../services/api';
import { setSoundEnabled, sfx } from '../services/sound';
import { KEYS, load, save } from '../services/storage';
import type { GameResponse, GameState, PlayerStats } from '../types';
import { lineForAnswer, pickLine } from '../utils/dialogue';
import { PLANK_SEGMENTS, QUESTIONS_PER_DAY } from '../utils/scoring';
import { neutralStart } from '../utils/timeline';

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready' };

const ERROR_TEXT: Record<string, string> = {
  OFFLINE: 'You\'re offline, matey. Reconnect and try again. Your guess is safe.',
  NETWORK: 'The message bottle got lost at sea. Check your connection and try again.',
  SERVER: 'The ship\'s crew hit a snag. Give it another go in a moment.',
  NOT_CONFIGURED: 'This ship hasn\'t been connected to its port yet.',
};

export function GamePage() {
  const [loadState, setLoadState] = useState<Load>({ kind: 'loading' });
  const [game, setGame] = useState<GameState | null>(() => load<GameState | null>(KEYS.lastState, null));
  const [stats, setStats] = useState<PlayerStats | null>(() => load<PlayerStats | null>(KEYS.lastStats, null));
  const [skewMs, setSkewMs] = useState(0);
  const [guess, setGuess] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [revealOrder, setRevealOrder] = useState<number | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [displayPlank, setDisplayPlank] = useState(0);
  const [speech, setSpeech] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [coinsKey, setCoinsKey] = useState(0);
  const [fellOn, setFellOn] = useState<number | null>(null);
  const [modal, setModal] = useState<'help' | 'stats' | null>(() => (load(KEYS.tutorialSeen, false) ? null : 'help'));
  const [soundOn, setSoundOn] = useState(false); // always muted until the player turns it on
  const [online, setOnline] = useState(() => navigator.onLine);
  const submitLock = useRef(false);

  // ------------------------------------------------------------ load / reload today's game
  const applyResponse = useCallback((res: GameResponse) => {
    if (res.state) {
      setGame(res.state);
      save(KEYS.lastState, res.state);
      setSkewMs(new Date(res.state.serverNow).getTime() - Date.now());
    }
    if (res.stats) { setStats(res.stats); save(KEYS.lastStats, res.stats); }
  }, []);

  const loadToday = useCallback(async () => {
    setLoadState({ kind: 'loading' });
    try {
      const res = await playToday();
      if (res.error || !res.state) {
        setLoadState({ kind: 'error', message: res.message || 'Today\'s puzzle is still being loaded onto the ship.' });
        return;
      }
      applyResponse(res);
      setRevealOrder(null);
      setShowResults(res.state.status === 'completed');
      setDisplayPlank(res.state.plankPosition);
      setSpeech(null);
      setLoadState({ kind: 'ready' });
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'NETWORK';
      setLoadState({ kind: 'error', message: ERROR_TEXT[code] ?? ERROR_TEXT.NETWORK });
    }
  }, [applyResponse]);

  useEffect(() => { void loadToday(); }, [loadToday]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // New day while the tab sat in the background: reload when the player comes back.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || !game) return;
      if (Date.now() + skewMs >= new Date(game.nextResetAt).getTime()) void loadToday();
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [game, skewMs, loadToday]);

  // ------------------------------------------------------------ slider value (persisted per question)
  const q = game?.question ?? null;
  const guessKey = game && q ? `${game.puzzleNumber}:${q.order}` : '';
  useEffect(() => {
    if (!q) return;
    const saved = load<{ key: string; value: number } | null>(KEYS.pendingGuess, null);
    const min = Number(q.min), max = Number(q.max), step = Number(q.step);
    if (saved && saved.key === guessKey && saved.value >= min && saved.value <= max) setGuess(saved.value);
    else setGuess(neutralStart(min, max, step));
    setSubmitError(null);
  }, [guessKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeGuess = (v: number) => {
    setGuess(v);
    save(KEYS.pendingGuess, { key: guessKey, value: v });
  };

  // ------------------------------------------------------------ submit
  const submit = async () => {
    if (!game || !q || guess === null || submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError(null);
    const order = q.order;
    const wasOverboard = game.plankPosition >= PLANK_SEGMENTS;
    try {
      const res = await submitGuess(game.puzzleNumber, order, guess);
      if (res.error === 'PUZZLE_EXPIRED' || res.error === 'NO_SESSION') {
        setSpeech('A new day dawns! Fresh questions ahoy.');
        await loadToday();
        return;
      }
      if (res.error === 'OUT_OF_ORDER' && res.state) {
        applyResponse(res);
        setDisplayPlank(res.state.plankPosition);
        return;
      }
      if (res.error || !res.state) {
        setSubmitError(res.message || 'Something went wrong. Try again.');
        return;
      }
      applyResponse(res);
      const ans = res.state.answers.find((a) => a.order === order);
      if (!ans) { setDisplayPlank(res.state.plankPosition); return; }
      save(KEYS.pendingGuess, null);
      setRevealOrder(order);
      const fellNow = !wasOverboard && res.state.plankPosition >= PLANK_SEGMENTS;
      if (fellNow) setFellOn(order);
      setSpeech(lineForAnswer(ans.points, fellNow, wasOverboard, res.state.puzzleNumber * 7 + order));
      if (ans.points >= 800) { setCoinsKey((k) => k + 1); sfx.coin(); setTimeout(() => sfx.chime(), 120); }
      else if (ans.points < 400) { setShakeKey((k) => k + 1); sfx.wrong(); }
      if (ans.movement > 0) setTimeout(() => sfx.creak(), 250);
      if (fellNow) setTimeout(() => sfx.splash(), 1650);
      // let the reveal land before the pirate starts walking
      setTimeout(() => setDisplayPlank(res.state!.plankPosition), 350);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'NETWORK';
      setSubmitError(ERROR_TEXT[code] ?? (e as Error).message);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!game) return;
    if (game.status === 'completed') {
      setShowResults(true);
      setSpeech(game.survived ? pickLine('surviving', game.puzzleNumber) : pickLine('falling', game.puzzleNumber));
      if (game.survived) sfx.chest();
    } else {
      setSpeech(null);
    }
    setRevealOrder(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ------------------------------------------------------------ modals, sound
  const closeHelp = () => { setModal(null); save(KEYS.tutorialSeen, true); };
  const openStats = async () => {
    setModal('stats');
    try {
      const s = await fetchStats();
      setStats(s);
      save(KEYS.lastStats, s);
    } catch { /* show cached */ }
  };
  const toggleSound = () => {
    const on = !soundOn;
    setSoundOn(on);
    setSoundEnabled(on);
    if (on) sfx.coin();
  };

  // ------------------------------------------------------------ render
  const reveal = game && revealOrder ? game.answers.find((a) => a.order === revealOrder) ?? null : null;
  const completed = game?.status === 'completed';
  const sceneMode = completed && showResults && game?.survived ? 'celebrate' : 'play';

  return (
    <div className="app">
      <GameHeader
        puzzleNumber={game?.puzzleNumber}
        soundOn={soundOn}
        onHelp={() => setModal('help')}
        onStats={openStats}
        onToggleSound={toggleSound}
      />

      {!online && <div className="offline-banner" role="status">You're offline. Your progress is saved; reconnect to keep playing.</div>}

      {!apiConfigured ? (
        <StatusCard title="Not connected" message={ERROR_TEXT.NOT_CONFIGURED} />
      ) : loadState.kind === 'loading' ? (
        <StatusCard title="Hoisting the sails…" message="Loading today's puzzle." />
      ) : loadState.kind === 'error' ? (
        <StatusCard title="Rough seas!" message={loadState.message} onRetry={loadToday} />
      ) : game ? (
        <>
          <PlankProgress
            current={completed ? QUESTIONS_PER_DAY : game.currentQuestion}
            answers={game.answers}
            score={game.totalScore}
            plank={displayPlank}
          />
          <PirateScene position={displayPlank} mode={sceneMode} speech={speech} shakeKey={shakeKey} coinsKey={coinsKey} />
          {reveal ? (
            <AnswerReveal
              answer={reveal}
              fellNow={fellOn === reveal.order}
              overboard={displayPlank >= PLANK_SEGMENTS && fellOn !== reveal.order}
              onNext={next}
            />
          ) : completed || showResults ? (
            <ResultsScreen state={game} stats={stats} skewMs={skewMs} onNewDay={loadToday} />
          ) : q && guess !== null ? (
            <QuestionCard question={q} value={guess} onChange={changeGuess} onSubmit={submit} submitting={submitting} error={submitError} />
          ) : (
            <StatusCard title="Hmm…" message="This question went missing overboard." onRetry={loadToday} />
          )}
        </>
      ) : null}

      <footer className="footer">
        A new puzzle every day at midnight Eastern · Know your history or feed the sharks.
      </footer>

      {modal === 'help' && <TutorialModal onClose={closeHelp} />}
      {modal === 'stats' && <StatisticsModal stats={stats} onClose={() => setModal(null)} />}
    </div>
  );
}

function StatusCard({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <section className="card status-card" role="status">
      <svg className="loading-ship" viewBox="0 0 120 80" aria-hidden="true">
        <rect x="56" y="6" width="5" height="50" fill="#5e3a22" stroke="#352c27" strokeWidth="2" />
        <path d="M62 12 L100 18 Q104 34 96 48 L62 48 Z" fill="#f6e7c4" stroke="#352c27" strokeWidth="2.5" />
        <path d="M10 54 L110 54 L100 72 Q60 80 20 72 Z" fill="#895735" stroke="#352c27" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <h2>{title}</h2>
      <p>{message}</p>
      {onRetry && <button className="btn small" type="button" onClick={onRetry} style={{ maxWidth: 260, margin: '8px auto 0' }}>TRY AGAIN</button>}
    </section>
  );
}
