import {
  FINISH_INDEX,
  START_INDEX,
  squareAt,
  type Category,
} from "./board";

/**
 * Pure Pictionary game state machine.
 *
 * Turn flow (plan decisions, as adjusted during playtesting):
 * - Every team starts on the START square. A team's first turn draws the
 *   square the team stands on (no roll).
 * - The dice are rolled BEFORE drawing: every turn after a team's first
 *   starts with a roll; the team moves and draws the square it lands on.
 * - A winning team keeps the turn: it rolls and draws again until it fails
 *   or reaches the max-consecutive-wins cap, which passes the turn.
 * - Salida ON: after a lost turn the team is imprisoned on its square — it
 *   draws its current square (no roll) and stays there until it wins that
 *   square's category on its own turn. Winning an All Play word as the
 *   answering team does not lift the imprisonment.
 *   Salida OFF: the roll always happens (see above).
 * - Timer timeout = failed turn (salida rule applies).
 * - All Play squares: a rotating drawer draws (no team draws twice in a row),
 *   teams answer out loud, the drawer taps which team answered first; that
 *   team wins the turn and keeps playing (it rolls at its next turn, unless
 *   the salida rule has it imprisoned after a lost turn — see below).
 *   Nobody answered = failed turn for the drawing team.
 * - A team standing on FINISH must win a Todos Juegan word; when a team that
 *   is on FINISH wins an All Play word, the game ends and that team wins.
 */

export const STATE_VERSION = 2;

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 4;
export const MIN_TIMER_SECONDS = 15;
export const MAX_TIMER_SECONDS = 300;

/** Team color palette offered in setup (kept distinct from board category colors). */
export const TEAM_PALETTE = ["#e11d48", "#2563eb", "#7c3aed", "#0d9488"] as const;

export interface GameConfig {
  diceCount: 1 | 2;
  timerSeconds: number;
  salida: boolean;
  /** null = infinite (default). */
  maxConsecutiveWins: number | null;
  /**
   * Room mode: the word is owned by the server (card device reads it); the
   * game device never sees it, so turns can be resolved without a revealed
   * word. Solo mode leaves this unset and requires revealWord() first.
   */
  remoteWord?: boolean;
}

export interface TeamState {
  name: string;
  color: string;
  players: string[];
  /** Rotation index of the next drawer within the team. */
  playerIdx: number;
  /** Index into BOARD of the square the team stands on. */
  position: number;
  /** Consecutive successful turns (for the max-turns cap). */
  winStreak: number;
  /** Whether the team's previous turn was a loss (drives the salida rule). */
  lostLastTurn: boolean;
  /** Whether the team has taken a turn yet (first turn draws without rolling). */
  hasPlayed: boolean;
}

export type TurnPhase = "await-roll" | "await-draw-outcome" | "await-allplay-pick";

export interface TurnState {
  /** Team whose turn it is (rotation owner). */
  team: number;
  /** Team supplying the drawer (differs on All Play squares). */
  drawerTeam: number;
  drawerPlayer: string | null;
  phase: TurnPhase;
  /** Square being drawn; null while awaiting the salida-OFF roll. */
  square: number | null;
  category: Category | null;
  /** Only set once revealed; never rendered on the game device in room mode. */
  word: string | null;
  /** True when the drawing team is parked on FINISH (final Todos Juegan). */
  finishAP: boolean;
  /** Why a roll is awaited: finish the won turn's move, or roll before drawing. */
  rollFor: "move" | "move-and-draw" | null;
}

export interface GameState {
  version: number;
  phase: "playing" | "finished";
  winner: number | null;
  config: GameConfig;
  teams: TeamState[];
  turnNumber: number;
  currentTeam: number;
  lastApDrawerTeam: number | null;
  turn: TurnState;
  usedWords: string[];
}

export class GameError extends Error {}

function assertPlaying(state: GameState): void {
  if (state.phase !== "playing") throw new GameError("Game is not in progress");
}

function checkRoll(config: GameConfig, values: number[]): number {
  if (!Array.isArray(values) || values.length !== config.diceCount) {
    throw new GameError(`Expected ${config.diceCount} die value(s)`);
  }
  let sum = 0;
  for (const v of values) {
    if (!Number.isInteger(v) || v < 1 || v > 6) {
      throw new GameError("Die values must be integers between 1 and 6");
    }
    sum += v;
  }
  return sum;
}

