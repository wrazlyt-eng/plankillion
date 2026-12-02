export type TimelineFormat = 'year' | 'mya';

export interface PublicQuestion {
  order: number;
  text: string;
  category: string;
  min: number;
  max: number;
  step: number;
  format: TimelineFormat;
}

export interface AnsweredQuestion extends PublicQuestion {
  guess: number;
  correct: number;
  answerDisplay: string;
  uncertainty: number;
  error: number;
  points: number;
  movement: number;
  explanation: string;
  sourceUrl: string;
}

export interface GameState {
  puzzleNumber: number;
  puzzleDate: string;
  status: 'in_progress' | 'completed' | 'abandoned';
  currentQuestion: number;
  totalScore: number;
  plankPosition: number;
  survived: boolean | null;
  answers: AnsweredQuestion[];
  question: PublicQuestion | null;
  nextResetAt: string;
  serverNow: string;
}

export interface PlayerStats {
  gamesPlayed: number;
  gamesSurvived: number;
  survivalPct: number;
  currentStreak: number;
  longestStreak: number;
  currentSurvivalStreak: number;
  longestSurvivalStreak: number;
  averageScore: number;
  highestScore: number;
  perfectGuesses: number;
  distribution: Record<string, number>;
  lastCompletedDate: string | null;
}

export interface GameResponse {
  state?: GameState;
  stats?: PlayerStats;
  duplicate?: boolean;
  error?: string;
  message?: string;
}
