"use client";

import { useEffect, useRef, useState } from "react";
import { rollDice, type GameState } from "@/lib/engine";
import { t, type Lang } from "@/lib/i18n";
import { CATEGORY_COLORS, Board } from "@/components/board";
import { Dice } from "@/components/dice";
import { DrawCanvas } from "@/components/canvas";
import type { Category } from "@/lib/board";

export interface TurnScreenProps {
  state: GameState;
  lang: Lang;
  mode: "solo" | "room";
  /** Show the drawing canvas during play (setup toggle, default off —
   * the board itself is always visible; many groups draw on paper). */
  showCanvas: boolean;
  /** Apply the turn-opening roll; the team moves and draws where it lands. */
  onRoll: (values: number[]) => void;
  /** The current team won; it keeps the turn. */
  onWin: () => void;
  /** Timeout or give-up. */
  onFail: () => void;
  /** All Play outcome: which team answered first (null = nobody). */
  onPick: (winner: number | null) => void;
  /** Solo only: reveal (or change) the word from the bank. */
  onRevealSolo: () => void;
  onChangeWordSolo: () => void;
}

type Stage = "gate" | "reveal" | "draw";

/** Dice spin duration; the result then waits for the "advance" tap so the
 * group has time to move the pawn on the physical board before play resumes. */
const SPIN_MS = 1500;

/** Category pill that mirrors the board square colors. */
function CategoryChip({ category, prefix, lang }: { category: Category; prefix?: string; lang: Lang }) {
  const s = t(lang);
  return (
    <span
      className="inline-flex items-center rounded-full px-4 py-1 text-xs font-bold tracking-widest uppercase text-black/80"
      style={{ backgroundColor: CATEGORY_COLORS[category] }}
    >
      {prefix != null ? `${prefix} · ` : ""}
      {s.categories[category]}
    </span>
  );
}

