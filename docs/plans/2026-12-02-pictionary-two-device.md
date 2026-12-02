---
status: approved
created: 2026-12-02
mode: grill
branch: main
base: main
---

# Pictionary — two-device local party game (Next.js)

## Goal
Client-side Pictionary playable on one shared track board (from the supplied board image).
Two linked modes: **room mode** (game device + a "card" phone joined by room code; the phone
shows only the current word to the drawer, with change-after-confirm) and **solo mode**
(single device, word hidden behind a pass-screen). Setup configures: number of teams (each
with a color), optional player names (drawer rotation), timer duration, 1–2 dice, max
consecutive winning turns per team (default infinite), "Salida" mode, language (Spanish
default, selector switches UI + word bank). Win = first team to win a "Todos Juegan"
(All Play) word at the finish square.

## Out of scope
- Accounts, auth, matchmaking, spectator chat, scores beyond board position.
- WebSockets / realtime infra (polling only).
- Official Hasbro word lists (fan-made banks already in `data/`).

## Decisions (locked)
- Two play modes: room mode (code-linked devices) and solo fallback (pass-screen). — human answer Q1
- Card device = word + category + drawer name ("Te toca dibujar a: Ana") + change-word with
  confirm dialog; nothing else. Game device holds all controls. — human answer Q2
- Word change: only via confirm dialog; new random word, same category, unused preferred; unlimited.
- Infra: Vercel Hobby hosting + Upstash Redis (free, via Vercel Marketplace) for room state;
  sync by ~1s polling; env `KV_REST_API_URL` / `KV_REST_API_TOKEN` (server-only, never NEXT_PUBLIC_*).
- Persistence: solo-mode game state in `localStorage`; room mode re-fetches room state (truth in Redis),
  `localStorage` keeps last room code + device role for instant rejoin. "End game" button clears
  local state AND deletes the Redis room.
- Board: single shared track digitized from the board image; colors→categories:
  P/yellow→personPlaceAnimal, O/blue→object, A/orange→action, D/green→difficult, AP/red→allPlay.
  START = yellow-P square; FINISH = AP square. All teams move on the same track.
- 1 or 2 dice (setting); 2 dice = sum. First turn draws the square the team stands on (no roll);
  after a correct guess the team rolls and moves.
- Salida ON (official rule): after a lost turn, next turn = win your current square, no roll.
  Salida OFF: every turn after the first starts with a roll; you always draw the square you land on.
- Max-turns cap = max consecutive successful turns per team (default infinite); hitting it passes the turn.
- Timer auto-starts on word reveal; timeout = failed turn (Salida rule applies); no pause. Duration editable in setup.
- Drawer rotates within each team (player names if given). Drawer must never see the word on the game device.
- All Play squares: word revealed to all, one drawer draws (rotates, no team draws twice in a row),
  teams answer out loud, drawer taps which team answered first → that team rolls/moves; nobody = turn passes.
- Winning: landing on or passing FINISH (exact roll not needed) → that team must win a Todos Juegan → game ends.
- Language selector default `es`; switches UI strings and word bank (`categories_spanish.json` / `categories.json`).
- Canvas: color palette, brush sizes, eraser, undo, clear; pointer events (touch + mouse).
- Compatibility impact: non-breaking — greenfield app, no existing consumers.

## Steps

### 1. Board data, i18n, game engine + local persistence
Files: `data/board.json` (or `lib/board.ts`), `lib/i18n.ts`, `lib/engine.ts` (+ `engine.test.ts`), `lib/storage.ts`
Do: Digitize the track from the board image into an ordered square list (category + grid
coords); verify ~55 squares, START first (yellow-P), FINISH last (AP). Build the pure state
machine: setup validation, turn flow, dice (1–2, sum), salida on/off, max-consecutive-turns
cap, all-play flow, finish→Todos-Juegan win, timeout=fail. Persist solo game state to
`localStorage` (namespaced, versioned key) and clear it on end-game. NOTE: read the relevant
guide in `node_modules/next/dist/docs/` before writing any Next code (AGENTS.md warning).
Accept: engine unit tests pass covering salida both modes, 2-dice sum, cap behavior, AP win,
timeout path; board JSON round-trips; `npx tsc --noEmit` clean.

