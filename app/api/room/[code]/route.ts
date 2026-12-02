import {
  deleteRoom,
  getRoom,
  pickRoomWord,
  roomStorageAvailable,
  sanitizeState,
  saveRoom,
  validateRoomCode,
  type Lang,
  type RoomRecord,
} from "@/lib/room";
import { BOARD, type Category } from "@/lib/board";
import { STATE_VERSION, type GameState } from "@/lib/engine";

function notFound() {
  return Response.json({ error: "notFound" }, { status: 404 });
}

function unavailable() {
  return Response.json({ error: "unavailable" }, { status: 503 });
}

function invalidBody() {
  return Response.json({ error: "invalidBody" }, { status: 400 });
}

/** Minimal shape validation for a synced engine state. */
function isValidState(state: unknown): state is GameState {
  if (state == null || typeof state !== "object") return false;
  const s = state as GameState;
  if (s.version !== STATE_VERSION) return false;
  if (s.phase !== "playing" && s.phase !== "finished") return false;
  if (!Array.isArray(s.teams) || s.teams.length < 2 || s.teams.length > 4) return false;
  if (typeof s.turnNumber !== "number" || !Number.isInteger(s.turnNumber)) return false;
  if (s.turn == null || typeof s.turn !== "object") return false;
  if (s.config == null || typeof s.config !== "object") return false;
  return true;
}

/** Ensure the current turn has a server-picked word (game device never sees it). */
async function ensureWord(record: RoomRecord, lang: Lang): Promise<void> {
  const state = record.state;
  if (state == null || state.phase !== "playing") return;
  const category: Category | null = state.turn.category;
  if (category == null || !BOARD.some((sq) => sq.category === category)) return;
  if (
    record.currentWord != null &&
    record.currentWord.turnNumber === state.turnNumber &&
    record.currentWord.category === category
  ) {
    return;
  }
  const word = pickRoomWord(record, category, lang);
  record.currentWord = { word, category, turnNumber: state.turnNumber };
}

/**
 * GET /api/room/[code]?role=game|card
 * - role=game: the synced engine state (never contains a word).
 * - role=card: the current word, category and drawer for the card device.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/room/[code]">) {
  if (!roomStorageAvailable()) return unavailable();
  const { code } = await ctx.params;
  if (!validateRoomCode(code)) return invalidBody();
  const record = await getRoom(code);
  if (record == null) return notFound();

  const role = new URL(request.url).searchParams.get("role") ?? "game";
  if (role === "card") {
    const state = record.state;
    const turn = state?.turn ?? null;
    // The word is only visible while the turn is actually being drawn; while
    // the dice are being rolled (or no turn is assigned) the card says so.
    const turnActive = turn != null && turn.phase !== "await-roll";
    const drawerTeam =
      turn?.drawerTeam != null && state != null ? state.teams[turn.drawerTeam] : null;
    return Response.json({
      code: record.code,
      lang: record.lang,
      phase: state?.phase ?? null,
      turnNumber: state?.turnNumber ?? null,
      awaitRoll: turn?.phase === "await-roll",
      word: turnActive ? record.currentWord?.word ?? null : null,
      category: turnActive ? record.currentWord?.category ?? null : null,
      finishAP: turnActive ? turn.finishAP : false,
      drawerTeamName: drawerTeam?.name ?? null,
      drawerPlayer: turn?.drawerPlayer ?? null,
    });
  }
  // role=game (default): state carries no word by construction; redact anyway.
  return Response.json({
    code: record.code,
    lang: record.lang,
    state: record.state == null ? null : sanitizeState(record.state),
  });
}

/**
 * PUT /api/room/[code]
 * - { state, lang? }: game device syncs its engine state.
 * - { action: "changeWord", turnNumber }: card device requests a new word
 *   (same category, unused preferred) for the given turn.
 */
export async function PUT(request: Request, ctx: RouteContext<"/api/room/[code]">) {
  if (!roomStorageAvailable()) return unavailable();
  const { code } = await ctx.params;
  if (!validateRoomCode(code)) return invalidBody();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidBody();
  }
  const record = await getRoom(code);
  if (record == null) return notFound();

  if (
    body != null &&
    typeof body === "object" &&
    (body as { action?: unknown }).action === "changeWord"
  ) {
    const { turnNumber } = body as { turnNumber?: unknown };
    if (
      typeof turnNumber !== "number" ||
      !Number.isInteger(turnNumber) ||
      record.currentWord == null ||
      record.currentWord.turnNumber !== turnNumber ||
      record.state?.phase !== "playing"
    ) {
      return Response.json({ error: "staleTurn" }, { status: 409 });
    }
    const word = pickRoomWord(record, record.currentWord.category, record.lang);
    record.currentWord = { ...record.currentWord, word };
    await saveRoom(record);
    return Response.json({ ok: true });
  }

  const payload = body as { state?: unknown; lang?: unknown };
  if (!isValidState(payload?.state)) return invalidBody();
  const state = sanitizeState(payload.state);
  if (payload.lang === "es" || payload.lang === "en") record.lang = payload.lang as Lang;
  record.state = state;
  await ensureWord(record, record.lang);
  await saveRoom(record);
  return Response.json({ ok: true });
}

/** DELETE /api/room/[code] — end-game cleanup; subsequent GETs return 404. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/room/[code]">) {
  if (!roomStorageAvailable()) return unavailable();
  const { code } = await ctx.params;
  if (!validateRoomCode(code)) return invalidBody();
  await deleteRoom(code);
  return Response.json({ ok: true });
}
