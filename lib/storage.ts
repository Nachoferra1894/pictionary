"use client";

import { STATE_VERSION, type GameState } from "./engine";

/**
 * Solo-mode persistence. Keys are namespaced and versioned; "End game" clears
 * them. Room mode keeps its own keys (see lib/room.ts) — truth lives in Redis.
 */
const SOLO_GAME_KEY = `pictionary:v${STATE_VERSION}:solo-game`;

function isAvailable(): boolean {
  return typeof window !== "undefined" && !!window.localStorage;
}

export function saveSoloGame(state: GameState): void {
  if (!isAvailable()) return;
  window.localStorage.setItem(SOLO_GAME_KEY, JSON.stringify(state));
}

export function loadSoloGame(): GameState | null {
  if (!isAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(SOLO_GAME_KEY);
    if (raw == null) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (
      parsed == null ||
      typeof parsed !== "object" ||
      parsed.version !== STATE_VERSION ||
      typeof parsed.phase !== "string" ||
      !Array.isArray(parsed.teams) ||
      typeof parsed.turn !== "object"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearSoloGame(): void {
  if (!isAvailable()) return;
  window.localStorage.removeItem(SOLO_GAME_KEY);
}
