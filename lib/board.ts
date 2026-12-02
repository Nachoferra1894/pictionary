import boardJson from "../data/board.json";

/**
 * Categories are identified by square color on the physical board:
 * P/yellow → personPlaceAnimal, O/blue → object, A/orange → action,
 * D/green → difficult, AP/red → allPlay.
 */
export type Category =
  | "personPlaceAnimal"
  | "object"
  | "action"
  | "difficult"
  | "allPlay";

export type SquareSpecial = "start" | "finish" | null;

export interface Square {
  /** Position along the track, 0-based. Square 0 is START. */
  index: number;
  category: Category;
  /** Grid coordinates digitized from the supplied board image (11×11 grid). */
  row: number;
  col: number;
  special: SquareSpecial;
}

interface BoardFile {
  version: number;
  squares: Square[];
}

const file = boardJson as BoardFile;

export const BOARD: Square[] = file.squares;

export const BOARD_SIZE = 11; // grid is 11×11

export const START_INDEX = BOARD.findIndex((s) => s.special === "start");
export const FINISH_INDEX = BOARD.findIndex((s) => s.special === "finish");

export function squareAt(index: number): Square {
  const sq = BOARD[index];
  if (!sq) throw new Error(`No square at index ${index}`);
  return sq;
}

export function isAllPlaySquare(index: number): boolean {
  return squareAt(index).category === "allPlay";
}
