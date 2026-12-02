import {
  BOARD,
  BOARD_SIZE,
  FINISH_INDEX,
  START_INDEX,
  type Category,
} from "@/lib/board";
import type { TeamState } from "@/lib/engine";
import { t, type Lang } from "@/lib/i18n";

/** Square colors digitized from the supplied board image. */
export const CATEGORY_COLORS: Record<Category, string> = {
  personPlaceAnimal: "#ffe600", // P yellow
  object: "#7c86c6", // O blue
  action: "#f2b56b", // A orange
  difficult: "#36b373", // D green
  allPlay: "#f4501e", // AP red
};

/** Square letters on the physical board; the Spanish edition uses TD. */
const LETTERS: Record<Lang, Record<Category, string>> = {
  es: { personPlaceAnimal: "P", object: "O", action: "A", difficult: "D", allPlay: "TD" },
  en: { personPlaceAnimal: "P", object: "O", action: "A", difficult: "D", allPlay: "AP" },
};

/** Pawns grouped per square so co-located teams sit side by side. */
function pawnsBySquare(teams: TeamState[]): Map<number, { team: TeamState; idx: number }[]> {
  const map = new Map<number, { team: TeamState; idx: number }[]>();
  teams.forEach((team, idx) => {
    const list = map.get(team.position) ?? [];
    list.push({ team, idx });
    map.set(team.position, list);
  });
  return map;
}

export function Board({
  teams,
  lang,
  onSquareClick,
}: {
  teams: TeamState[];
  lang: Lang;
  /** Placement mode: squares become tappable buttons. */
  onSquareClick?: (square: number) => void;
}) {
  const s = t(lang);
  const pawns = pawnsBySquare(teams);

  return (
    <div
      className="relative mx-auto grid w-full max-w-[560px] gap-0 rounded-lg bg-black p-[2%] shadow-lg"
      style={{
        aspectRatio: "1 / 1",
        gridTemplateColumns: `repeat(${BOARD_SIZE}, 1fr)`,
        gridTemplateRows: `repeat(${BOARD_SIZE}, 1fr)`,
      }}
      role={onSquareClick == null ? "img" : "group"}
      aria-label={s.appName}
    >
      {BOARD.map((sq) => {
        const here = pawns.get(sq.index) ?? [];
        const content = (
          <>
            <span
              className={`font-bold text-black/80 ${sq.category === "allPlay" ? "text-[9px] sm:text-sm" : "text-[10px] sm:text-base"}`}
            >
              {LETTERS[lang][sq.category]}
            </span>
            {sq.index === START_INDEX && (
              <span className="absolute inset-0 flex items-center justify-center text-[6px] font-semibold uppercase text-black/70 sm:text-[9px]">
                {s.board.start}
              </span>
            )}
            {sq.index === FINISH_INDEX && (
              <span className="absolute inset-0 flex items-center justify-center text-[6px] font-semibold uppercase text-black/70 sm:text-[9px]">
                {s.board.finish}
              </span>
            )}
            {here.length > 0 && (
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-[2px] pb-[2px]">
                {here.map(({ team, idx }) => (
                  <span
                    key={idx}
                    title={team.name}
                    className="block h-2.5 w-2.5 rounded-full border-2 border-white shadow sm:h-3.5 sm:w-3.5"
                    style={{ backgroundColor: team.color }}
                  />
                ))}
              </div>
            )}
          </>
        );
        const style = {
          gridColumn: sq.col + 1,
          gridRow: sq.row + 1,
          backgroundColor: CATEGORY_COLORS[sq.category],
        };
        return onSquareClick == null ? (
          <div key={sq.index} className="relative flex items-center justify-center border border-black/20" style={style}>
            {content}
          </div>
        ) : (
          <button
            key={sq.index}
            type="button"
            onClick={() => onSquareClick(sq.index)}
            className="relative flex cursor-pointer items-center justify-center border border-black/20 transition hover:brightness-110 active:scale-95"
            style={style}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
