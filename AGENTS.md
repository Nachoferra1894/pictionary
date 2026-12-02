# What this repo is

A Pictionary-style party game (Next.js App Router + TypeScript + Tailwind).

- One shared 55-square track board, digitized from a photo of the real board (`data/board.json`, colors = categories: P yellow, O blue, A orange, D green, AP red — "TD" in Spanish).
- **Solo mode**: one device, word hidden behind a pass-screen.
- **Room mode**: game device + a "card" phone joined by a 4-char code; the card (`/card?code=`) shows only the word to the drawer. State lives in Upstash Redis (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, server-only in `lib/room.ts`), synced by ~1 s polling. No env vars → rooms disabled, solo still works.
- Engine is a pure state machine in `lib/engine.ts` (turns, dice rolled before drawing, winning team keeps the turn until the cap, salida rule, all-play, timeout = fail), tested in `lib/engine.test.ts` (vitest). localStorage keys are namespaced + versioned (`pictionary:v2:*`, `lib/storage.ts`).
- UI strings live in `lib/i18n.ts` (Spanish default, English too). Verify with `npx tsc --noEmit`, `npx eslint`, `npx vitest run`, `npm run build`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
