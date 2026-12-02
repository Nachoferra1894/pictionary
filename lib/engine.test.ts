import { describe, expect, it } from "vitest";

import {
  BOARD,
  FINISH_INDEX,
  START_INDEX,
  isAllPlaySquare,
  squareAt,
  type Category,
} from "./board";
import {
  GameError,
  allPlayPick,
  applyRoll,
  changeWord,
  createGame,
  endGame,
  failTurn,
  pickWord,
  revealWord,
  rollDice,
  winTurn,
  type GameConfig,
  type GameState,
  type TeamState,
} from "./engine";

const baseConfig: GameConfig = {
  diceCount: 1,
  timerSeconds: 60,
  salida: false,
  maxConsecutiveWins: null,
};

function team(name: string, color: string, players: string[] = []): TeamState {
  return { name, color, players, playerIdx: 0, position: 0, winStreak: 0, lostLastTurn: false };
}

function twoTeams(config: Partial<GameConfig> = {}): GameState {
  return createGame({ ...baseConfig, ...config }, [team("Rojos", "#e11d48"), team("Azules", "#2563eb")]);
}

/** Win the current turn with the given roll (word auto-revealed). */
function win(state: GameState, roll: number[]): void {
  revealWord(state, "test");
  winTurn(state, roll);
}

/**
 * Park team 0 on FINISH using max rolls (diceCount must be 2, salida on so
 * team 1's repeated failed turns never need a roll), leaving team 0's final
 * Todos Juegan turn active.
 */
function parkOnFinish(state: GameState): void {
  while (state.teams[0].position < FINISH_INDEX) {
    // Team 0's turn: a mid-track AP square is resolved as an All Play win.
    if (state.turn.phase === "await-allplay-pick") {
      revealWord(state, "allplay");
      allPlayPick(state, 0, [6, 6]);
    } else {
      win(state, [6, 6]);
    }
    if (state.teams[0].position < FINISH_INDEX) fail(state); // team 1 fails
  }
  fail(state); // team 1 fails → team 0's final Todos Juegan turn
}

/** Fail the current turn (timeout / give-up; word auto-revealed). */
function fail(state: GameState): void {
  revealWord(state, "test");
  failTurn(state);
}

describe("board data", () => {
  it("round-trips through JSON unchanged", () => {
    const round = JSON.parse(JSON.stringify(BOARD));
    expect(round).toEqual(BOARD);
  });

  it("has ~55 squares, START first (yellow-P) and FINISH last (AP)", () => {
    expect(BOARD).toHaveLength(55);
    expect(START_INDEX).toBe(0);
    expect(FINISH_INDEX).toBe(54);
    expect(squareAt(START_INDEX).category).toBe("personPlaceAnimal");
    expect(squareAt(START_INDEX).special).toBe("start");
    expect(squareAt(FINISH_INDEX).category).toBe("allPlay");
    expect(squareAt(FINISH_INDEX).special).toBe("finish");
  });

  it("repeats the P O A D AP cycle with AP every 5th square", () => {
    const cycle = ["personPlaceAnimal", "object", "action", "difficult", "allPlay"];
    BOARD.forEach((sq, i) => expect(sq.category).toBe(cycle[i % 5]));
    for (let i = 4; i < BOARD.length; i += 5) expect(isAllPlaySquare(i)).toBe(true);
  });

  it("keeps every square inside the 11×11 grid with unique coordinates", () => {
    const seen = new Set<string>();
    for (const sq of BOARD) {
      expect(sq.row).toBeGreaterThanOrEqual(0);
      expect(sq.row).toBeLessThan(11);
      expect(sq.col).toBeGreaterThanOrEqual(0);
      expect(sq.col).toBeLessThan(11);
      expect(seen.has(`${sq.row},${sq.col}`)).toBe(false);
      seen.add(`${sq.row},${sq.col}`);
    }
  });

  it("has consecutive squares on adjacent grid cells", () => {
    for (let i = 1; i < BOARD.length; i++) {
      const a = BOARD[i - 1];
      const b = BOARD[i];
      const dist = Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
      expect(dist).toBe(1);
    }
  });
});

describe("setup validation", () => {
  it("accepts 2–4 teams and rejects others", () => {
    expect(() => createGame(baseConfig, [team("A", "#fff")])).toThrow(GameError);
    expect(() =>
      createGame(baseConfig, [team("A", "#fff"), team("B", "#000"), team("C", "#111"), team("D", "#222"), team("E", "#333")]),
    ).toThrow(GameError);
    expect(() => createGame(baseConfig, [team("A", "#fff"), team("B", "#000")])).not.toThrow();
  });

  it("bounds the timer to 15–300 seconds and dice to 1–2", () => {
    const teams = [team("A", "#fff"), team("B", "#000")];
    expect(() => createGame({ ...baseConfig, timerSeconds: 10 }, teams)).toThrow(GameError);
    expect(() => createGame({ ...baseConfig, timerSeconds: 301 }, teams)).toThrow(GameError);
    expect(() => createGame({ ...baseConfig, timerSeconds: 300 }, teams)).not.toThrow();
    expect(() => createGame({ ...baseConfig, timerSeconds: 15 }, teams)).not.toThrow();
    expect(() => createGame({ ...baseConfig, diceCount: 3 as 1 | 2 }, teams)).toThrow(GameError);
  });
});

