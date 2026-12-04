"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Category } from "@/lib/board";
import {
  allPlayPick,
  applyRoll,
  changeWord,
  createGame,
  failTurn,
  pickWord,
  placeTeam,
  revealWord,
  resumePlacedTeams,
  skipTurn,
  winTurn,
  type GameState,
} from "@/lib/engine";
import { t, type Lang } from "@/lib/i18n";
import {
  clearRoomRef,
  clearSoloGame,
  loadPrefs,
  loadRoomRef,
  loadSoloGame,
  savePrefs,
  saveRoomRef,
  saveSoloGame,
} from "@/lib/storage";
import { Board } from "@/components/board";
import { SetupScreen, type SetupResult } from "@/components/setup";
import { TurnScreen } from "@/components/turn";

const BANK_LOADERS: Record<Lang, Promise<Record<Category, string[]>>> = {
  es: import("@/lib/words").then((m) => m.getBank("es")),
  en: import("@/lib/words").then((m) => m.getBank("en")),
};

function loadBank(lang: Lang): Promise<Record<Category, string[]>> {
  return BANK_LOADERS[lang];
}

export default function Home() {
  const [screen, setScreen] = useState<"setup" | "game">("setup");
  const [mode, setMode] = useState<"solo" | "room">("solo");
  const [lang, setLang] = useState<Lang>("es");
  const [game, setGame] = useState<GameState | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<"unavailable" | "generic" | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** "thisisunsafe" placement mode: index of the next team to place. */
  const [placing, setPlacing] = useState<number | null>(null);

  // Ref mirrors so callbacks never act on stale state (synced post-render).
  const gameRef = useRef<GameState | null>(null);
  const modeRef = useRef(mode);
  const roomRef = useRef(roomCode);
  const langRef = useRef(lang);

  useEffect(() => {
    modeRef.current = mode;
    roomRef.current = roomCode;
    langRef.current = lang;
  });

  const persist = useCallback(
    (state: GameState, overrides?: { mode?: "solo" | "room"; roomCode?: string | null }) => {
      const m = overrides?.mode ?? modeRef.current;
      const code = overrides?.roomCode !== undefined ? overrides.roomCode : roomRef.current;
      if (m === "room" && code != null) {
        void fetch(`/api/room/${code}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state, lang: langRef.current }),
        })
          .then((res) => {
            if (!res.ok) console.warn("Room sync failed:", res.status);
          })
          .catch(() => undefined);
      } else {
        saveSoloGame(state);
      }
    },
    [],
  );

  /** Apply an engine mutation, then re-render and persist/sync. */
  const mutate = useCallback(
    (fn: (s: GameState) => void) => {
      const current = gameRef.current;
      if (current == null) return;
      fn(current);
      const next = { ...current };
      gameRef.current = next;
      setGame(next);
      persist(next);
    },
    [persist],
  );

  // Keep <html lang> in sync with the chosen language (layout ships "es";
  // a stale "en" makes Chrome offer to translate the Spanish UI, which
  // mutates the DOM and breaks hydration — and would corrupt the word).
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? null : cur)), 2500);
  }, []);

  // Resume on load: solo game from localStorage, else room rejoin.
  // Deferred off the effect body (reads external stores once after mount).
  useEffect(() => {
    const timer = setTimeout(() => {
      const prefs = loadPrefs();
      if (prefs) {
        setLang(prefs.lang);
        setShowCanvas(prefs.showCanvas);
      }
      const solo = loadSoloGame();
      if (solo != null) {
        gameRef.current = solo;
        setGame(solo);
        setMode("solo");
        setScreen("game");
        return;
      }
      const savedRoom = loadRoomRef();
      if (savedRoom?.role !== "game") return;
      void (async () => {
        try {
          const res = await fetch(`/api/room/${savedRoom.code}?role=game`, { cache: "no-store" });
          if (!res.ok) return;
          const data = (await res.json()) as { state: GameState | null };
          if (data.state == null) return;
          gameRef.current = data.state;
          setGame(data.state);
          setMode("room");
          setRoomCode(savedRoom.code);
          setScreen("game");
        } catch {
          // Offline: stay on setup.
        }
      })();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  async function startGame(result: SetupResult) {
    setLang(result.lang);
    setShowCanvas(result.showCanvas);
    savePrefs({ lang: result.lang, showCanvas: result.showCanvas });
    if (result.mode === "room") {
      try {
        const res = await fetch("/api/room", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang: result.lang }),
        });
        if (!res.ok) {
          setRoomError(res.status === 503 ? "unavailable" : "generic");
          return;
        }
        const { code } = (await res.json()) as { code: string };
        const state = createGame({ ...result.config, remoteWord: true }, result.teams);
        setMode("room");
        setRoomCode(code);
        saveRoomRef({ code, role: "game" });
        gameRef.current = state;
        setGame(state);
        setScreen("game");
        setRoomError(null);
        persist(state, { mode: "room", roomCode: code });
        // Copy the card link right away and tell the user (toast).
        const link = `${window.location.origin}/card?code=${code}`;
        const st = t(result.lang);
        try {
          if (navigator.clipboard == null) throw new Error("clipboard unavailable");
          await navigator.clipboard.writeText(link);
          showToast(st.room.copied);
        } catch {
          showToast(st.room.copyFailed);
        }
      } catch {
        setRoomError("generic");
      }
      return;
    }
    const state = createGame(result.config, result.teams);
    setMode("solo");
    setRoomCode(null);
    gameRef.current = state;
    setGame(state);
    setScreen("game");
    persist(state, { mode: "solo", roomCode: null });
  }

  /** End game: clear local state and delete the Redis room. */
  async function endGame() {
    if (modeRef.current === "room" && roomRef.current != null) {
      try {
        await fetch(`/api/room/${roomRef.current}`, { method: "DELETE" });
      } catch {
        // Room may already be gone.
      }
    }
    clearSoloGame();
    clearRoomRef();
    gameRef.current = null;
    setGame(null);
    setRoomCode(null);
    setScreen("setup");
  }

  // Engine callbacks.
  const onRoll = useCallback((values: number[]) => mutate((s) => applyRoll(s, values)), [mutate]);
  const onWin = useCallback(() => mutate((s) => winTurn(s)), [mutate]);
  const onFail = useCallback(() => mutate((s) => failTurn(s)), [mutate]);
  const onPick = useCallback((winner: number | null) => mutate((s) => allPlayPick(s, winner)), [mutate]);
  /** Solo: reveal the word for this turn if it is not on the device yet. */
  const onRevealSolo = useCallback(async () => {
    if (gameRef.current?.turn.word != null) return; // already revealed (resume)
    const category = gameRef.current?.turn.category;
    if (category == null) return;
    const bank = await loadBank(langRef.current); // lazy: keeps / light
    mutate((s) => {
      if (s.turn.category == null || s.turn.word != null) return;
      revealWord(s, pickWord(bank, category, s.usedWords));
    });
  }, [mutate]);
  /** Solo: change the word (confirm dialog); same category, unused preferred.
   * If the roll's async reveal has not landed yet, pick a word instead. */
  const onChangeWordSolo = useCallback(async () => {
    const category = gameRef.current?.turn.category;
    if (category == null) return;
    const bank = await loadBank(langRef.current);
    mutate((s) => {
      if (s.turn.category == null) return;
      const word = pickWord(bank, s.turn.category, s.usedWords);
      if (s.turn.word == null) revealWord(s, word);
      else changeWord(s, word, s.turn.category);
    });
  }, [mutate]);

  // "thisisunsafe" (Chrome-style): open manual team placement to resume an
  // in-progress physical play. Active on the game screen while playing.
  useEffect(() => {
    let buffer = "";
    function onKey(e: KeyboardEvent) {
      if (e.key.length !== 1) return;
      buffer = (buffer + e.key.toLowerCase()).slice(-16);
      if (!buffer.includes("thisisunsafe")) return;
      buffer = "";
      if (gameRef.current != null && gameRef.current.phase === "playing") setPlacing(0);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function placeNextTeam(square: number) {
    if (placing == null || game == null) return;
    const next = placing;
    const last = next + 1 >= game.teams.length;
    mutate((st) => {
      placeTeam(st, next, square);
      if (last) resumePlacedTeams(st);
    });
    setPlacing(last ? null : next + 1);
  }

  function copyJoinUrl() {
    if (roomCode == null) return;
    const url = `${window.location.origin}/card?code=${roomCode}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const toastEl =
    toast != null ? (
      <div
        role="status"
        className="fixed inset-x-4 bottom-4 z-40 rounded-xl border border-white/15 bg-black/90 px-4 py-3 text-center text-sm font-medium text-white shadow-2xl backdrop-blur"
      >
        {toast}
      </div>
    ) : null;

  if (screen === "setup") {
    return (
      <>
        <SetupScreen initialLang={lang} onStart={startGame} />
        {roomError != null && <RoomErrorBanner kind={roomError} onDismiss={() => setRoomError(null)} />}
        {toastEl}
      </>
    );
  }

  const s = t(lang);

  if (game == null) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <button
          onClick={endGame}
          className="cursor-pointer rounded-xl border border-white/15 px-6 py-3 font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
        >
          {s.end.endGame}
        </button>
      </main>
    );
  }

  if (game.phase === "finished") {
    const winner = game.winner != null ? game.teams[game.winner] : null;
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-7 p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <span className="eyebrow">{s.end.gameOver}</span>
          {winner != null && (
            <p
              className="text-4xl font-black tracking-tight uppercase"
              style={{ color: winner.color, textShadow: `0 0 40px ${winner.color}55` }}
            >
              {s.end.winner.replace("{name}", winner.name)}
            </p>
          )}
        </div>
        <Board teams={game.teams} lang={lang} />
        <button
          onClick={endGame}
          className="cta cursor-pointer rounded-2xl px-10 py-4 text-lg font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98]"
        >
          {s.end.newGame}
        </button>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {mode === "room" && roomCode != null && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-center gap-2 border-b border-white/10 bg-black/80 px-3 py-2.5 text-sm backdrop-blur">
          <span className="text-zinc-400">
            {s.room.code}: <span className="font-bold tracking-widest text-white">{roomCode}</span>
          </span>
          <span className="hidden text-zinc-600 sm:inline">{s.room.joinUrl}:</span>
          <code className="max-w-full truncate rounded-lg border border-white/10 bg-black px-2 py-0.5 font-mono text-xs text-zinc-300">
            /card?code={roomCode}
          </code>
          <button
            onClick={copyJoinUrl}
            className="cursor-pointer rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            {copied ? s.room.copied : s.room.copy}
          </button>
          <a
            href={`/card?code=${roomCode}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            {s.room.openCard}
          </a>
        </div>
      )}
      {placing == null && (
        <TurnScreen
          key={game.turnNumber}
          state={game}
          lang={lang}
          mode={mode}
          showCanvas={showCanvas}
          onRoll={onRoll}
          onWin={onWin}
          onFail={onFail}
          onPick={onPick}
          onRevealSolo={onRevealSolo}
          onChangeWordSolo={onChangeWordSolo}
        />
      )}
      {placing != null && game.phase === "playing" && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 overflow-auto bg-black/95 p-4 text-center">
          <span className="eyebrow">{s.cheat.title}</span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-5 py-2 text-lg font-semibold text-white">
            <span
              className="h-4 w-4 rounded-full border-2 border-white shadow"
              style={{ backgroundColor: game.teams[placing].color }}
            />
            {game.teams[placing].name}
          </span>
          <p className="text-sm text-zinc-300">{s.cheat.tapSquare.replace("{name}", game.teams[placing].name)}</p>
          <Board teams={game.teams} lang={lang} onSquareClick={placeNextTeam} />
          <button
            onClick={() => setPlacing(null)}
            className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            {s.cheat.cancel}
          </button>
        </div>
      )}
      <div className="fixed bottom-3 right-3 z-20 flex gap-2">
        <button
          onClick={() => setConfirmSkip(true)}
          disabled={game.turn.phase === "await-roll"}
          className="cursor-pointer rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs font-semibold text-zinc-400 backdrop-blur transition hover:border-white/40 hover:text-white disabled:opacity-40"
        >
          {s.end.skipTurn}
        </button>
        <button
          onClick={() => setConfirmEnd(true)}
          className="cursor-pointer rounded-full border border-white/15 bg-black/60 px-4 py-2 text-xs font-semibold text-zinc-400 backdrop-blur transition hover:border-white/40 hover:text-white"
        >
          {s.end.endGame}
        </button>
      </div>
      {confirmEnd && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="panel w-full max-w-xs p-6 text-center shadow-2xl">
            <p className="mb-5 text-white">{s.end.endGameConfirm}</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmEnd(false)}
                className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
              >
                {s.end.confirmNo}
              </button>
              <button
                onClick={() => {
                  setConfirmEnd(false);
                  void endGame();
                }}
                className="cta cursor-pointer rounded-xl px-4 py-2 text-sm font-bold uppercase tracking-wide"
              >
                {s.end.confirmYes}
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmSkip && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="panel w-full max-w-xs p-6 text-center shadow-2xl">
            <p className="mb-5 text-white">{s.end.skipTurnConfirm}</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmSkip(false)}
                className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
              >
                {s.end.confirmNo}
              </button>
              <button
                onClick={() => {
                  setConfirmSkip(false);
                  mutate((st) => skipTurn(st));
                }}
                className="cta cursor-pointer rounded-xl px-4 py-2 text-sm font-bold uppercase tracking-wide"
              >
                {s.end.skipYes}
              </button>
            </div>
          </div>
        </div>
      )}
      {toastEl}
    </div>
  );
}

function RoomErrorBanner({ kind, onDismiss }: { kind: "unavailable" | "generic"; onDismiss: () => void }) {
  const s = t("es");
  return (
    <div className="fixed inset-x-4 bottom-4 z-20 flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-950/90 px-4 py-3 text-red-100 shadow-2xl backdrop-blur">
      <p className="text-sm">{kind === "unavailable" ? s.room.unavailable : s.setup.invalid}</p>
      <button onClick={onDismiss} aria-label="close" className="cursor-pointer text-lg leading-none transition hover:text-white">
        ×
      </button>
    </div>
  );
}
