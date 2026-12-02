"use client";

import { useState } from "react";
import {
  MAX_TEAMS,
  MIN_TEAMS,
  MIN_TIMER_SECONDS,
  MAX_TIMER_SECONDS,
  TEAM_PALETTE,
  validateConfig,
  type GameConfig,
  type TeamState,
} from "@/lib/engine";
import { t, type Lang } from "@/lib/i18n";

export interface SetupResult {
  config: GameConfig;
  teams: TeamState[];
  lang: Lang;
  mode: "solo" | "room";
  showCanvas: boolean;
}

const CATEGORY_STRIP = ["#ffe600", "#7c86c6", "#f2b56b", "#36b373", "#f4501e"];
const TIMER_PRESETS = [30, 60, 90, 120];

function Segmented({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
  size?: "md" | "sm";
}) {
  return (
    <div className="flex gap-1 rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label={ariaLabel}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={`flex-1 cursor-pointer rounded-lg font-semibold transition ${
              size === "sm" ? "px-3 py-1.5 text-xs" : "px-3 py-2 text-sm"
            } ${active ? "bg-white text-black shadow" : "text-zinc-400 hover:bg-white/10 hover:text-white"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 text-left"
    >
      <span>
        <span className="block text-sm font-medium text-white">{label}</span>
        {hint != null && <span className="mt-0.5 block text-xs leading-snug text-zinc-500">{hint}</span>}
      </span>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
          checked ? "bg-[#f4501e]" : "bg-white/15"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : ""
          }`}
        />
      </span>
    </button>
  );
}

export function SetupScreen({ initialLang, onStart }: { initialLang: Lang; onStart: (result: SetupResult) => void }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const st = t(lang);
  const [mode, setMode] = useState<"solo" | "room">("solo");
  const [teamCount, setTeamCount] = useState(2);
  const [teamNames, setTeamNames] = useState<string[]>(["", "", "", ""]);
  const [teamColors, setTeamColors] = useState<string[]>([...TEAM_PALETTE]);
  const [players, setPlayers] = useState<string[]>(["", "", "", ""]);
  const [timerSeconds, setTimerSeconds] = useState(60);
  const [diceCount, setDiceCount] = useState<1 | 2>(1);
  const [infiniteCap, setInfiniteCap] = useState(true);
  const [maxConsecutiveWins, setMaxConsecutiveWins] = useState(3);
  const [salida, setSalida] = useState(true);
  const [showCanvas, setShowCanvas] = useState(false);

  const config: GameConfig = {
    diceCount,
    timerSeconds,
    salida,
    maxConsecutiveWins: infiniteCap ? null : maxConsecutiveWins,
  };
  const configValid = (() => {
    try {
      validateConfig(config);
      return true;
    } catch {
      return false;
    }
  })();

  function setPlayerCount(n: number) {
    setTeamCount(n);
    const used = new Set(teamColors.slice(0, n));
    const next = [...teamColors];
    for (let i = 0; i < n; i++) {
      if (used.has(next[i])) continue;
      const free = TEAM_PALETTE.find((c) => !used.has(c));
      if (free == null) break;
      next[i] = free;
      used.add(free);
    }
    setTeamColors(next);
  }

  function submit() {
    if (!configValid) return;
    const teams: TeamState[] = Array.from({ length: teamCount }, (_, i) => ({
      name: teamNames[i].trim() || `${st.setup.teamDefault} ${i + 1}`,
      color: teamColors[i],
      players: players[i]
        .split(",")
        .map((p) => p.trim())
        .filter((p) => p.length > 0),
      playerIdx: 0,
      position: 0,
      winStreak: 0,
      lostLastTurn: false,
      hasPlayed: false,
    }));
    onStart({ config, teams, lang, mode, showCanvas });
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-white/30 focus:bg-white/10";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-5 px-5 py-10">
      {/* Hero */}
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="eyebrow">{st.setup.title}</span>
        <h1 className="bg-gradient-to-b from-white to-zinc-500 bg-clip-text text-5xl font-black tracking-tight text-transparent uppercase">
          {st.appName}
        </h1>
        <div className="flex gap-1.5" aria-hidden>
          {CATEGORY_STRIP.map((c) => (
            <span key={c} className="h-1.5 w-9 rounded-full" style={{ backgroundColor: c }} />
          ))}
        </div>
      </header>

      {/* Language */}
      <section className="panel flex flex-col gap-2.5 p-4">
        <span className="eyebrow">{st.setup.language}</span>
        <Segmented
          value={lang}
          onChange={(v) => setLang(v as Lang)}
          ariaLabel={st.setup.language}
          options={[
            { value: "es", label: "Español" },
            { value: "en", label: "English" },
          ]}
        />
      </section>

      {/* Mode */}
      <section className="flex flex-col gap-2.5">
        <span className="eyebrow">{st.setup.mode}</span>
        <div className="grid grid-cols-2 gap-2">
          {(["solo", "room"] as const).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={active}
                className={`flex cursor-pointer flex-col gap-1 rounded-2xl border p-4 text-left transition ${
                  active
                    ? "border-[#f4501e]/60 bg-[#f4501e]/10 shadow-[0_0_24px_rgba(244,80,30,0.15)]"
                    : "border-white/10 bg-white/[0.03] hover:border-white/25"
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    active ? "bg-[#f4501e] text-white" : "bg-white/10 text-zinc-300"
                  }`}
                  aria-hidden
                >
                  <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {m === "solo" ? (
                      <>
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
                      </>
                    ) : (
                      <>
                        <circle cx="9" cy="8" r="3.5" />
                        <path d="M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5" />
                        <circle cx="17.5" cy="9" r="2.5" />
                        <path d="M17 14.5c2.8.3 4.5 2 4.5 4.5" />
                      </>
                    )}
                  </svg>
                </span>
                <span className={`text-sm font-bold ${active ? "text-white" : "text-zinc-300"}`}>
                  {m === "solo" ? st.setup.modeSolo : st.setup.modeRoom}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Teams */}
      <section className="panel flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="eyebrow">{st.setup.teams}</span>
          <div className="flex gap-1.5">
            {[MIN_TEAMS, 3, MAX_TEAMS].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPlayerCount(n)}
                aria-pressed={teamCount === n}
                className={`h-9 w-9 cursor-pointer rounded-full border text-sm font-bold transition ${
                  teamCount === n
                    ? "border-transparent bg-white text-black shadow"
                    : "border-white/15 text-zinc-400 hover:border-white/40 hover:text-white"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        {Array.from({ length: teamCount }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2.5">
            <div className="flex items-center gap-2">
              <div className="flex shrink-0 gap-1.5" role="radiogroup" aria-label={`${st.setup.teamColor} ${i + 1}`}>
                {TEAM_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      const next = [...teamColors];
                      if (next[i] === c) return;
                      // Keep colors unique: swap with the team that had it.
                      const clash = next.findIndex((x, j) => x === c && j !== i);
                      const old = next[i];
                      next[i] = c;
                      if (clash >= 0) next[clash] = old;
                      setTeamColors(next);
                    }}
                    aria-label={`${st.setup.teamColor} ${i + 1}`}
                    aria-pressed={teamColors[i] === c}
                    className={`h-8 w-8 cursor-pointer rounded-full border-2 transition ${
                      teamColors[i] === c
                        ? "border-white shadow-[0_0_10px_rgba(255,255,255,0.4)]"
                        : "border-transparent opacity-60 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <input
                value={teamNames[i]}
                onChange={(e) => {
                  const next = [...teamNames];
                  next[i] = e.target.value;
                  setTeamNames(next);
                }}
                placeholder={`${st.setup.teamDefault} ${i + 1}`}
                className={inputClass}
              />
            </div>
            <input
              value={players[i]}
              onChange={(e) => {
                const next = [...players];
                next[i] = e.target.value;
                setPlayers(next);
              }}
              placeholder={`${st.setup.players}: ${st.setup.playersHint}`}
              className={`${inputClass} text-xs`}
            />
          </div>
        ))}
      </section>

      {/* Timer */}
      <section className="panel flex flex-col gap-2.5 p-4">
        <span className="eyebrow">{st.setup.timer}</span>
        <div className="flex items-center gap-2">
          <input
            id="timer"
            type="number"
            min={MIN_TIMER_SECONDS}
            max={MAX_TIMER_SECONDS}
            step={5}
            value={timerSeconds}
            onChange={(e) => setTimerSeconds(Number(e.target.value))}
            className={`${inputClass} w-24 text-center text-lg font-bold tabular-nums`}
          />
          <span className="text-sm text-zinc-500">{st.setup.timerSeconds}</span>
          <div className="ml-auto flex gap-1.5">
            {TIMER_PRESETS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setTimerSeconds(sec)}
                aria-pressed={timerSeconds === sec}
                className={`h-8 cursor-pointer rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition ${
                  timerSeconds === sec
                    ? "border-transparent bg-white text-black"
                    : "border-white/10 text-zinc-400 hover:border-white/30 hover:text-white"
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Dice */}
      <section className="flex flex-col gap-2.5">
        <span className="eyebrow">{st.setup.dice}</span>
        <Segmented
          value={String(diceCount)}
          onChange={(v) => setDiceCount(Number(v) as 1 | 2)}
          ariaLabel={st.setup.dice}
          options={[
            { value: "1", label: st.setup.diceOne },
            { value: "2", label: st.setup.diceTwo },
          ]}
        />
      </section>

      {/* Advanced rules */}
      <details className="panel group overflow-hidden p-0">
        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
          <span className="eyebrow">{st.setup.advanced}</span>
          <span className="text-zinc-500 transition-transform group-open:rotate-180" aria-hidden>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </summary>
        <div className="flex flex-col gap-4 border-t border-white/5 px-4 py-4">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-white">{st.setup.maxTurns}</span>
            <Toggle
              checked={infiniteCap}
              onChange={setInfiniteCap}
              label={st.setup.maxTurnsInfinite}
            />
            {!infiniteCap && (
              <input
                type="number"
                min={1}
                max={99}
                value={maxConsecutiveWins}
                onChange={(e) => setMaxConsecutiveWins(Number(e.target.value))}
                aria-label={st.setup.maxTurns}
                className={`${inputClass} w-24 text-center tabular-nums`}
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-white">{st.setup.salida}</span>
            <Toggle
              checked={salida}
              onChange={setSalida}
              label={salida ? st.setup.salidaOn : st.setup.salidaOff}
            />
          </div>
          <Toggle checked={showCanvas} onChange={setShowCanvas} label={st.setup.showCanvas} />
        </div>
      </details>

      {!configValid && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-center text-sm text-red-300">
          {st.setup.invalid}
        </p>
      )}

      <button
        onClick={submit}
        disabled={!configValid}
        className="cta mt-1 w-full cursor-pointer rounded-2xl py-4 text-base font-extrabold tracking-widest uppercase transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
      >
        {st.setup.start}
      </button>
    </main>
  );
}