describe("turn flow", () => {
  it("starts with team 0 drawing the START square without rolling", () => {
    const state = twoTeams();
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(START_INDEX);
    expect(state.turn.category).toBe("personPlaceAnimal");
  });

  it("moves by the 2-dice sum after a win and passes the turn", () => {
    const state = twoTeams({ diceCount: 2 });
    win(state, [3, 4]); // sum 7
    expect(state.teams[0].position).toBe(7);
    expect(state.turn.team).toBe(1);
    // Team 1's first turn draws its standing square (START), no roll.
    expect(state.turn.square).toBe(START_INDEX);
  });

  it("salida OFF: a lost turn starts with a roll and draws where it lands", () => {
    const state = twoTeams({ salida: false });
    fail(state); // team 0 loses on START
    expect(state.turn.team).toBe(1);
    fail(state); // team 1 loses too
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-roll");
    expect(state.turn.square).toBeNull();

    applyRoll(state, [2]);
    expect(state.teams[0].position).toBe(2);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(2);
    expect(state.turn.category).toBe("action");
  });

  it("salida OFF: rolling onto an All Play square starts an All Play turn", () => {
    const state = twoTeams({ salida: false });
    fail(state);
    fail(state);
    applyRoll(state, [4]); // lands on square 4 (AP)
    expect(state.teams[0].position).toBe(4);
    expect(state.turn.phase).toBe("await-allplay-pick");
    expect(state.turn.category).toBe("allPlay");
    expect(state.turn.finishAP).toBe(false);
  });

  it("salida ON: a lost turn redraws the current square without rolling", () => {
    const state = twoTeams({ salida: true });
    win(state, [3]); // team 0 → square 3
    fail(state); // team 1 fails on START
    // Team 0's turn: they won, so they draw where they stand (square 3).
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(3);

    // Team 0 fails from square 3; salida ON → next turn redraws square 3, no roll.
    fail(state);
    expect(state.teams[0].lostLastTurn).toBe(true);
    expect(state.turn.team).toBe(1);
    fail(state);
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(3);
  });

  it("treats a timeout like any other failed turn", () => {
    const state = twoTeams({ salida: true });
    revealWord(state, "timeout word"); // timer would expire here
    failTurn(state); // timeout fires
    expect(state.teams[0].lostLastTurn).toBe(true);
    expect(state.turn.team).toBe(1);
  });

  it("allows resolving turns without a word in remote-word (room) mode", () => {
    const state = twoTeams({ remoteWord: true });
    winTurn(state, [1]); // no revealWord: the server owns the word
    expect(state.turn.team).toBe(1);
    revealWord(state, "x"); // solo-style reveal still works if ever called
    failTurn(state);
    expect(state.turn.team).toBe(0);
  });

  it("requires the word to be revealed before resolving a turn", () => {
    const state = twoTeams();
    expect(() => winTurn(state, [1])).toThrow(GameError);
    expect(() => failTurn(state)).toThrow(GameError);
  });

  it("rotates the drawer through each team's players", () => {
    const state = createGame(baseConfig, [
      team("A", "#e11d48", ["Ana", "Bea"]),
      team("B", "#2563eb", ["Cleo"]),
    ]);
    expect(state.turn.drawerPlayer).toBe("Ana");
    win(state, [1]);
    expect(state.turn.drawerPlayer).toBe("Cleo");
    win(state, [1]);
    expect(state.turn.drawerPlayer).toBe("Bea");
  });
});

