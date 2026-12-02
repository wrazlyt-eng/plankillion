import type { GameResponse, PlayerStats } from '../types';

const URL_BASE = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export class ApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const apiConfigured = Boolean(URL_BASE && KEY);

/** Calls a Postgres function through Supabase's REST API with the public key only. */
export async function rpc<T>(fn: string, args: Record<string, unknown>, timeoutMs = 12000): Promise<T> {
  if (!URL_BASE || !KEY) throw new ApiError('NOT_CONFIGURED', 'The game server is not configured.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: KEY };
  if (KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${KEY}`;
  try {
    const res = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(args),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      let msg = `Server error (${res.status})`;
      try {
        const body = await res.json();
        msg = body.message || msg;
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status >= 500 ? 'SERVER' : 'REQUEST', msg);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (!navigator.onLine) throw new ApiError('OFFLINE', 'You appear to be offline.');
    throw new ApiError('NETWORK', 'Could not reach the ship. Check your connection.');
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- anonymous player identity
const TOKEN_KEY = 'plankillion.player';

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A random secret kept only in this browser. The server stores just its SHA-256 hash. */
export function playerToken(): string {
  try {
    let t = localStorage.getItem(TOKEN_KEY);
    if (!t || !/^[A-Za-z0-9_-]{32,128}$/.test(t)) {
      t = randomToken();
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch {
    // storage blocked (private mode etc.): keep a per-tab identity
    const w = window as unknown as { __pkToken?: string };
    w.__pkToken ??= randomToken();
    return w.__pkToken;
  }
}

export const playToday = () => rpc<GameResponse>('play_today', { p_token: playerToken() });

export const submitGuess = (puzzleNumber: number, order: number, guess: number) =>
  rpc<GameResponse>('submit_guess', {
    p_token: playerToken(),
    p_puzzle_number: puzzleNumber,
    p_question_order: order,
    p_guess: guess,
  });

export const fetchStats = () => rpc<PlayerStats>('player_stats', { p_token: playerToken() });

export interface LeaderboardRow { rank: number; name: string; score: number; survived: boolean; isYou?: boolean }
export interface LeaderboardData {
  puzzleNumber: number;
  totalPlayers: number;
  you: LeaderboardRow | null;
  top: LeaderboardRow[];
  error?: string;
  message?: string;
}

export const fetchLeaderboard = (puzzleNumber: number) =>
  rpc<LeaderboardData>('leaderboard', { p_token: playerToken(), p_puzzle_number: puzzleNumber });

export const setPirateName = (name: string) =>
  rpc<{ ok?: boolean; name?: string; error?: string; message?: string }>('set_pirate_name', { p_token: playerToken(), p_name: name });
