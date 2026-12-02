"use client";

import { useEffect, useRef, useState } from "react";
import { rollDice, type GameState } from "@/lib/engine";
import { t, type Lang } from "@/lib/i18n";
import { Board } from "@/components/board";
import { Dice } from "@/components/dice";
import { DrawCanvas } from "@/components/canvas";

export interface TurnScreenProps {
  state: GameState;
  lang: Lang;
  mode: "solo" | "room";
  /** Apply the salida-OFF roll that starts the turn. */
  onRoll: (values: number[]) => void;
  /** The current team won; values are the dice it now rolls to move. */
  onWin: (values: number[]) => void;
  /** Timeout or give-up. */
  onFail: () => void;
  /** All Play outcome: which team answered first (null = nobody). */
  onPick: (winner: number | null, values?: number[]) => void;
  /** Solo only: reveal (or change) the word from the bank. */
  onRevealSolo: () => void;
  onChangeWordSolo: () => void;
}

type Stage = "gate" | "reveal" | "draw";

const SPIN_MS = 900;

export function TurnScreen(props: TurnScreenProps) {
  const { state, lang, mode } = props;
  const s = t(lang);
  const turn = state.turn;
  const team = state.teams[turn.team];
  const [stage, setStage] = useState<Stage>("gate");
  const [spinning, setSpinning] = useState<number[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (spinTimer.current != null) clearTimeout(spinTimer.current);
  }, []);

  function spinThen(values: number[], action: () => void) {
    setSpinning(values);
    spinTimer.current = setTimeout(() => {
      setSpinning(null);
      action();
    }, SPIN_MS);
  }

  // --- Roll-first gate (salida OFF after a lost turn) ---
  if (turn.phase === "await-roll") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="text-xl font-semibold">{team.name}</p>
        <p>{s.turn.rollFirst}</p>
        <button
          disabled={spinning != null}
          onClick={() => {
            const values = rollDice(state.config.diceCount);
            spinThen(values, () => props.onRoll(values));
          }}
          className="rounded-lg bg-zinc-900 px-8 py-3 text-lg font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900"
        >
          {s.turn.roll}
        </button>
        {spinning != null && <Dice count={state.config.diceCount} values={spinning} spinning />}
      </main>
    );
  }

  // --- Gate: pass screen (solo) / turn start (room) ---
  if (stage === "gate") {
    const drawer = turn.drawerPlayer ?? state.teams[turn.drawerTeam].name;
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center gap-4 p-4 text-center">
        <Board teams={state.teams} lang={lang} />
        <p className="text-sm text-zinc-500">
          {s.turn.yourTurn} {turn.team + 1} · {s.categories[turn.category ?? "allPlay"]}
        </p>
        {mode === "solo" ? (
          <>
            <h1 className="text-2xl font-bold">{s.turn.passScreen}</h1>
            <p>
              {s.turn.drawer}: <span className="font-semibold">{drawer}</span>
            </p>
            <p className="text-sm text-zinc-500">{s.turn.passScreenHint}</p>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-bold">
              {s.turn.yourTurn}: {team.name}
            </h1>
            <p>
              {s.turn.drawer}: <span className="font-semibold">{drawer}</span>
            </p>
            <p className="text-sm text-zinc-500">
              {s.turn.drawSquare}: {s.categories[turn.category ?? "allPlay"]}
            </p>
          </>
        )}
        <button
          onClick={() => {
            if (mode === "solo") {
              props.onRevealSolo();
              setStage("reveal");
            } else {
              setStage("draw");
            }
          }}
          className="rounded-lg bg-zinc-900 px-8 py-3 text-lg font-semibold text-white dark:bg-white dark:text-zinc-900"
        >
          {s.turn.ready}
        </button>
      </main>
    );
  }

  // --- Word reveal (solo only; the word never renders here in room mode) ---
  if (stage === "reveal") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
        <p className="rounded-full bg-zinc-200 px-4 py-1 text-sm font-medium dark:bg-zinc-700">
          {turn.finishAP ? `${s.turn.allPlay} · ` : ""}
          {s.categories[turn.category ?? "allPlay"]}
        </p>
        <h1 className="text-4xl font-bold break-words">{turn.word}</h1>
        <div className="flex gap-3">
          <button
            onClick={() => setStage("draw")}
            className="rounded-lg bg-zinc-900 px-8 py-3 text-lg font-semibold text-white dark:bg-white dark:text-zinc-900"
          >
            {s.turn.ready}
          </button>
          <button
            onClick={() => setConfirming(true)}
            className="rounded border border-zinc-400 px-4 py-3 font-medium"
          >
            {s.turn.changeWord}
          </button>
        </div>
        {confirming && (
          <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/50 p-6" role="dialog" aria-modal="true">
            <div className="w-full max-w-xs rounded-lg bg-white p-6 text-center dark:bg-zinc-800">
              <p className="mb-4">{s.turn.changeWordConfirm}</p>
              <div className="flex justify-center gap-3">
                <button onClick={() => setConfirming(false)} className="rounded border border-zinc-400 px-4 py-2">
                  {s.turn.changeWordNo}
                </button>
                <button
                  onClick={() => {
                    props.onChangeWordSolo();
                    setConfirming(false);
                  }}
                  className="rounded bg-zinc-900 px-4 py-2 text-white dark:bg-white dark:text-zinc-900"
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

function ActiveTurn({ state, lang, mode, onWin, onFail, onPick }: TurnScreenProps) {
  const s = t(lang);
  const turn = state.turn;
  const team = state.teams[turn.team];
  const drawer = turn.drawerPlayer ?? state.teams[turn.drawerTeam].name;
  const [remaining, setRemaining] = useState(state.config.timerSeconds);
  const [expired, setExpired] = useState(false);
  const [spinning, setSpinning] = useState<number[] | null>(null);
  const expiredRef = useRef(false);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (remaining === 0 && !expiredRef.current) {
      expiredRef.current = true;
      setExpired(true);
      onFail(); // timeout = failed turn (salida rule applies)
    }
    // Fires once per turn when the countdown reaches zero.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  useEffect(
    () => () => {
      if (spinTimer.current != null) clearTimeout(spinTimer.current);
    },
    [],
  );

  function win() {
    if (spinning != null) return;
    spinThen(rollDice(state.config.diceCount), (values) => onWin(values));
  }

  function pick(winner: number | null) {
    if (spinning != null) return;
    if (winner == null) {
      onPick(null);
      return;
    }
    if (state.teams[winner].position >= 54) {
      onPick(winner); // parked team wins the Todos Juegan: game over, no roll
      return;
    }
    spinThen(rollDice(state.config.diceCount), (values) => onPick(winner, values));
  }

  function spinThen(values: number[], action: (values: number[]) => void) {
    setSpinning(values);
    spinTimer.current = setTimeout(() => {
      setSpinning(null);
      action(values);
    }, SPIN_MS);
  }

  const warning = remaining <= 10;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-3 p-4">
      <Board teams={state.teams} lang={lang} />
      <header className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold">
          <span className="h-4 w-4 rounded-full" style={{ backgroundColor: team.color }} />
          {s.turn.yourTurn}: {team.name}
        </span>
        <span
          className={`rounded-full px-3 py-1 text-lg font-bold tabular-nums ${
            warning ? "animate-pulse bg-red-600 text-white" : "bg-zinc-200 dark:bg-zinc-700"
          }`}
        >
          {remaining}s
        </span>
      </header>
      <p className="text-sm text-zinc-500">
        {s.turn.drawer}: <span className="font-semibold text-zinc-700 dark:text-zinc-300">{drawer}</span>
        {" · "}
        {s.turn.drawSquare}: {s.categories[turn.category ?? "allPlay"]}
      </p>

      {turn.phase === "await-allplay-pick" && (
        <p className="rounded-lg bg-red-100 px-3 py-2 text-center text-sm font-medium text-red-800 dark:bg-red-900/40 dark:text-red-200">
          {mode === "solo" && turn.word != null ? `${s.turn.allPlay}: ${turn.word}` : s.turn.lookCard}
        </p>
      )}

      <DrawCanvas lang={lang} />

      {turn.phase === "await-draw-outcome" ? (
        <div className="flex justify-center gap-3">
          <button
            onClick={win}
            disabled={spinning != null || expired}
            className="flex-1 rounded-lg bg-emerald-600 py-3 text-lg font-semibold text-white disabled:opacity-40"
          >
            {s.turn.correct}
          </button>
          <button
            onClick={onFail}
            disabled={spinning != null || expired}
            className="flex-1 rounded-lg border border-zinc-400 py-3 font-medium disabled:opacity-40"
          >
            {s.turn.giveUp}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-center text-sm font-medium">{s.turn.allPickTeam}</p>
          <div className="grid grid-cols-2 gap-2">
            {state.teams.map((tm, i) => (
              <button
                key={i}
                onClick={() => pick(i)}
                disabled={spinning != null || expired}
                className="flex items-center justify-center gap-2 rounded-lg border border-zinc-300 py-3 font-medium disabled:opacity-40 dark:border-zinc-600"
              >
                <span className="h-4 w-4 rounded-full" style={{ backgroundColor: tm.color }} />
                {tm.name}
              </button>
            ))}
          </div>
          <button
            onClick={() => pick(null)}
            disabled={spinning != null || expired}
            className="rounded-lg border border-zinc-400 py-2 text-sm font-medium disabled:opacity-40"
          >
            {s.turn.nobody}
          </button>
        </div>
      )}

      {spinning != null && (
        <div className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/60" role="alert">
          <Dice count={state.config.diceCount} values={spinning} spinning />
          <p className="font-semibold text-white">{s.turn.wonTurn}</p>
        </div>
      )}
    </main>
  );
}
