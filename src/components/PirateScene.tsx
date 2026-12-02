import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { sfx } from '../services/sound';
import { PLANK_SEGMENTS } from '../utils/scoring';

export type SceneMode = 'play' | 'celebrate';

interface Props {
  /** 0 (safe, by the ship) .. 8 (over the edge) */
  position: number;
  mode?: SceneMode;
  speech?: string | null;
  /** increments every time a bad answer lands, to trigger the plank shake */
  shakeKey?: number;
  coinsKey?: number;
}

const PLANK_START = 141;
const SEG = 28;
const posX = (p: number) => PLANK_START + 14 + Math.min(p, PLANK_SEGMENTS - 1) * SEG;

type Mood = 'happy' | 'ok' | 'nervous' | 'terrified';
const moodFor = (p: number): Mood => (p <= 1 ? 'happy' : p <= 3 ? 'ok' : p <= 5 ? 'nervous' : 'terrified');

export function PirateScene({ position, mode = 'play', speech, shakeKey = 0, coinsKey = 0 }: Props) {
  const fallen = position >= PLANK_SEGMENTS;
  const [walking, setWalking] = useState(false);
  const [falling, setFalling] = useState(false);
  const prev = useRef(position);
  // easter egg: tap the captain and he introduces himself, then runs laps around the deck
  const [brax, setBrax] = useState(0);
  const braxTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(braxTimer.current), []);
  const tapCaptain = () => {
    if (brax) return;
    setBrax(Date.now());
    sfx.ahoy();
    sfx.patter();
    braxTimer.current = setTimeout(() => setBrax(0), 3200);
  };

  useEffect(() => {
    const before = prev.current;
    prev.current = position;
    if (position === before) return;
    if (position >= PLANK_SEGMENTS && before < PLANK_SEGMENTS) {
      setWalking(true);
      const t1 = setTimeout(() => { setWalking(false); setFalling(true); }, 900);
      const t2 = setTimeout(() => setFalling(false), 2000);
      return () => { clearTimeout(t1); clearTimeout(t2); };
    }
    setWalking(true);
    const t = setTimeout(() => setWalking(false), 950);
    return () => clearTimeout(t);
  }, [position]);

  const danger = Math.min(position, PLANK_SEGMENTS);
  const mood = moodFor(danger);
  const sharkCount = mode === 'celebrate' ? 1 : 1 + Math.floor(danger / 2);
  const sharkSpeed = Math.max(3.5, 9 - danger * 0.7);
  const showPlankPirate = mode === 'play' && (!fallen || walking || falling);
  const plankX = fallen ? posX(PLANK_SEGMENTS - 1) + SEG : posX(position);

  return (
    <div className="scene-wrap">
      <svg className="scene" viewBox="0 0 400 210" role="img" aria-label={sceneLabel(position, mode)}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#7fd0d8" />
            <stop offset="1" stopColor="#e2f6ee" />
          </linearGradient>
          <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#218eac" />
            <stop offset="1" stopColor="#173b4a" />
          </linearGradient>
        </defs>

        {/* sky, sun, clouds */}
        <rect width="400" height="210" fill="url(#sky)" />
        <rect width="400" height="210" fill="#173b4a" opacity={mode === 'celebrate' ? 0 : danger * 0.035} style={{ transition: 'opacity 1s' }} />
        <g>
          <circle cx="335" cy="38" r="22" fill="#ebc467" opacity="0.35" />
          <circle cx="335" cy="38" r="16" fill="#ebc467" stroke="#352c27" strokeWidth="2.5" />
        </g>
        <g className="cloud"><Cloud x={40} y={30} /></g>
        <g className="cloud c2"><Cloud x={160} y={55} scale={0.75} /></g>

        {/* distant island */}
        <g>
          <path d="M290 152 Q320 128 352 136 Q378 140 398 152 Z" fill="#e8cf8f" stroke="#352c27" strokeWidth="2.5" />
          <path d="M338 136 Q336 112 342 96" stroke="#5e3a22" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M342 96 q-16 -2 -24 8 M342 96 q14 -6 24 4 M342 96 q-6 -12 -18 -12 M342 96 q8 -12 20 -10" stroke="#3f8f4e" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>

        {/* back sea */}
        <g className="wave-back" style={{ animationDuration: `${7 - danger * 0.4}s` }}>
          <path d={wavePath(150, 5)} fill="url(#sea)" stroke="#352c27" strokeWidth="2.5" />
        </g>

        {/* sharks */}
        {Array.from({ length: sharkCount }).map((_, i) => (
          <Fin key={i} index={i} speed={sharkSpeed} />
        ))}

        {/* ship */}
        <g className="ship">
          <Ship />
          <g
            className={`captain-tap${brax ? ' running' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="The captain"
            onClick={tapCaptain}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapCaptain(); } }}
          >
            <g className="captain-runx" key={`rx-${brax}`}>
              <g className="captain-flip" key={`fl-${brax}`}>
                <g className="captain-bob" key={`bb-${brax}`}>
                  <Captain impatient={danger >= 5 && !brax} cheering={mode === 'celebrate' || !!brax} />
                </g>
              </g>
            </g>
            {/* bigger invisible tap target */}
            <rect x="80" y="40" width="44" height="74" fill="transparent" />
          </g>
          {mode === 'celebrate' && <Chest />}
          {mode === 'celebrate' && (
            <g transform="translate(32 110)">
              <PirateFigure mood="happy" className="pirate-body cheer" arms="up" />
            </g>
          )}
        </g>

        {/* plank */}
        <g className="plank" style={{ transform: `rotate(${mode === 'play' ? danger * 0.35 : 0}deg)` }}>
          <g className={shakeKey ? 'plank shake' : undefined} key={`shake-${shakeKey}`}>
          <rect x={PLANK_START - 4} y="117" width={SEG * PLANK_SEGMENTS + 10} height="9" rx="2" fill="#a46a3f" stroke="#352c27" strokeWidth="2.5" />
          {Array.from({ length: PLANK_SEGMENTS - 1 }).map((_, i) => (
            <line key={i} x1={PLANK_START + SEG * (i + 1)} y1="118" x2={PLANK_START + SEG * (i + 1)} y2="125" stroke="#5e3a22" strokeWidth="1.5" />
          ))}
          <rect x={PLANK_START + SEG * (PLANK_SEGMENTS - 1)} y="118" width={SEG + 4} height="7" fill="#b64d3d" opacity="0.55" />
          </g>
          {showPlankPirate && (
            <g className="pirate-pos" transform={`translate(${plankX} 117)`} style={{ transform: `translate(${plankX}px, 117px)` }}>
              <g className={falling ? 'falling' : ''}>
                <PirateFigure
                  mood={falling ? 'terrified' : mood}
                  className={`pirate-body${walking ? ' walking' : mood === 'terrified' || mood === 'nervous' ? ' nervous' : ''}`}
                  arms={mood === 'terrified' ? 'up' : 'down'}
                />
              </g>
            </g>
          )}
        </g>

        {/* overboard pirate */}
        {mode === 'play' && fallen && !walking && !falling && <Overboard />}
        {falling && <Splash x={posX(PLANK_SEGMENTS - 1) + SEG + 6} />}

        {/* front waves */}
        <g className="wave-front" style={{ animationDuration: `${4.5 - danger * 0.25}s` }}>
          <path d={wavePath(176, 4)} fill="#1b7f9c" opacity="0.92" stroke="#352c27" strokeWidth="2.5" />
        </g>
      </svg>
      {brax ? (
        <div className="speech braxton" key={`brax-${brax}`} aria-live="polite">Me matey, I am Sir Braxton!</div>
      ) : (
        speech && <div className="speech" key={speech} aria-live="polite">{speech}</div>
      )}
      {coinsKey > 0 && <Coins key={coinsKey} />}
    </div>
  );
}

function sceneLabel(position: number, mode: SceneMode) {
  if (mode === 'celebrate') return 'Your pirate celebrates on the ship next to an open treasure chest.';
  if (position >= PLANK_SEGMENTS) return 'Your pirate fell off the plank and is floating in the sea, holding a barrel.';
  return `Your pirate stands on segment ${position} of ${PLANK_SEGMENTS} of the plank.`;
}

function wavePath(y: number, amp: number) {
  let d = `M-20 ${y}`;
  for (let x = -20; x < 500; x += 40) d += ` q10 ${-amp} 20 0 q10 ${amp} 20 0`;
  return `${d} L500 214 L-20 214 Z`;
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#fff" stroke="#352c27" strokeWidth="2.5">
      <path d="M0 14 q0 -12 14 -10 q6 -12 20 -6 q12 -6 18 6 q12 0 10 10 Z" />
    </g>
  );
}

function Fin({ index, speed }: { index: number; speed: number }) {
  const lanes = [
    { y: 163, from: 190, to: 370 },
    { y: 170, from: 360, to: 220 },
    { y: 158, from: 240, to: 390 },
    { y: 168, from: 300, to: 180 },
    { y: 162, from: 210, to: 330 },
  ];
  const l = lanes[index % lanes.length];
  const dur = speed + index * 1.3;
  const goingRight = l.to > l.from;
  return (
    <g className="fin" transform={`translate(${l.from} 0)`} style={{ '--from': `${l.from}px`, '--to': `${l.to}px`, animationDuration: `${dur}s`, animationDelay: `${-index * 1.7}s` } as CSSProperties}>
      <g transform={`translate(0 ${l.y})`}>
        <g className="fin-flip" style={{ animationDuration: `${dur}s`, animationDelay: `${-index * 1.7}s`, transformOrigin: '8px 0' }}>
          <path d={goingRight ? 'M0 0 Q4 -6 12 -18 Q12 -8 18 0 Z' : 'M18 0 Q14 -6 6 -18 Q6 -8 0 0 Z'} fill="#6b8a96" stroke="#352c27" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      </g>
    </g>
  );
}

function Ship() {
  return (
    <g>
      {/* mast + sail */}
      <rect x="58" y="14" width="7" height="98" fill="#5e3a22" stroke="#352c27" strokeWidth="2" />
      <path d="M66 26 L124 32 Q132 60 120 90 L66 88 Q76 58 66 26 Z" fill="#f6e7c4" stroke="#352c27" strokeWidth="2.5" />
      <path d="M84 48 l10 10 m0 -10 l-10 10" stroke="#b64d3d" strokeWidth="3" strokeLinecap="round" />
      <circle cx="104" cy="66" r="6" fill="none" stroke="#b64d3d" strokeWidth="3" />
      <g transform="translate(65 8)">
        <g className="flag">
          <path d="M0 0 L34 2 Q30 11 34 20 L0 20 Z" fill="#352c27" stroke="#352c27" strokeWidth="2" />
          <circle cx="15" cy="8" r="4.5" fill="#f6e7c4" />
          <rect x="12.5" y="10.5" width="5" height="3" fill="#f6e7c4" />
          <circle cx="13.3" cy="8" r="1.1" fill="#352c27" />
          <circle cx="16.7" cy="8" r="1.1" fill="#352c27" />
          <path d="M8 13 L22 18 M22 13 L8 18" stroke="#f6e7c4" strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
      {/* hull */}
      <path d="M-12 110 L150 110 L144 128 Q132 170 70 172 Q8 172 -6 140 Z" fill="#895735" stroke="#352c27" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-10 110 L150 110 L148 118 L-10 118 Z" fill="#5e3a22" stroke="#352c27" strokeWidth="2" />
      <path d="M-4 146 Q70 160 140 144" stroke="#ebc467" strokeWidth="4" fill="none" />
      {[24, 62, 100].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="132" r="6" fill="#173b4a" stroke="#352c27" strokeWidth="2.5" />
          <circle cx={cx - 2} cy="130" r="1.6" fill="#75d1d5" />
        </g>
      ))}
    </g>
  );
}

function Captain({ impatient, cheering }: { impatient: boolean; cheering: boolean }) {
  return (
    <g className={`captain${impatient ? ' impatient' : ''}`} transform="translate(0 0)">
      {/* legs */}
      <rect x="95" y="96" width="5" height="14" fill="#173b4a" stroke="#352c27" strokeWidth="1.5" />
      <g className="captain-foot"><rect x="102" y="96" width="5" height="14" fill="#173b4a" stroke="#352c27" strokeWidth="1.5" /><ellipse cx="106" cy="110" rx="5" ry="2.5" fill="#352c27" /></g>
      <ellipse cx="97" cy="110" rx="5" ry="2.5" fill="#352c27" />
      {/* coat */}
      <path d="M90 78 Q101 72 112 78 L114 99 L88 99 Z" fill="#b64d3d" stroke="#352c27" strokeWidth="2" strokeLinejoin="round" />
      <line x1="101" y1="78" x2="101" y2="99" stroke="#ebc467" strokeWidth="2" />
      {/* arm: points to the plank, or waves when cheering */}
      {cheering ? (
        <path d="M112 81 L120 66" stroke="#b64d3d" strokeWidth="5" strokeLinecap="round" />
      ) : (
        <path d="M112 82 L126 86" stroke="#b64d3d" strokeWidth="5" strokeLinecap="round" />
      )}
      {/* head */}
      <circle cx="101" cy="68" r="8.5" fill="#f2c18d" stroke="#352c27" strokeWidth="2" />
      <path d="M93 70 Q101 84 109 70 Q101 76 93 70 Z" fill="#352c27" />
      <circle cx="104" cy="66" r="1.3" fill="#352c27" />
      <path d={impatient ? 'M101 62 L106 64' : 'M101 63 L106 63'} stroke="#352c27" strokeWidth="1.6" strokeLinecap="round" />
      {/* tricorn hat */}
      <path d="M86 62 Q101 46 116 62 Q101 57 86 62 Z" fill="#352c27" stroke="#352c27" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="101" cy="56" r="2" fill="#f6e7c4" />
    </g>
  );
}

function Chest() {
  return (
    <g transform="translate(72 96)">
      <rect x="0" y="4" width="24" height="14" rx="2" fill="#895735" stroke="#352c27" strokeWidth="2" />
      <rect x="0" y="9" width="24" height="3" fill="#ebc467" />
      <g className="chest-lid">
        <path d="M0 5 Q12 -5 24 5 Z" fill="#a46a3f" stroke="#352c27" strokeWidth="2" />
      </g>
      <circle cx="7" cy="3" r="3" fill="#ebc467" stroke="#352c27" strokeWidth="1.2" />
      <circle cx="13" cy="1" r="3" fill="#ebc467" stroke="#352c27" strokeWidth="1.2" />
      <circle cx="18" cy="4" r="3" fill="#ebc467" stroke="#352c27" strokeWidth="1.2" />
      <path className="sparkle" d="M12 -12 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 Z" fill="#fff" stroke="#352c27" strokeWidth="1" style={{ transformOrigin: '12px -6px' }} />
    </g>
  );
}

export function PirateFigure({ mood, className, arms = 'down' }: { mood: Mood; className?: string; arms?: 'down' | 'up' }) {
  const mouth = {
    happy: 'M-3 -32 Q1 -28 5 -32',
    ok: 'M-2 -31 L4 -31',
    nervous: 'M-3 -31 q1.5 -1.5 3 0 q1.5 1.5 3 0',
    terrified: '',
  }[mood];
  return (
    <g className={className}>
      {/* legs + boots */}
      <rect x="-6" y="-15" width="5" height="14" fill="#173b4a" stroke="#352c27" strokeWidth="1.5" />
      <rect x="2" y="-15" width="5" height="14" fill="#173b4a" stroke="#352c27" strokeWidth="1.5" />
      <ellipse cx="-3" cy="-1" rx="5" ry="2.6" fill="#352c27" />
      <ellipse cx="6" cy="-1" rx="5" ry="2.6" fill="#352c27" />
      {/* arms */}
      {arms === 'up' ? (
        <>
          <path d="M-8 -26 L-14 -40" stroke="#f2c18d" strokeWidth="4" strokeLinecap="round" />
          <path d="M9 -26 L15 -40" stroke="#f2c18d" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M-8 -26 L-11 -15" stroke="#f2c18d" strokeWidth="4" strokeLinecap="round" />
          <path d="M9 -26 L12 -15" stroke="#f2c18d" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {/* striped shirt */}
      <rect x="-9" y="-30" width="19" height="16" rx="4" fill="#fff" stroke="#352c27" strokeWidth="2" />
      <path d="M-8 -25 H9 M-8 -20 H9" stroke="#b64d3d" strokeWidth="2.5" />
      <rect x="-9" y="-17" width="19" height="3" fill="#352c27" />
      <rect x="-1" y="-17.5" width="4" height="4" fill="#ebc467" stroke="#352c27" strokeWidth="1" />
      {/* head */}
      <circle cx="1" cy="-38" r="9" fill="#f2c18d" stroke="#352c27" strokeWidth="2" />
      {/* bandana */}
      <path d="M-8 -40 Q1 -52 10 -40 Q1 -44 -8 -40 Z" fill="#b64d3d" stroke="#352c27" strokeWidth="1.8" />
      <path d="M-8 -41 l-6 -2 l2 5 Z" fill="#b64d3d" stroke="#352c27" strokeWidth="1.2" />
      {/* eye patch (left) + strap */}
      <path d="M-8 -42 L9 -34" stroke="#352c27" strokeWidth="1.2" />
      <circle cx="-1.5" cy="-38" r="2.6" fill="#352c27" />
      {/* right eye + brow */}
      {mood === 'terrified' ? (
        <circle cx="5" cy="-38" r="2.2" fill="#fff" stroke="#352c27" strokeWidth="1.2" />
      ) : (
        <circle cx="5" cy="-38" r="1.4" fill="#352c27" />
      )}
      <path
        d={mood === 'happy' ? 'M3 -42 Q5 -44 7 -42' : mood === 'ok' ? 'M3 -42 L7 -42' : 'M3 -43 L7 -41.5'}
        stroke="#352c27" strokeWidth="1.4" fill="none" strokeLinecap="round"
      />
      {mood === 'terrified' ? (
        <ellipse cx="1" cy="-31" rx="2.6" ry="3" fill="#352c27" />
      ) : (
        <path d={mouth} stroke="#352c27" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      )}
      {(mood === 'nervous' || mood === 'terrified') && (
        <path className="sweat" d="M11 -44 q2 3 0 5 q-2 -2 0 -5 Z" fill="#75d1d5" stroke="#352c27" strokeWidth="0.8" />
      )}
    </g>
  );
}

function Overboard() {
  return (
    <g>
      {/* friendly shark */}
      <g className="floating" style={{ animationDelay: '-1s' }}>
        <path d="M262 170 Q272 150 290 146 Q286 158 296 170 Z" fill="#6b8a96" stroke="#352c27" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="280" cy="164" r="1.6" fill="#352c27" />
        <path d="M276 168 q4 3 8 0" stroke="#352c27" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
      <g className="floating" transform="translate(338 0)">
        {/* pirate hugging the barrel */}
        <g transform="translate(14 190) scale(0.9)">
          <PirateFigure mood="ok" arms="up" />
        </g>
        <ellipse cx="14" cy="170" rx="16" ry="11" fill="#895735" stroke="#352c27" strokeWidth="2.5" />
        <path d="M1 164 Q14 160 27 164 M1 176 Q14 180 27 176" stroke="#352c27" strokeWidth="2" fill="none" />
      </g>
    </g>
  );
}

function Splash({ x }: { x: number }) {
  const drops = [
    [-22, -26], [-12, -34], [0, -38], [12, -34], [22, -26], [-28, -10], [28, -10],
  ];
  return (
    <g className="splash" transform={`translate(${x} 168)`}>
      {drops.map(([dx, dy], i) => (
        <circle key={i} r="4" fill="#fff" stroke="#352c27" strokeWidth="1.5" style={{ '--dx': `${dx}px`, '--dy': `${dy}px`, animationDelay: '0.75s', opacity: 0 } as CSSProperties} />
      ))}
    </g>
  );
}

function Coins() {
  const coins = Array.from({ length: 12 }).map((_, i) => {
    const angle = (Math.PI * (i + 0.5)) / 12;
    return { dx: Math.cos(angle) * -140, dy: -Math.sin(angle) * 120 - 20, left: 50 + (i % 3) * 2 };
  });
  return (
    <div className="coins" aria-hidden="true">
      {coins.map((c, i) => (
        <span key={i} className="coin" style={{ left: `${c.left}%`, '--dx': `${c.dx}px`, '--dy': `${c.dy}px`, animationDelay: `${i * 0.03}s` } as CSSProperties} />
      ))}
    </div>
  );
}
