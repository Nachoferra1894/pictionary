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
  placeTeam,
  revealWord,
  resumePlacedTeams,
  rollDice,
  skipTurn,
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
  return {
    name,
    color,
    players,
    playerIdx: 0,
    position: 0,
    winStreak: 0,
    lostLastTurn: false,
    hasPlayed: false,
  };
}

function twoTeams(config: Partial<GameConfig> = {}): GameState {
  return createGame(
    { ...baseConfig, ...config },
    [team("Rojos", "#e11d48"), team("Azules", "#2563eb")],
  );
}

/** Win the current turn (word auto-revealed). The team keeps the turn. */
function win(state: GameState): void {
  revealWord(state, "test");
  winTurn(state);
}

/** Fail the current turn (timeout / give-up; word auto-revealed). */
function fail(state: GameState): void {
  revealWord(state, "test");
  failTurn(state);
}

/**
 * Park team 0 on FINISH using max rolls (diceCount must be 2, salida on so
 * no roll-first surprises for team 1 — which never gets to play), leaving
 * team 0's final Todos Juegan turn active.
 */
function parkOnFinish(state: GameState): void {
  while (state.teams[0].position < FINISH_INDEX) {
    if (state.turn.phase === "await-roll") {
      applyRoll(state, [6, 6]);
    } else if (state.turn.phase === "await-allplay-pick") {
      revealWord(state, "allplay");
      allPlayPick(state, 0);
    } else {
      win(state);
    }
  }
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
      createGame(
        baseConfig,
        [team("A", "#fff"), team("B", "#000"), team("C", "#111"), team("D", "#222"), team("E", "#333")],
      ),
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

  it("a winning team keeps the turn and rolls before drawing again", () => {
    const state = twoTeams({ diceCount: 2 });
    win(state); // first turn: no roll
    expect(state.turn.team).toBe(0); // winner continues
    expect(state.turn.phase).toBe("await-roll");
    applyRoll(state, [3, 4]); // 2-dice sum moves before drawing
    expect(state.teams[0].position).toBe(7);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(7);
    expect(state.turn.category).toBe("action");
    win(state);
    expect(state.turn.team).toBe(0); // still going
    expect(state.turn.phase).toBe("await-roll");
  });

  it("salida OFF: a lost turn passes to the next team, which rolls first", () => {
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
    win(state); // team 0 keeps the turn
    applyRoll(state, [3]); // roll before drawing → square 3
    fail(state); // team 0 fails from square 3
    // Team 1's very first turn draws its standing square (START).
    expect(state.turn.team).toBe(1);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(START_INDEX);
    fail(state); // team 1 fails too
    // Salida ON: team 0 redraws its current square (3), no roll.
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

  it("requires the word to be revealed before resolving a turn", () => {
    const state = twoTeams();
    expect(() => winTurn(state)).toThrow(GameError);
    expect(() => failTurn(state)).toThrow(GameError);
  });

  it("allows resolving turns without a word in remote-word (room) mode", () => {
    const state = twoTeams({ remoteWord: true });
    winTurn(state); // no revealWord: the server owns the word
    expect(state.turn.team).toBe(0); // winner continues
    applyRoll(state, [1]); // roll before drawing
    failTurn(state); // a timeout can hit without a local word
    expect(state.turn.team).toBe(1);
  });

  it("skipTurn passes the turn without the salida penalty or streak changes", () => {
    const state = twoTeams({ salida: true });
    fail(state); // team 0 loses: imprisoned, team 1 plays
    win(state); // team 1 wins its first turn and keeps the turn
    expect(state.teams[1].winStreak).toBe(1);
    applyRoll(state, [3]); // roll before drawing
    skipTurn(state); // manual rescue pass
    expect(state.currentTeam).toBe(0);
    // No salida penalty for team 1 (streak and flags untouched), and team 0
    // keeps its salida imprisonment (it redraws its square without rolling).
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.team).toBe(0);
    expect(state.teams[1].winStreak).toBe(1);
    expect(state.teams[1].lostLastTurn).toBe(false);
  });

  it("skipTurn is not allowed while awaiting the roll", () => {
    const state = twoTeams();
    win(state); // winner keeps the turn and rolls first
    expect(state.turn.phase).toBe("await-roll");
    expect(() => skipTurn(state)).toThrow(GameError);
  });

  it("rotates the drawer through each team's players", () => {
    const state = createGame(baseConfig, [
      team("A", "#e11d48", ["Ana", "Bea"]),
      team("B", "#2563eb", ["Cleo"]),
    ]);
    expect(state.turn.drawerPlayer).toBe("Ana");
    win(state);
    applyRoll(state, [1]);
    expect(state.turn.drawerPlayer).toBe("Bea");
    win(state);
    applyRoll(state, [1]);
    expect(state.turn.drawerPlayer).toBe("Ana");
    fail(state); // team A fails → team B's first turn
    expect(state.turn.drawerPlayer).toBe("Cleo");
  });
});

