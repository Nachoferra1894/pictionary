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

/** Last room code + device role, for instant rejoin (plan decision). */
export type RoomRole = "game" | "card";

export interface RoomRef {
  code: string;
  role: RoomRole;
}

const ROOM_REF_KEY = `pictionary:v${STATE_VERSION}:room`;

export function saveRoomRef(ref: RoomRef): void {
  if (!isAvailable()) return;
  window.localStorage.setItem(ROOM_REF_KEY, JSON.stringify(ref));
}

export function loadRoomRef(): RoomRef | null {
  if (!isAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(ROOM_REF_KEY);
    if (raw == null) return null;
    const parsed = JSON.parse(raw) as RoomRef;
    if (
      parsed == null ||
      typeof parsed.code !== "string" ||
      !/^[A-Z0-9]{4}$/.test(parsed.code) ||
      (parsed.role !== "game" && parsed.role !== "card")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearRoomRef(): void {
  if (!isAvailable()) return;
  window.localStorage.removeItem(ROOM_REF_KEY);
}

/** UI preferences, kept across games. */
export interface Prefs {
  lang: "es" | "en";
  showCanvas: boolean;
}

const PREFS_KEY = `pictionary:v${STATE_VERSION}:prefs`;

export function savePrefs(prefs: Prefs): void {
  if (!isAvailable()) return;
  window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function loadPrefs(): Prefs | null {
  if (!isAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw == null) return null;
    const parsed = JSON.parse(raw) as Prefs;
    if (parsed?.lang !== "es" && parsed?.lang !== "en") return null;
    return { lang: parsed.lang, showCanvas: parsed.showCanvas === true };
  } catch {
    return null;
  }
}
