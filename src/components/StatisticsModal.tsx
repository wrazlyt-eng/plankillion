import type { PlayerStats } from '../types';
import { Modal } from './Modal';

const ORDER = ['Pirate Legend', 'Captain', 'First Mate', 'Deckhand', 'Landlubber', 'Shark Bait'];

export function StatisticsModal({ stats, onClose, loading }: { stats: PlayerStats | null; onClose: () => void; loading?: boolean }) {
  const dist = stats?.distribution ?? {};
  const maxCount = Math.max(1, ...ORDER.map((k) => dist[k] ?? 0));
  return (
    <Modal title="Ship's Log" onClose={onClose}>
      {!stats ? (
        <p style={{ textAlign: 'center' }}>{loading ? 'Unrolling the log…' : 'No voyages logged yet. Play today\'s puzzle to start your log!'}</p>
      ) : (
        <>
          <div className="stat-grid">
            <Stat n={stats.gamesPlayed} label="Played" />
            <Stat n={`${stats.survivalPct}%`} label="Survived" />
            <Stat n={stats.averageScore.toLocaleString('en-US')} label="Avg score" />
            <Stat n={stats.currentStreak} label="Day streak" />
            <Stat n={stats.longestStreak} label="Best streak" />
            <Stat n={stats.highestScore.toLocaleString('en-US')} label="Best score" />
            <Stat n={stats.currentSurvivalStreak} label="Survival streak" />
            <Stat n={stats.longestSurvivalStreak} label="Best survival" />
            <Stat n={stats.perfectGuesses} label="Perfect guesses" />
          </div>
          <p className="fine">
            <b>Day streak</b> counts days in a row you finished the puzzle. <b>Survival streak</b> only counts days in a row you
            finished without falling off the plank.
          </p>
          <h3 style={{ fontFamily: 'var(--font-heading)', fontWeight: 'normal', margin: '12px 0 4px' }}>Score ranks</h3>
          <div className="dist">
            {ORDER.map((k) => (
              <div className="dist-row" key={k}>
                <span>{k}</span>
                <span className="dist-bar" style={{ width: `${((dist[k] ?? 0) / maxCount) * 100}%` }} />
                <span>{dist[k] ?? 0}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="fine" style={{ marginTop: 12 }}>
        Your progress is saved anonymously in this browser. It won't follow you to other devices and may be lost if you clear your browser data.
      </p>
    </Modal>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return <div className="stat"><b>{n}</b><span>{label}</span></div>;
}