function moveTeam(team: TeamState, steps: number): void {
  // Landing on or passing FINISH counts; the team parks there until it wins
  // a Todos Juegan word.
  team.position = Math.min(team.position + steps, FINISH_INDEX);
}

function nextDrawerPlayer(team: TeamState): string | null {
  if (team.players.length === 0) return null;
  const name = team.players[team.playerIdx % team.players.length];
  team.playerIdx += 1;
  return name;
}

/** Assign the drawing turn for `teamIdx` based on where the team stands. */
function assignSquareTurn(state: GameState, teamIdx: number): void {
  const team = state.teams[teamIdx];
  const square = team.position;
  const sq = squareAt(square);

  if (sq.category === "allPlay") {
    // All Play: one drawer draws, rotating teams, no team draws twice in a row.
    const n = state.teams.length;
    const drawerTeam =
      state.lastApDrawerTeam == null ? teamIdx : (state.lastApDrawerTeam + 1) % n;
    state.lastApDrawerTeam = drawerTeam;
    const drawerPlayer = nextDrawerPlayer(state.teams[drawerTeam]);
    state.turn = {
      team: teamIdx,
      drawerTeam,
      drawerPlayer,
      phase: "await-allplay-pick",
      square,
      category: sq.category,
      word: null,
      finishAP: square === FINISH_INDEX,
      rollFor: null,
    };
    return;
  }

  state.turn = {
    team: teamIdx,
    drawerTeam: teamIdx,
    drawerPlayer: nextDrawerPlayer(team),
    phase: "await-draw-outcome",
    square,
    category: sq.category,
    word: null,
    finishAP: false,
    rollFor: null,
  };
}

/**
 * Start the turn for `teamIdx`. The dice are rolled before drawing on every
 * turn except a team's first and (with salida ON) the turn right after a
 * loss — those draw the square the team stands on.
 */
function startTurnFor(state: GameState, teamIdx: number): void {
  state.currentTeam = teamIdx;
  const team = state.teams[teamIdx];
  const noRoll = !team.hasPlayed || (state.config.salida && team.lostLastTurn);
  team.hasPlayed = true;
  if (noRoll) {
    assignSquareTurn(state, teamIdx);
    return;
  }
  state.turn = {
    team: teamIdx,
    drawerTeam: teamIdx,
    drawerPlayer: null,
    phase: "await-roll",
    square: null,
    category: null,
    word: null,
    finishAP: false,
    rollFor: "move-and-draw",
  };
}

/** Begin the next turn for `teamIdx` (turn number ticks on every new turn). */
function nextTurn(state: GameState, teamIdx: number): void {
  state.turnNumber += 1;
  startTurnFor(state, teamIdx);
}

/**
 * After the current team won: it keeps the turn until it reaches the
 * max-consecutive-wins cap, which resets its streak and passes the turn.
 */
function continueOrPass(state: GameState): void {
  const cap = state.config.maxConsecutiveWins;
  const team = state.teams[state.currentTeam];
  if (cap != null && team.winStreak >= cap) {
    team.winStreak = 0;
    nextTurn(state, (state.currentTeam + 1) % state.teams.length);
  } else {
    nextTurn(state, state.currentTeam);
  }
}

export function validateConfig(config: GameConfig): void {
  if (config.diceCount !== 1 && config.diceCount !== 2) {
    throw new GameError("diceCount must be 1 or 2");
  }
  if (
    !Number.isInteger(config.timerSeconds) ||
    config.timerSeconds < MIN_TIMER_SECONDS ||
    config.timerSeconds > MAX_TIMER_SECONDS
  ) {
    throw new GameError(
      `timerSeconds must be an integer between ${MIN_TIMER_SECONDS} and ${MAX_TIMER_SECONDS}`,
    );
  }
  if (
    config.maxConsecutiveWins != null &&
    (!Number.isInteger(config.maxConsecutiveWins) || config.maxConsecutiveWins < 1)
  ) {
    throw new GameError("maxConsecutiveWins must be null (infinite) or a positive integer");
  }
}

