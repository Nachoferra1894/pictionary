/**
 * Server-only room storage on Upstash Redis (REST protocol).
 *
 * The env vars KV_REST_API_URL / KV_REST_API_TOKEN are read ONLY in this
 * module; it must never be imported from client components (the polling hook
 * lives in lib/useRoomPolling.ts). A runtime guard makes accidental client
 * use fail loudly instead of silently leaking configuration.
 */

import esBank from "../data/categories_spanish.json";
import enBank from "../data/categories.json";
import type { Category } from "./board";
import type { GameState } from "./engine";
import { pickWord } from "./engine";

export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I/L/O/0/1
export const ROOM_CODE_RE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{4}$`);
/** Rooms expire after 24 h without writes (Upstash free-tier hygiene). */
export const ROOM_TTL_SECONDS = 86400;

export type Lang = "es" | "en";

export interface CurrentWord {
  word: string;
  category: Category;
  turnNumber: number;
}

export interface RoomRecord {
  version: 1;
  code: string;
  lang: Lang;
  createdAt: number;
  updatedAt: number;
  /** Engine state as synced by the game device; turn.word is always null. */
  state: GameState | null;
  currentWord: CurrentWord | null;
  /** Words already served for this room (unused preferred when re-picking). */
  usedWords: string[];
}

export class RoomUnavailableError extends Error {
  constructor() {
    super("Room storage is not configured (KV_REST_API_URL / KV_REST_API_TOKEN)");
  }
}

function env(name: string): string | undefined {
  // Server-only: guarded below by assertServer.
  return process.env[name];
}

function assertServer(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/room.ts must only be used on the server");
  }
}

export function roomStorageAvailable(): boolean {
  assertServer();
  return Boolean(env("KV_REST_API_URL") && env("KV_REST_API_TOKEN"));
}

interface KvResult<T> {
  result: T | null;
  error?: string;
}

async function kvCommand<T>(...args: (string | number)[]): Promise<T | null> {
  assertServer();
  const url = env("KV_REST_API_URL");
  const token = env("KV_REST_API_TOKEN");
  if (!url || !token) throw new RoomUnavailableError();
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Upstash REST error ${res.status}`);
  const data = (await res.json()) as KvResult<T>;
  if (data.error) throw new Error(`Upstash error: ${data.error}`);
  return data.result;
}

function roomKey(code: string): string {
  return `pictionary:room:${code}`;
}

function randomCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function validateRoomCode(code: unknown): code is string {
  return typeof code === "string" && ROOM_CODE_RE.test(code);
}

/** Create a room with a unique 4-char code. Returns the initial record. */
export async function createRoom(lang: Lang): Promise<RoomRecord> {
  assertServer();
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    const now = Date.now();
    const record: RoomRecord = {
      version: 1,
      code,
      lang,
      createdAt: now,
      updatedAt: now,
      state: null,
      currentWord: null,
      usedWords: [],
    };
    // NX: only succeeds if the key does not exist yet.
    const result = await kvCommand<string>("SET", roomKey(code), JSON.stringify(record), "NX", "EX", ROOM_TTL_SECONDS);    if (result === "OK") return record;
  }
  throw new Error("Could not allocate a unique room code");
}

export async function getRoom(code: string): Promise<RoomRecord | null> {
  assertServer();
  const raw = await kvCommand<string>("GET", roomKey(code));
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw) as RoomRecord;
    if (parsed?.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveRoom(record: RoomRecord): Promise<void> {
  assertServer();
  record.updatedAt = Date.now();
  await kvCommand<string>(
    "SET",
    roomKey(record.code),
    JSON.stringify(record),
    "EX",
    ROOM_TTL_SECONDS,
  );
}

export async function deleteRoom(code: string): Promise<void> {
  assertServer();
  await kvCommand<number>("DEL", roomKey(code));
}

/**
 * Pick the word for a turn: server-side so it never travels through the game
 * device. Prefers words not yet used in this room.
 */
export function pickRoomWord(
  record: RoomRecord,
  category: Category,
  lang: Lang,
): string {
  const banks: Record<Lang, Record<Category, string[]>> = {
    es: esBank as Record<Category, string[]>,
    en: enBank as Record<Category, string[]>,
  };
  return pickWord(banks[lang], category, record.usedWords);
}

/** Defensive redaction: the stored state must never carry a word. */
export function sanitizeState(state: GameState): GameState {
  const clone: GameState = JSON.parse(JSON.stringify(state));
  clone.turn.word = null;
  return clone;
}
