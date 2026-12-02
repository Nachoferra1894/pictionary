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
    }));
    onStart({ config, teams, lang, mode });
  }

  const inputClass =
    "rounded border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-600 dark:bg-zinc-800";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-5 p-5">
      <h1 className="text-center text-3xl font-bold">{st.appName}</h1>

      <section className="flex flex-col gap-2">
        <label className="text-sm font-medium">{st.setup.language}</label>
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className={inputClass}
        >
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </section>

      <section className="flex flex-col gap-2">
        <span className="text-sm font-medium">{st.setup.mode}</span>
        <div className="flex gap-2">
          {(["solo", "room"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`flex-1 rounded border px-3 py-2 text-sm ${
                mode === m
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-zinc-300 dark:border-zinc-600"
              }`}
            >
              {m === "solo" ? st.setup.modeSolo : st.setup.modeRoom}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <span className="text-sm font-medium">{st.setup.teams}</span>
        <div className="flex gap-2">
          {[MIN_TEAMS, 3, MAX_TEAMS].map((n) => (
            <button
              key={n}
              onClick={() => setPlayerCount(n)}
              className={`h-10 w-10 rounded-full border text-sm font-semibold ${
                teamCount === n
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-zinc-300 dark:border-zinc-600"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        {Array.from({ length: teamCount }, (_, i) => (
          <div key={i} className="flex items-center gap-2">
            <select
              value={teamColors[i]}
              onChange={(e) => {
                const next = [...teamColors];
                const old = next[i];
                next[i] = e.target.value;
                // Keep colors unique: swap with the team that had it.
                const clash = next.findIndex((c, j) => c === e.target.value && j !== i);
                if (clash >= 0) next[clash] = old;
                setTeamColors(next);
              }}
              className="h-10 w-16 rounded border border-zinc-300 dark:border-zinc-600"
              aria-label={`${st.setup.teamColor} ${i + 1}`}
              style={{ backgroundColor: teamColors[i] }}
            >
              {TEAM_PALETTE.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              value={teamNames[i]}
              onChange={(e) => {
                const next = [...teamNames];
                next[i] = e.target.value;
                setTeamNames(next);
              }}
              placeholder={`${st.setup.teamDefault} ${i + 1}`}
              className={`${inputClass} flex-1`}
            />
          </div>
        ))}
        {Array.from({ length: teamCount }, (_, i) => (
          <input
            key={i}
            value={players[i]}
            onChange={(e) => {
              const next = [...players];
              next[i] = e.target.value;
              setPlayers(next);
            }}
            placeholder={`${st.setup.players}: ${st.setup.playersHint}`}
            className={`${inputClass} w-full text-sm`}
          />
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor="timer">
          {st.setup.timer}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="timer"
            type="number"
            min={MIN_TIMER_SECONDS}
            max={MAX_TIMER_SECONDS}
            step={5}
            value={timerSeconds}
            onChange={(e) => setTimerSeconds(Number(e.target.value))}
            className={`${inputClass} w-24`}
          />
          <span className="text-sm text-zinc-500">{st.setup.timerSeconds}</span>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <span className="text-sm font-medium">{st.setup.dice}</span>
        <div className="flex gap-2">
          {([1, 2] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDiceCount(d)}
              className={`flex-1 rounded border px-3 py-2 text-sm ${
                diceCount === d
                  ? "border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-900"
                  : "border-zinc-300 dark:border-zinc-600"
              }`}
            >
              {d === 1 ? st.setup.diceOne : st.setup.diceTwo}
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <span className="text-sm font-medium">{st.setup.maxTurns}</span>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={infiniteCap} onChange={(e) => setInfiniteCap(e.target.checked)} />
          {st.setup.maxTurnsInfinite}
        </label>
        {!infiniteCap && (
          <input
            type="number"
            min={1}
            max={99}
            value={maxConsecutiveWins}
            onChange={(e) => setMaxConsecutiveWins(Number(e.target.value))}
            className={`${inputClass} w-24`}
          />
        )}
      </section>

      <section className="flex flex-col gap-1">
        <span className="text-sm font-medium">{st.setup.salida}</span>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={salida} onChange={(e) => setSalida(e.target.checked)} />
          {salida ? st.setup.salidaOn : st.setup.salidaOff}
        </label>
      </section>

      {!configValid && <p className="text-sm text-red-600">{st.setup.invalid}</p>}

      <button
        onClick={submit}
        disabled={!configValid}
        className="rounded-lg bg-zinc-900 py-3 text-lg font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900"
      >
        {st.setup.start}
      </button>
    </main>
  );
}