/** Team identity chip with its board-pawn color. */
function TeamChip({ name, color, size = "md" }: { name: string; color: string; size?: "md" | "lg" }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 font-semibold text-white ${
        size === "lg" ? "px-5 py-2 text-lg" : "px-3 py-1 text-sm"
      }`}
    >
      <span
        className={`rounded-full border-2 border-white shadow ${size === "lg" ? "h-4 w-4" : "h-3 w-3"}`}
        style={{ backgroundColor: color }}
      />
      {name}
    </span>
  );
}

export function TurnScreen(props: TurnScreenProps) {
  const { state, lang, mode } = props;
  const s = t(lang);
  const turn = state.turn;
  const team = state.teams[turn.team];
  const [stage, setStage] = useState<Stage>("gate");
  const [diceView, setDiceView] = useState<{ values: number[]; spinning: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(
    () => () => {
      for (const t of timersRef.current) clearTimeout(t);
    },
    [],
  );

  /**
   * Gate button: on turns that open with a roll, spin the dice, hold the
   * rolled result on screen, then move and continue to the draw. Otherwise
   * go straight to the word reveal (solo) or the canvas (room).
   */
  function gateReady() {
    if (diceView != null) return;
    if (turn.phase === "await-roll") {
      const values = rollDice(state.config.diceCount);
      setDiceView({ values, spinning: true });
      timersRef.current.push(
        setTimeout(() => setDiceView({ values, spinning: false }), SPIN_MS),
      );
    } else if (mode === "solo") {
      props.onRevealSolo();
      setStage("reveal");
    } else {
      setStage("draw");
    }
  }

  /** "Advance" tap on the dice overlay: the group moved the pawn, move on. */
  function advanceFromRoll() {
    if (diceView == null || diceView.spinning) return;
    const values = diceView.values;
    setDiceView(null);
    props.onRoll(values);
    // Solo: the rolled turn's word is not on the device yet — reveal it.
    if (mode === "solo") props.onRevealSolo();
    setStage(mode === "solo" ? "reveal" : "draw");
  }

  // --- Gate: pass screen (solo) / turn start (room); roll happens here ---
  if (stage === "gate") {
    const drawer = turn.drawerPlayer ?? state.teams[turn.drawerTeam].name;
    return (
      <main className="relative mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center gap-4 p-4 text-center">
        <Board teams={state.teams} lang={lang} />
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="eyebrow">
              {s.turn.yourTurn} {turn.team + 1}
            </span>
            <CategoryChip category={turn.category ?? "allPlay"} lang={lang} />
          </div>
          {mode === "solo" ? (
            <>
              <h1 className="text-3xl font-black tracking-tight uppercase">{s.turn.passScreen}</h1>
              <p className="text-zinc-300">
                {s.turn.drawer}: <span className="font-semibold text-white">{drawer}</span>
              </p>
              <p className="text-sm text-zinc-500">{s.turn.passScreenHint}</p>
            </>
          ) : (
            <>
              <h1 className="text-3xl font-black tracking-tight uppercase">
                {s.turn.yourTurn}: {team.name}
              </h1>
              <p className="text-zinc-300">
                {s.turn.drawer}: <span className="font-semibold text-white">{drawer}</span>
              </p>
              {turn.phase === "await-roll" && <p className="text-sm text-zinc-500">{s.turn.rollFirst}</p>}
            </>
          )}
        </div>
        <button
          onClick={gateReady}
          disabled={diceView != null}
          className="cta cursor-pointer rounded-2xl px-10 py-4 text-lg font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
        >
          {turn.phase === "await-roll" ? s.turn.roll : s.turn.ready}
        </button>
        {diceView != null && (
          <div
            className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-6 bg-black/80 backdrop-blur-sm"
            role="alert"
          >
            <Dice count={state.config.diceCount} values={diceView.values} spinning={diceView.spinning} />
            {!diceView.spinning && (
              <>
                <p className="text-lg font-extrabold tracking-wide uppercase text-white">
                  {s.turn.rollResult}: {diceView.values.reduce((a, b) => a + b, 0)}
                </p>
                <button
                  onClick={advanceFromRoll}
                  className="cta cursor-pointer rounded-2xl px-10 py-4 text-lg font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98]"
                >
                  {s.turn.advance}
                </button>
              </>
            )}
          </div>
        )}
      </main>
    );
  }

  // --- Word reveal (solo only; the word never renders here in room mode) ---
  if (stage === "reveal") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-6 text-center">
        <CategoryChip category={turn.category ?? "allPlay"} lang={lang} />
        <h1 className="max-w-full break-words text-5xl font-black tracking-tight uppercase">{turn.word}</h1>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => setStage("draw")}
            className="cta cursor-pointer rounded-2xl px-10 py-4 text-lg font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98]"
          >
            {s.turn.ready}
          </button>
          <button
            onClick={() => setConfirming(true)}
            className="cursor-pointer rounded-2xl border border-white/15 px-6 py-4 font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            {s.turn.changeWord}
          </button>
        </div>
        {confirming && (
          <div
            className="fixed inset-0 z-10 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="panel w-full max-w-xs p-6 text-center shadow-2xl">
              <p className="mb-5 text-white">{s.turn.changeWordConfirm}</p>
              <div className="flex justify-center gap-3">
                <button
                  onClick={() => setConfirming(false)}
                  className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
                >
                  {s.turn.changeWordNo}
                </button>
                <button
                  onClick={() => {
                    props.onChangeWordSolo();
                    setConfirming(false);
                  }}
                  className="cta cursor-pointer rounded-xl px-4 py-2 text-sm font-bold uppercase tracking-wide"
                >
                  {s.turn.changeWordYes}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    );
  }

  // --- Active drawing turn ---
  return <ActiveTurn {...props} />;
}

function ActiveTurn({ state, lang, mode, showCanvas, onWin, onFail, onPick }: TurnScreenProps) {
  const s = t(lang);
  const turn = state.turn;
  const team = state.teams[turn.team];
  const drawer = turn.drawerPlayer ?? state.teams[turn.drawerTeam].name;
  const [remaining, setRemaining] = useState(state.config.timerSeconds);
  const [expired, setExpired] = useState(false);
  const expiredRef = useRef(false);
  /** Set when the turn is resolved: solo first shows "the word was…", then
   * the stored resolver applies the outcome (win / fail / all-play pick). */
  const [outcome, setOutcome] = useState<{ win: boolean; apply: () => void } | null>(null);

  // Latest turn word / fail handler for the timer callback (refs, not deps:
  // the interval is created once per turn and fires the timeout at most once).
  const wordRef = useRef(turn.word);
  const onFailRef = useRef(onFail);
  const remainingRef = useRef(state.config.timerSeconds);
  useEffect(() => {
    wordRef.current = turn.word;
    onFailRef.current = onFail;
  });

  useEffect(() => {
    const id = setInterval(() => {
      remainingRef.current = Math.max(0, remainingRef.current - 1);
      setRemaining(remainingRef.current);
      if (remainingRef.current === 0 && !expiredRef.current) {
        expiredRef.current = true;
        setExpired(true);
        // Timeout = failed turn (salida rule applies). Solo: show the word first.
        if (wordRef.current != null) setOutcome({ win: false, apply: () => onFailRef.current() });
        else onFailRef.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  /** Win/pass tapped: solo shows "the word was…" first, then resolves.
   * `apply` defaults to the plain win/fail resolution. */
  function resolve(win: boolean, apply?: () => void) {
    const act = apply ?? (win ? onWin : onFail);
    if (turn.word != null) setOutcome({ win, apply: act });
    else act();
  }

  const warning = remaining <= 10;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-3 p-4">
      <Board teams={state.teams} lang={lang} />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <TeamChip name={`${s.turn.yourTurn}: ${team.name}`} color={team.color} />
        <span
          className={`rounded-xl border px-4 py-1.5 text-xl font-black tabular-nums transition-colors ${
            warning
              ? "animate-pulse border-red-500/50 bg-red-500/15 text-red-400"
              : "border-white/10 bg-white/5 text-white"
          }`}
          aria-live="off"
        >
          {remaining}s
        </span>
      </header>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
        <span>
          {s.turn.drawer}: <span className="font-semibold text-zinc-200">{drawer}</span>
        </span>
        <span className="text-zinc-600" aria-hidden>
          ·
        </span>
        <span>
          {s.turn.drawSquare}: <span className="font-semibold text-zinc-200">{s.categories[turn.category ?? "allPlay"]}</span>
        </span>
      </p>

      {turn.phase === "await-allplay-pick" && (
        <p className="rounded-xl border border-[#f4501e]/40 bg-[#f4501e]/10 px-4 py-2.5 text-center text-sm font-medium text-orange-200">
          {mode === "solo" && turn.word != null ? `${s.turn.allPlay}: ${turn.word}` : s.turn.lookCard}
        </p>
      )}

      {showCanvas && <DrawCanvas lang={lang} />}

      {turn.phase === "await-draw-outcome" ? (
        <div className="flex gap-3">
          <button
            onClick={() => resolve(true)}
            disabled={expired}
            className="flex-1 cursor-pointer rounded-2xl bg-[#36b373] py-4 text-lg font-extrabold tracking-wide uppercase text-black shadow-[0_8px_28px_rgba(54,179,115,0.3)] transition-transform active:scale-[0.98] hover:bg-[#43c983] disabled:opacity-40 disabled:shadow-none"
          >
            {s.turn.correct}
          </button>
          <button
            onClick={() => resolve(false)}
            disabled={expired}
            className="flex-1 cursor-pointer rounded-2xl border border-white/15 py-4 font-semibold text-zinc-300 uppercase tracking-wide transition hover:border-white/40 hover:text-white disabled:opacity-40"
          >
            {s.turn.giveUp}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-center text-sm font-semibold tracking-wide uppercase text-zinc-400">{s.turn.allPickTeam}</p>
          <div className="grid grid-cols-2 gap-2">
            {state.teams.map((tm, i) => (
              <button
                key={i}
                onClick={() => resolve(true, () => onPick(i))}
                disabled={expired || outcome != null}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-3.5 font-semibold text-white transition hover:bg-white/10 disabled:opacity-40"
                style={{ boxShadow: `inset 3px 0 0 ${tm.color}` }}
              >
                <span className="h-3.5 w-3.5 rounded-full border-2 border-white" style={{ backgroundColor: tm.color }} />
                {tm.name}
              </button>
            ))}
          </div>
          <button
            onClick={() => resolve(false, () => onPick(null))}
            disabled={expired || outcome != null}
            className="cursor-pointer rounded-xl border border-white/10 py-2.5 text-sm font-semibold text-zinc-400 transition hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            {s.turn.nobody}
          </button>
        </div>
      )}

      {outcome != null && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-black/85 p-6 text-center backdrop-blur-sm"
          role="alert"
        >
          <span
            className={`eyebrow ${outcome.win ? "text-emerald-400" : "text-zinc-400"}`}
          >
            {outcome.win ? s.turn.correct : expired ? s.turn.timeUp : s.turn.turnPassed}
          </span>
          <p className="text-zinc-300">{s.turn.wordWas}</p>
          <h2 className="max-w-full break-words text-4xl font-black tracking-tight text-white uppercase sm:text-5xl">
            {turn.word}
          </h2>
          <button
            onClick={outcome.apply}
            className="cta cursor-pointer rounded-2xl px-10 py-4 text-lg font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98]"
          >
            {s.turn.continue}
          </button>
        </div>
      )}
    </main>
  );
}
