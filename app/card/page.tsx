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
  /** True while the turn is awaiting the opening roll — no word is shown. */
  awaitRoll: boolean;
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

  // Keep <html lang> in sync with the room's language (layout ships "es").
  const docLang = view?.lang ?? "es";
  useEffect(() => {
    document.documentElement.lang = docLang;
  }, [docLang]);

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
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="eyebrow">{s.card.title}</span>
          <h1 className="bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-3xl font-black tracking-tight text-transparent uppercase">
            {s.card.joinTitle}
          </h1>
        </div>
        <div className="flex gap-2">
          <input
            value={joinInput}
            onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
            maxLength={4}
            inputMode="text"
            autoCapitalize="characters"
            placeholder="A1B2"
            className="w-36 rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-center font-mono text-xl tracking-widest text-white uppercase outline-none transition placeholder:text-zinc-600 focus:border-white/40 focus:bg-white/10"
            aria-label={s.card.codeLabel}
          />
          <button
            onClick={join}
            disabled={!isValidCode(joinInput.trim().toUpperCase())}
            className="cta cursor-pointer rounded-xl px-5 py-3 text-sm font-extrabold tracking-wide uppercase transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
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
            {s.card.joined}: <span className="font-mono font-bold tracking-widest text-zinc-300">{room.code}</span>
          </p>
          {view?.awaitRoll ? (
            <h1 className="animate-pulse text-3xl font-black tracking-tight uppercase text-zinc-400">
              {s.card.rolling}
            </h1>
          ) : (
            <>
              {view?.category != null && (
            <span
              className="inline-flex items-center rounded-full px-4 py-1 text-xs font-bold tracking-widest uppercase text-black/80"
              style={{
                backgroundColor:
                  view.category === "personPlaceAnimal"
                    ? "#ffe600"
                    : view.category === "object"
                      ? "#7c86c6"
                      : view.category === "action"
                        ? "#f2b56b"
                        : view.category === "difficult"
                          ? "#36b373"
                          : "#f4501e",
              }}
            >
              {view.finishAP ? `${s.turn.allPlay} · ` : ""}
              {s.categories[view.category]}
            </span>
          )}
          {view?.word != null ? (
            <h1 className="max-w-full break-words text-5xl font-black tracking-tight uppercase sm:text-6xl">{view.word}</h1>
          ) : (
            <h1 className="animate-pulse text-2xl font-semibold text-zinc-500">{s.card.waiting}</h1>
          )}
          {drawer != null && (
            <p className="text-lg text-zinc-300">
              {s.turn.drawer}: <span className="font-semibold text-white">{drawer}</span>
            </p>
          )}
          {view?.word != null && (
            <button
              onClick={() => setConfirming(true)}
              disabled={changing}
              className="cursor-pointer rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white disabled:opacity-40"
            >
              {s.card.change}
            </button>
          )}
            </>
          )}
        </>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-10 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="panel w-full max-w-xs p-6 text-center shadow-2xl">
            <p className="mb-4 text-white">{s.turn.changeWordConfirm}</p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirming(false)}
                className="cursor-pointer rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-300 transition hover:border-white/40 hover:text-white"
              >
                {s.turn.changeWordNo}
              </button>
              <button
                onClick={changeWord}
                disabled={changing}
                className="cta cursor-pointer rounded-xl px-4 py-2 text-sm font-bold uppercase tracking-wide disabled:opacity-40"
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