describe("all play", () => {
  it("rotates the All Play drawer so no team draws twice in a row", () => {
    const state = twoTeams({ diceCount: 2 });
    win(state); // team 0 keeps the turn
    applyRoll(state, [2, 2]); // → square 4 (AP); drawer = team 0 (first AP)
    expect(state.turn.phase).toBe("await-allplay-pick");
    const firstDrawer = state.turn.drawerTeam;
    revealWord(state, "allplay");
    allPlayPick(state, 1); // team 1 answered first; it keeps the turn
    // Team 1's first turn draws its standing square; then it rolls onto AP 9.
    win(state);
    applyRoll(state, [4, 5]);
    expect(state.teams[1].position).toBe(9);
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

    // Another team answers first: it keeps the turn, game continues.
    revealWord(state, "allplay");
    allPlayPick(state, 1);
    expect(state.phase).toBe("playing");
    expect(state.teams[1].position).toBe(START_INDEX); // its first turn: no roll yet

    // Team 1 fails; team 0 (still parked) rolls (clamped on FINISH) and gets
    // another finish AP, which it wins → game over.
    fail(state);
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-roll");
    applyRoll(state, [1, 1]);
    expect(state.teams[0].position).toBe(FINISH_INDEX);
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
    // Turn passes; team 1 fails and team 0 gets another finish AP turn.
    fail(state);
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
  });

  it("salida: a team that lost stays imprisoned even if it wins an All Play word as answerer", () => {
    const state = twoTeams({ diceCount: 1, salida: true });
    fail(state); // team 0 loses turn 1 → imprisoned on square 0
    win(state); // team 1's first turn: draws its standing square, wins, keeps turn
    applyRoll(state, [4]); // team 1 → square 4 (All Play)
    expect(state.turn.phase).toBe("await-allplay-pick");
    revealWord(state, "allplay");
    allPlayPick(state, 0); // imprisoned team 0 answers first — wins the turn
    expect(state.teams[0].lostLastTurn).toBe(true); // prison holds
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-draw-outcome"); // draws its square, no roll
    expect(state.turn.square).toBe(0);

    // Winning its square's category on its turn lifts the imprisonment.
    win(state);
    expect(state.teams[0].lostLastTurn).toBe(false);
    applyRoll(state, [4]);
    expect(state.turn.phase).toBe("await-allplay-pick"); // rolled and moved on
  });

  it("salida off: an All Play winner that lost its last turn still rolls", () => {
    const state = twoTeams({ diceCount: 1, salida: false });
    fail(state);
    win(state); // team 1 wins and keeps the turn
    applyRoll(state, [4]); // → All Play
    revealWord(state, "allplay");
    allPlayPick(state, 0);
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-roll"); // no prison: always rolls
  });

  it("the playing team winning its own All Play turn is never imprisoned", () => {
    const state = twoTeams({ diceCount: 1, salida: true });
    fail(state); // team 0 loses turn 1 → imprisoned on square 0
    win(state); // team 1 wins and keeps the turn
    applyRoll(state, [4]); // → All Play, drawer from team 1
    revealWord(state, "allplay");
    allPlayPick(state, 1); // the playing team answers its own AP first
    expect(state.teams[1].lostLastTurn).toBe(false);
    expect(state.turn.team).toBe(1);
    expect(state.turn.phase).toBe("await-roll");
  });

  it("lets a parked team win via any All Play word, not only its own turn", () => {
    const state = twoTeams({ diceCount: 2, salida: true });
    parkOnFinish(state);
    // Team 0's finish AP: team 1 answers first → it keeps the turn.
    revealWord(state, "allplay");
    allPlayPick(state, 1);
    expect(state.phase).toBe("playing");
    // Team 1 fails → team 0 (parked) rolls (clamped) into another finish AP.
    fail(state);
    applyRoll(state, [2, 2]);
    expect(state.turn.team).toBe(0);
    expect(state.turn.finishAP).toBe(true);
    revealWord(state, "allplay");
    allPlayPick(state, 0);
    expect(state.phase).toBe("finished");
    expect(state.winner).toBe(0);
  });
});