export function createGame(config: GameConfig, teams: TeamState[]): GameState {
  validateConfig(config);
  if (!Array.isArray(teams) || teams.length < MIN_TEAMS || teams.length > MAX_TEAMS) {
    throw new GameError(`A game needs between ${MIN_TEAMS} and ${MAX_TEAMS} teams`);
  }
  const cleanTeams: TeamState[] = teams.map((team, i) => {
    if (typeof team.name !== "string" || team.name.trim().length === 0) {
      throw new GameError(`Team ${i + 1} needs a name`);
    }
    if (typeof team.color !== "string" || team.color.trim().length === 0) {
      throw new GameError(`Team ${i + 1} needs a color`);
    }
    const players = Array.isArray(team.players)
      ? team.players.filter((p) => typeof p === "string" && p.trim().length > 0)
      : [];
    return {
      name: team.name.trim(),
      color: team.color.trim(),
      players,
      playerIdx: 0,
      position: START_INDEX,
      winStreak: 0,
      lostLastTurn: false,
      hasPlayed: false,
    };
  });

  const state: GameState = {
    version: STATE_VERSION,
    phase: "playing",
    winner: null,
    config,
    teams: cleanTeams,
    turnNumber: 1,
    currentTeam: 0,
    lastApDrawerTeam: null,
    turn: {
      team: 0,
      drawerTeam: 0,
      drawerPlayer: null,
      phase: "await-draw-outcome",
      square: null,
      category: null,
      word: null,
      finishAP: false,
      rollFor: null,
    },
    usedWords: [],
  };
  startTurnFor(state, 0);
  return state;
}

/** The dice: 1 die, or 2 dice whose sum is the move. Randomness is injected. */
export function rollDice(count: 1 | 2, rng: () => number = Math.random): number[] {
  return Array.from({ length: count }, () => 1 + Math.floor(rng() * 6));
}

/** Reveal the word for the current turn (picked from the bank by the caller). */
export function revealWord(state: GameState, word: string): void {
  assertPlaying(state);
  if (typeof word !== "string" || word.trim().length === 0) {
    throw new GameError("Word must be a non-empty string");
  }
  if (state.turn.word != null) throw new GameError("Word already revealed");
  state.turn.word = word.trim();
  if (!state.usedWords.includes(state.turn.word)) state.usedWords.push(state.turn.word);
}

/** Change the current word; must stay in the same category. Unlimited uses. */
export function changeWord(state: GameState, word: string, category: Category): void {
  assertPlaying(state);
  if (state.turn.category == null || state.turn.word == null) {
    throw new GameError("No word to change");
  }
  if (category !== state.turn.category) {
    throw new GameError("Changed word must be in the same category");
  }
  if (typeof word !== "string" || word.trim().length === 0) {
    throw new GameError("Word must be a non-empty string");
  }
  state.turn.word = word.trim();
  if (!state.usedWords.includes(state.turn.word)) state.usedWords.push(state.turn.word);
}

function assertWordResolved(state: GameState): void {
  if (!state.config.remoteWord && state.turn.word == null) {
    throw new GameError("Word not revealed yet");
  }
}

/**
 * The current team won its draw. Winning teams keep the turn: the same team
 * rolls and draws again — unless it has reached the max-consecutive-wins
 * cap, which resets its streak and passes the turn to the next team.
 */
export function winTurn(state: GameState): void {
  assertPlaying(state);
  if (state.turn.phase !== "await-draw-outcome") {
    throw new GameError("No drawable turn in progress");
  }
  assertWordResolved(state);
  const team = state.teams[state.turn.team];
  team.winStreak += 1;
  team.lostLastTurn = false;
  continueOrPass(state);
}

/** The current turn failed (give-up or timer timeout); the salida rule applies. */
export function failTurn(state: GameState): void {
  assertPlaying(state);
  if (state.turn.phase === "await-roll") {
    throw new GameError("Cannot fail before rolling");
  }
  assertWordResolved(state);
  const team = state.teams[state.turn.team];
  team.winStreak = 0;
  team.lostLastTurn = true;
  nextTurn(state, (state.currentTeam + 1) % state.teams.length);
}

