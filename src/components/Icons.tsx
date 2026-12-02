const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const HelpIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" {...s} /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7" {...s} /><circle cx="12" cy="17" r="1.2" fill="currentColor" /></svg>
);
export const StatsIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V12M10 20V6M15 20V10M20 20V4" {...s} /></svg>
);
export const SoundOnIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h3l5-4v12l-5-4H4z" {...s} /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" {...s} /></svg>
);
export const SoundOffIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h3l5-4v12l-5-4H4z" {...s} /><path d="M16 9l5 6M21 9l-5 6" {...s} /></svg>
);
export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" {...s} /></svg>
);

/** Plankillion mark: a pirate flag on a plank. */
export const LogoMark = ({ size = 40 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect x="2" y="2" width="60" height="60" rx="14" fill="#218eac" stroke="#352c27" strokeWidth="3" />
    <path d="M2 46 q8 -5 15 0 t15 0 t15 0 t15 0 V48 Q62 62 48 62 H16 Q2 62 2 48 Z" fill="#173b4a" />
    <rect x="8" y="40" width="48" height="6" rx="2" fill="#a46a3f" stroke="#352c27" strokeWidth="2.5" />
    <rect x="15" y="8" width="4" height="34" fill="#5e3a22" stroke="#352c27" strokeWidth="1.5" />
    <path d="M19 9 L50 11 Q45 20 50 29 L19 29 Z" fill="#352c27" stroke="#352c27" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="33" cy="17" r="5" fill="#f6e7c4" />
    <rect x="30.5" y="19.5" width="5" height="3.5" fill="#f6e7c4" />
    <circle cx="31.2" cy="16.8" r="1.3" fill="#352c27" />
    <circle cx="34.8" cy="16.8" r="1.3" fill="#352c27" />
    <path d="M25 22 L41 28 M41 22 L25 28" stroke="#f6e7c4" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);
