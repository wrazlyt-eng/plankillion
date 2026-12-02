export const LINES = {
  excellent: ['Arrr, you\'ve got a captain\'s brain!', 'Right on the doubloon!', 'A true master of the seven seas!', 'That\'s worth a chest of gold!'],
  average: ['Not bad, matey.', 'Close enough to keep your boots dry.', 'You\'ve sailed through worse.'],
  poor: ['The sharks are licking their lips!', 'Another step, landlubber!', 'That\'s a mighty terrible guess!', 'Hope ye know how to swim!'],
  falling: ['Man overboard!', 'The sharks thank ye for playing!', 'Down to Davy Jones\' locker!'],
  surviving: ['You\'ve earned your sea legs!', 'Another day, another treasure!', 'The plank couldn\'t claim ye today!'],
  overboard: ['Keep paddlin\', matey!', 'Still answering from the drink, eh?', 'Hold tight to that barrel!'],
};

/** Deterministic pick so a refresh shows the same line for the same answer. */
export function pickLine(kind: keyof typeof LINES, seed: number): string {
  const list = LINES[kind];
  return list[Math.abs(seed) % list.length];
}

export function lineForAnswer(points: number, fellNow: boolean, alreadyOverboard: boolean, seed: number): string {
  if (fellNow) return pickLine('falling', seed);
  if (alreadyOverboard) return pickLine('overboard', seed);
  if (points >= 800) return pickLine('excellent', seed);
  if (points >= 400) return pickLine('average', seed);
  return pickLine('poor', seed);
}