describe("max consecutive wins cap", () => {
  it("passes the turn when the winning team reaches the cap", () => {
    const state = twoTeams({ maxConsecutiveWins: 1 });
    win(state); // streak 1 → cap hit: reset and pass
    expect(state.turn.team).toBe(1);
    expect(state.teams[0].winStreak).toBe(0);
  });

  it("a team wins consecutive turns up to the cap, then the turn passes", () => {
    const state = twoTeams({ maxConsecutiveWins: 2, salida: true });
    win(state);
    applyRoll(state, [1]);
    win(state); // streak 2 → cap
    expect(state.turn.team).toBe(1);
    expect(state.teams[0].winStreak).toBe(0);
  });

  it("does not pass the turn when the cap is infinite", () => {
    const state = twoTeams({ maxConsecutiveWins: null });
    win(state);
    expect(state.turn.team).toBe(0);
  });
});

describe("manual placement (resume)", () => {
  it("places teams and re-derives the current turn without advancing the turn number", () => {
    const state = twoTeams({ diceCount: 1, salida: true });
    fail(state); // team 1's turn next
    const turnNumber = state.turnNumber;
    placeTeam(state, 0, 10);
    placeTeam(state, 1, 20);
    resumePlacedTeams(state);
    expect(state.turnNumber).toBe(turnNumber);
    expect(state.teams[0].position).toBe(10);
    expect(state.teams[1].position).toBe(20);
    expect(state.currentTeam).toBe(1);
    expect(state.turn.team).toBe(1);
    expect(state.turn.phase).toBe("await-roll"); // resumed play: rolls apply
  });

  it("salida prison still applies to a resumed team that lost its last turn", () => {
    const state = twoTeams({ diceCount: 1, salida: true });
    fail(state); // team 0 loses turn 1 → imprisoned; team 1's turn
    win(state); // team 1 draws its standing square, wins, keeps the turn
    applyRoll(state, [1]); // team 1 moves to square 1
    fail(state); // team 1 loses → also imprisoned; team 0's prison turn
    placeTeam(state, 0, 7);
    placeTeam(state, 1, 3);
    resumePlacedTeams(state);
    expect(state.teams[0].position).toBe(7);
    expect(state.teams[1].position).toBe(3);
    expect(state.turn.team).toBe(0);
    expect(state.turn.phase).toBe("await-draw-outcome");
    expect(state.turn.square).toBe(7); // team 0 draws its new square (prison)
  });

  it("rejects invalid teams and squares", () => {
    const state = twoTeams();
    expect(() => placeTeam(state, 2, 0)).toThrow(GameError);
    expect(() => placeTeam(state, -1, 0)).toThrow(GameError);
    expect(() => placeTeam(state, 0, -1)).toThrow(GameError);
    expect(() => placeTeam(state, 0, FINISH_INDEX + 1)).toThrow(GameError);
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