describe("all play", () => {
  it("rotates the All Play drawer so no team draws twice in a row", () => {
    const state = twoTeams({ diceCount: 2 });
    // Push both teams onto AP squares (index 4 / 9).
    win(state, [2, 2]); // team 0 → 4; team 1 draws START
    win(state, [4, 5]); // team 1 → 9; team 0 draws square 4 (AP)
    expect(state.turn.phase).toBe("await-allplay-pick");
    const firstDrawer = state.turn.drawerTeam;
    revealWord(state, "allplay");
    allPlayPick(state, 1, [1, 1]); // team 1 answered first, moves to 11
    expect(state.teams[1].position).toBe(11);
    // Team 1's turn (square 11); win it so team 0 reaches its AP square 4 turn.
    win(state, [1, 3]); // team 1 → 15
    expect(state.turn.phase).toBe("await-allplay-pick");
    expect(state.turn.drawerTeam).not.toBe(firstDrawer);
  });

  it("ends the game when a team on FINISH wins a Todos Juegan word", () => {
    const state = twoTeams({ diceCount: 2, salida: true });
    parkOnFinish(state);
    expect(state.teams[0].position).toBe(FINISH_INDEX);
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
    expect(state.turn.phase).toBe("await-allplay-pick");
    expect(state.turn.category).toBe("allPlay");

    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
    expect(state.turn.phase).toBe("await-allplay-pick");
    expect(state.turn.category).toBe("allPlay");

    // Another team answers first: it just rolls and moves, game continues.
    revealWord(state, "allplay");
    allPlayPick(state, 1, [1, 2]);
    expect(state.phase).toBe("playing");
    expect(state.teams[1].position).toBe(3);

    // Fast-forward to team 0's next finish AP and let team 0 win it.
    fail(state); // team 1 fails on its square
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
    revealWord(state, "allplay2");
    allPlayPick(state, 0);
    expect(state.phase).toBe("finished");
    expect(state.winner).toBe(0);
  });

  it("keeps a parked team trying when nobody answers its finish turn", () => {
    const state = twoTeams({ diceCount: 2, salida: true });
    parkOnFinish(state);
    revealWord(state, "allplay");
    allPlayPick(state, null); // nobody answers the finish AP
    expect(state.phase).toBe("playing");
    // Turn passes; team 1 fails again and team 0 gets another finish AP turn.
    fail(state);
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
  });

  it("lets a parked team win via any All Play word, not only its own turn", () => {
    const state = twoTeams({ diceCount: 2, salida: true });
    parkOnFinish(state);
    // Team 0's finish AP: team 1 answers first → it rolls and moves instead.
    revealWord(state, "allplay");
    allPlayPick(state, 1, [1, 2]);
    expect(state.phase).toBe("playing");
    // Team 1 fails → team 0 (still parked) gets another finish AP and wins it.
    fail(state);
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
    revealWord(state, "allplay");
    allPlayPick(state, 0);
    expect(state.phase).toBe("finished");
    expect(state.winner).toBe(0);
  });
});

describe("max consecutive wins cap", () => {
  it("passes the turn of a team that reached the cap", () => {
    const state = twoTeams({ maxConsecutiveWins: 1 });
    win(state, [1]); // team 0 wins → streak 1
    expect(state.turn.team).toBe(1);
    fail(state); // team 1 loses (streak 0)
    // Team 0 reached the cap: its turn is skipped (and reset), team 1 goes again.
    expect(state.turn.team).toBe(1);
    expect(state.teams[0].winStreak).toBe(0);
  });

  it("counts consecutive wins across intervening lost turns of other teams", () => {
    const state = twoTeams({ maxConsecutiveWins: 2, salida: true });
    win(state, [1]); // team 0 streak 1
    fail(state); // team 1 loses
    win(state, [1]); // team 0 streak 2 → cap reached
    fail(state); // team 1 loses again
    expect(state.turn.team).toBe(1); // team 0 skipped
  });

  it("does not skip when the cap is infinite", () => {
    const state = twoTeams({ maxConsecutiveWins: null });
    win(state, [1]);
    fail(state);
    expect(state.turn.team).toBe(0);
  });
});

describe("words", () => {
  it("changes the word only within the same category", () => {
    const state = twoTeams();
    revealWord(state, "pyramid");
    changeWord(state, "sphinx", "personPlaceAnimal");
    expect(state.turn.word).toBe("sphinx");
    expect(() => changeWord(state, "hammer", "object")).toThrow(GameError);
    expect(state.turn.word).toBe("sphinx");
  });

  it("prefers unused words and falls back when the bank is exhausted", () => {
    const bank = { ...emptyBank(), object: ["uno", "dos"] };
    const used: string[] = [];
    expect(pickWord(bank, "object", used, () => 0)).toBe("uno");
    used.push("uno", "dos");
    expect(pickWord(bank, "object", used, () => 0)).toBe("uno"); // falls back to full bank
    expect(pickWord(bank, "object", ["otro"], () => 0)).toBe("uno"); // unused preferred
  });

  it("tracks dice rolls inside 1–6 per die", () => {
    const rng = () => 0.999;
    expect(rollDice(1, rng)).toEqual([6]);
    expect(rollDice(2, rng)).toEqual([6, 6]);
    const seq = rollDice(2, () => 0);
    expect(seq).toEqual([1, 1]);
  });
});

describe("end game", () => {
  it("ends manually without a winner", () => {
    const state = twoTeams();
    endGame(state);
    expect(state.phase).toBe("finished");
    expect(state.winner).toBeNull();
  });

  it("rejects turn actions after the game is over", () => {
    const state = twoTeams();
    endGame(state);
    expect(() => revealWord(state, "x")).toThrow(GameError);
  });
});

function emptyBank(): Record<Category, string[]> {
  return {
    personPlaceAnimal: [],
    object: [],
    action: [],
    difficult: [],
    allPlay: [],
  };
}
