import type { GameState, PlayerStats } from '../types';
import { MAX_SCORE, QUESTIONS_PER_DAY, scoreTitle } from '../utils/scoring';
import { buildShareText, shareEmoji } from '../utils/share';
import { CountdownTimer } from './CountdownTimer';
import { Leaderboard } from './Leaderboard';
import { ShareButton } from './ShareButton';

interface Props {
  state: GameState;
  stats: PlayerStats | null;
  skewMs: number;
  onNewDay: () => void;
}

export function ResultsScreen({ state, stats, skewMs, onNewDay }: Props) {
  const survived = Boolean(state.survived);
  const points = state.answers.map((a) => a.points);
  const accuracy = Math.round((state.totalScore / MAX_SCORE) * 100);
  const shareText = buildShareText({
    puzzleNumber: state.puzzleNumber,
    points,
    total: state.totalScore,
    survived,
    streak: stats?.currentStreak ?? 0,
    url: window.location.origin,
  });

  return (
    <section className="card" aria-labelledby="results-title">
      <h1 id="results-title" className={`results-title ${survived ? 'survived' : 'fell'}`}>
        {survived ? 'YOU SURVIVED!' : 'MAN OVERBOARD!'}
      </h1>
      <p className="big-score">
        {state.totalScore.toLocaleString('en-US')} <small>/ {MAX_SCORE.toLocaleString('en-US')}</small>
      </p>
      <p className="rank">{scoreTitle(state.totalScore)} · Puzzle #{String(state.puzzleNumber).padStart(3, '0')}</p>

      <div className="stat-grid">
        <div className="stat"><b>{survived ? 'Yes' : 'No'}</b><span>Survived</span></div>
        <div className="stat"><b>{accuracy}%</b><span>Accuracy</span></div>
        <div className="stat"><b>{(stats?.highestScore ?? state.totalScore).toLocaleString('en-US')}</b><span>Personal best</span></div>
        <div className="stat"><b>{stats?.currentStreak ?? 1}</b><span>Day streak</span></div>
        <div className="stat"><b>{stats?.currentSurvivalStreak ?? (survived ? 1 : 0)}</b><span>Survival streak</span></div>
        <div className="stat"><b>{stats?.gamesPlayed ?? 1}</b><span>Played</span></div>
      </div>

      <ShareButton text={shareText} />

      <Leaderboard puzzleNumber={state.puzzleNumber} />

      <ol className="breakdown" aria-label={`Breakdown of all ${QUESTIONS_PER_DAY} questions`}>
        {state.answers.map((a) => (
          <li key={a.order}>
            <span className="emoji" aria-hidden="true">{shareEmoji(a.points)}</span>
            <span className="q">
              {a.text}
              <small>Answer: {a.answerDisplay} · <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer">Learn more</a></small>
            </span>
            <span className="pts">{a.points}</span>
          </li>
        ))}
      </ol>

      <CountdownTimer target={state.nextResetAt} skewMs={skewMs} onDone={onNewDay} />
    </section>
  );
}