### 2. Room sync: API routes, polling, card device, end-game clearing
Files: `app/api/room/[code]/route.ts` (GET/PUT/DELETE), `app/api/room/route.ts` (create),
`lib/room.ts` (Redis client + polling hook), `app/card/page.tsx`
Do: Room state in Upstash Redis keyed by 4-char code; create/join; game device PUTs state,
card device GETs current word/category/drawer; ~1s polling. Card page renders word + drawer
name + change-word (confirm dialog → server updates word, same category). Delete route clears
the room (end-game). Code + body validation; unknown code → 404. Local dev fallback: env unset
→ room creation disabled with a clear message (solo mode still works).
Accept: two browser windows sync state; refresh on both preserves the game; DELETE removes
the Redis key (subsequent GET → 404); word never appears in game-device API responses in room mode.

### 3. Game UI: setup, board, turn flow, responsive
Files: `app/page.tsx` (+ components under `app/components/` or `components/`)
Do: Setup screen (teams count + colors from a palette, optional player names, timer seconds,
1–2 dice, max turns default ∞, salida toggle, language selector default es, mode: room/solo).
Board renderer from track data (responsive: scales down on mobile, no horizontal scroll),
team pawns overlaid. Turn UI: pass-screen (solo), canvas (palette/sizes/eraser/undo/clear,
pointer events), timer with visual warning, dice roll animation, word-change confirm, all-play
team picker, winner screen, "End game" button (clears storage + Redis room). Room mode: show
code + join URL; solo: pass-screen hides word. Mobile (375px) and desktop verified.
Accept: `npm run build` + lint pass; manual playtest checklist in eval bar runs clean on
desktop + mobile viewport; `npm run dev` smoke test both modes.

## Review bar
- `npx tsc --noEmit`, eslint, and `npm run build` pass on every step.
- Word secrecy: in room mode the word is only in card-device responses and never rendered on the game device (inspect network payloads + DOM).
- Engine has unit tests for: salida ON/OFF, 2-dice sum, max-turns cap, final AP win, timeout=fail, word-change same category.
- All config inputs bounded and validated (teams 2–4, timer 15–300s, dice 1–2, code format).
- localStorage keys namespaced + versioned; end-game clears them and deletes the Redis room (GET → 404).
- Color↔category mapping matches the board image exactly (P yellow, O blue, A orange, D green, AP red).
- Redis env vars server-only; `.env.local` gitignored; polling interval constant, no unbounded payloads.
- No horizontal overflow at 375px width; canvas uses pointer events (works touch + mouse).

## Eval bar
- Manual playtest script (documented in plan output/README section): full 2-team game in solo mode; room mode with desktop + mobile viewport; change-word confirm shown; refresh mid-game preserves state in both modes; end-game clears everything (reload → fresh app).
- Board spot-check: square count and START/FINISH types match the image; first roll lands on a real square color.

## Risks / unproven
- Board digitization fidelity: exact square sequence/count transcribed from the image is unproven until step 1 verification — evidence: `data/board.json` square count ~55, first square P-yellow, last AP — owner: implementer step 1.
- Upstash free-tier limits + Vercel Hobby function behavior under ~1s polling: expected fine (tiny JSON, turn-based), unproven — evidence needed: deployed smoke test — owner: implementer step 2.
- Next.js 16.5 API drift vs training data (AGENTS.md block) — evidence: read `node_modules/next/dist/docs/` before coding — owner: implementer, all steps.
- Word secrecy is social (anyone with the code + /card URL can read the word) — accepted for a party game; card URL not surfaced on the game screen.

## Evidence
- `AGENTS.md:1` — Next.js docs-differ warning; docs confirmed present in `node_modules/next/dist/docs/`.
- `data/categories.json` (1,689 EN) and `data/categories_spanish.json` (1,687 ES) — word banks verified this session.
- Board image (user-supplied `pi-clipboard-…png`) — track layout, colors, START/FINISH.
- `package.json` — next 16.5.0, react 19.3.1, tailwind 4.3.3, no other deps.

## Glossary
**Salida**: setting; when ON, a team that lost its turn must win its current square next turn without rolling.
**Todos Juegan** (All Play): square/category where all teams race on the same word; also the required final win at FINISH.