/**
 * Manual turn change (the "Cambiar turno" rescue button): pass the turn to
 * the next team without applying the salida penalty or touching the win
 * streak — a neutral fix for play mistakes. Not allowed before the roll.
 */
export function skipTurn(state: GameState): void {
  assertPlaying(state);
  if (state.turn.phase === "await-roll") {
    throw new GameError("Cannot skip before rolling");
  }
  nextTurn(state, (state.currentTeam + 1) % state.teams.length);
}

/**
 * All Play outcome: the drawer taps which team answered first. `null` means
 * nobody answered (failed turn for the drawing team). Otherwise the winning
 * team wins the turn and keeps playing — it moves when it rolls at the start
 * of its next turn. The playing team winning its own AP turn frees it from a
 * salida imprisonment (it won its square's category on its turn); a team
 * answering someone else's AP word stays imprisoned. A winner parked on
 * FINISH has won the required Todos Juegan and the game ends.
 */
export function allPlayPick(state: GameState, winnerTeam: number | null): void {
  assertPlaying(state);
  if (state.turn.phase !== "await-allplay-pick") {
    throw new GameError("Not an All Play turn");
  }
  assertWordResolved(state);
  if (winnerTeam == null) {
    failTurn(state);
    return;
  }
  const n = state.teams.length;
  if (!Number.isInteger(winnerTeam) || winnerTeam < 0 || winnerTeam >= n) {
    throw new GameError("Invalid winning team");
  }
  const winner = state.teams[winnerTeam];
  winner.winStreak += 1;
  // Salida: only winning your own AP turn (your square's category on your
  // turn) lifts the imprisonment; answering someone else's AP does not.
  if (winnerTeam === state.turn.team) winner.lostLastTurn = false;
  if (winner.position >= FINISH_INDEX) {
    state.phase = "finished";
    state.winner = winnerTeam;
    return;
  }
  state.currentTeam = winnerTeam;
  continueOrPass(state);
}

/** Apply the roll that starts a turn: the team moves and draws where it lands. */
export function applyRoll(state: GameState, values: number[]): void {
  assertPlaying(state);
  if (state.turn.phase !== "await-roll" || state.turn.rollFor !== "move-and-draw") {
    throw new GameError("No roll expected right now");
  }
  const team = state.teams[state.turn.team];
  moveTeam(team, checkRoll(state.config, values));
  team.lostLastTurn = false;
  assignSquareTurn(state, state.turn.team);
}

/** Manually end the game ("End game" button); caller clears storage/rooms. */
export function endGame(state: GameState): void {
  assertPlaying(state);
  state.phase = "finished";
  state.winner = null;
}

/**
 * Rescue for resuming an in-progress physical play: manually place a team on
 * an arbitrary square (the "thisisunsafe" placement mode).
 */
export function placeTeam(state: GameState, teamIdx: number, square: number): void {
  assertPlaying(state);
  if (!Number.isInteger(teamIdx) || teamIdx < 0 || teamIdx >= state.teams.length) {
    throw new GameError("Invalid team");
  }
  if (!Number.isInteger(square) || square < START_INDEX || square > FINISH_INDEX) {
    throw new GameError("Invalid square");
  }
  state.teams[teamIdx].position = square;
}

/**
 * After manual placement: every team counts as mid-play (rolls apply from
 * now on) and the current turn is re-derived from the current team's new
 * position, without advancing the turn number.
 */
export function resumePlacedTeams(state: GameState): void {
  assertPlaying(state);
  for (const team of state.teams) team.hasPlayed = true;
  startTurnFor(state, state.currentTeam);
}

/**
 * Pick a random word for `category`, preferring words not yet used this game.
 * Randomness is injected for testability.
 */
export function pickWord(
  bank: Record<Category, string[]>,
  category: Category,
  used: readonly string[],
  rng: () => number = Math.random,
): string {
  const all = bank[category] ?? [];
  if (all.length === 0) throw new GameError(`No words in category ${category}`);
  const usedSet = new Set(used);
  const fresh = all.filter((w) => !usedSet.has(w));
  const pool = fresh.length > 0 ? fresh : all;
  return pool[Math.floor(rng() * pool.length)];
}
