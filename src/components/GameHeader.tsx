import { HelpIcon, LogoMark, SoundOffIcon, SoundOnIcon, StatsIcon } from './Icons';

interface Props {
  puzzleNumber?: number;
  soundOn: boolean;
  onHelp: () => void;
  onStats: () => void;
  onToggleSound: () => void;
}

export function GameHeader({ puzzleNumber, soundOn, onHelp, onStats, onToggleSound }: Props) {
  return (
    <header className="header">
      <a className="logo" href="/" aria-label="Plankillion home">
        <LogoMark size={38} />
        <span className="logo-word">Plankillion</span>
        {puzzleNumber ? <span className="puzzle-tag">#{String(puzzleNumber).padStart(3, '0')}</span> : null}
      </a>
      <div className="header-actions">
        <button className="icon-btn" type="button" onClick={onHelp} aria-label="How to play"><HelpIcon /></button>
        <button className="icon-btn" type="button" onClick={onStats} aria-label="Your statistics"><StatsIcon /></button>
        <button className="icon-btn" type="button" onClick={onToggleSound} aria-label={soundOn ? 'Mute sound' : 'Turn sound on'} aria-pressed={soundOn}>
          {soundOn ? <SoundOnIcon /> : <SoundOffIcon />}
        </button>
      </div>
    </header>
  );
}
