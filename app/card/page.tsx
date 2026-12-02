"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { t, type Lang } from "@/lib/i18n";
import { loadRoomRef, saveRoomRef, type RoomRef } from "@/lib/storage";
import { useRoomPolling } from "@/lib/useRoomPolling";

interface CardView {
  code: string;
  lang: Lang;
  phase: "playing" | "finished" | null;
  turnNumber: number | null;
  word: string | null;
  category: "personPlaceAnimal" | "object" | "action" | "difficult" | "allPlay" | null;
  finishAP: boolean;
  drawerTeamName: string | null;
  drawerPlayer: string | null;
}

function isValidCode(code: string): boolean {
  return /^[A-Z0-9]{4}$/.test(code);
}

export default function CardPage() {
  // useSearchParams needs a Suspense boundary during prerendering.
  return (
    <Suspense fallback={null}>
      <CardClient />
    </Suspense>
  );
}

function CardClient() {
  const params = useSearchParams();
  const urlCode = params.get("code");
  const [room, setRoom] = useState<RoomRef | null>(null);
  const [joinInput, setJoinInput] = useState("");
  const [view, setView] = useState<CardView | null>(null);
  const [errorCode, setErrorCode] = useState<"notFound" | "unavailable" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [changing, setChanging] = useState(false);

  // Join: URL code wins; otherwise rejoin from localStorage. Deferred off the
  // synchronous effect body (localStorage read happens once after mount).
  useEffect(() => {
    const fromUrl =
      urlCode != null && isValidCode(urlCode.toUpperCase())
        ? ({ code: urlCode.toUpperCase(), role: "card" } as RoomRef)
        : null;
    const saved = fromUrl ?? loadRoomRef();
    if (saved == null || saved.role !== "card") return;
    const timer = setTimeout(() => {
      setRoom(saved);
      saveRoomRef(saved);
    }, 0);
    return () => clearTimeout(timer);
  }, [urlCode]);

  const pollUrl = room ? `/api/room/${room.code}?role=card` : null;
  useRoomPolling<CardView>(
    pollUrl,
    useCallback((data: CardView) => {
      setView(data);
      setErrorCode(null);
    }, []),
    useCallback((status: number) => {
      if (status === 404) setErrorCode("notFound");
      else if (status === 503) setErrorCode("unavailable");
    }, []),
  );

  async function changeWord() {
    if (view == null || changing) return;
    setChanging(true);
    try {
      await fetch(`/api/room/${view.code}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "changeWord", turnNumber: view.turnNumber }),
      });
      // The next poll (≤1s) shows the new word.
    } finally {
      setChanging(false);
      setConfirming(false);
    }
  }

  function join() {
    const code = joinInput.trim().toUpperCase();
    if (!isValidCode(code)) return;
    const ref = { code, role: "card" as const };
    setRoom(ref);
    saveRoomRef(ref);
    setErrorCode(null);
  }

  if (room == null) {
    const s = t("es");
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        <h1 className="text-2xl font-bold">{s.card.joinTitle}</h1>
        <div className="flex gap-2">
          <input
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
            maxLength={4}
            inputMode="text"
            autoCapitalize="characters"
            placeholder="A1B2"
            className="w-32 rounded border border-zinc-300 px-3 py-2 text-center text-xl tracking-widest uppercase"
            aria-label={s.card.codeLabel}
          />
          <button
            onClick={join}
            disabled={!isValidCode(joinInput.trim().toUpperCase())}
            className="rounded bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-40"
          >
            {s.card.joinButton}
          </button>
        </div>
      </main>
    );
  }

  const s = t(view?.lang ?? "es");
  const drawer = view?.drawerPlayer ?? view?.drawerTeamName ?? null;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      {errorCode === "notFound" ? (
        <p className="text-lg font-medium">{s.room.notFound}</p>
      ) : errorCode === "unavailable" ? (
        <p className="text-lg font-medium">{s.room.unavailable}</p>
      ) : view?.phase === "finished" ? (
        <p className="text-2xl font-bold">{s.card.roomEnded}</p>
      ) : (
        <>
          <p className="text-sm text-zinc-500">
            {s.card.joined}: {room.code}
          </p>
          {view?.category != null && (
            <p className="rounded-full bg-zinc-200 px-4 py-1 text-sm font-medium dark:bg-zinc-700">
              {view.finishAP ? `${s.turn.allPlay} · ` : ""}
              {s.categories[view.category]}
            </p>
          )}
          {view?.word != null ? (
            <h1 className="text-4xl font-bold break-words sm:text-5xl">{view.word}</h1>
          ) : (
            <h1 className="text-2xl text-zinc-500">{s.card.waiting}</h1>
          )}
          {drawer != null && (
            <p className="text-lg">
              {s.turn.drawer}: <span className="font-semibold">{drawer}</span>
            </p>
          )}
          {view?.word != null && (
            <button
              onClick={() => setConfirming(true)}
              disabled={changing}
              className="rounded border border-zinc-400 px-4 py-2 font-medium disabled:opacity-40"
            >
              {s.card.change}
            </button>
          )}
        </>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-10 flex items-center justify-center bg-black/50 p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xs rounded-lg bg-white p-6 text-center dark:bg-zinc-800">
            <p className="mb-4">{s.turn.changeWordConfirm}</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirming(false)}
                className="rounded border border-zinc-400 px-4 py-2"
              >
                {s.turn.changeWordNo}
              </button>
              <button
                onClick={changeWord}
                disabled={changing}
                className="rounded bg-zinc-900 px-4 py-2 text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900"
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
