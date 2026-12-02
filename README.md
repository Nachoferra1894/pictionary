# Pictionary (two-device party game)

Next.js app: a shared track board digitized from the classic Pictionary game,
with **room mode** (game device + a "card" phone joined by a 4-char room code;
the card shows only the current word to the drawer) and a **solo fallback**
(single device, word hidden behind a pass screen).

- Room state lives in Upstash Redis (`KV_REST_API_URL` / `KV_REST_API_TOKEN`,
  server-only); devices sync by ~1 s polling. Without env vars, room creation
  is disabled and solo mode still works.
- Solo game state persists in `localStorage` under versioned, namespaced keys.
- Win: first team to win a "Todos Juegan" word at the FINISH square.

## Develop

```bash
npm run dev     # http://localhost:3000 (game) and /card (card device)
npm test        # engine unit tests (vitest)
npm run build   # typecheck + production build
```

## Manual playtest checklist

Desktop + a 375 px-wide mobile viewport (browser devtools):

1. **Solo, full game (2 teams)** — setup: 2 teams with names, 60 s timer,
   1 die, salida ON, Spanish. Start → pass screen hides the word → ready
   reveals word + category → start draws (timer runs, canvas draws with
   palette/sizes/eraser/undo/clear via touch and mouse). Tap "¡Acertaron!" →
   dice animation → pawn moves on the board. Lose on purpose (let the timer
   expire) → turn passes; with salida ON the next turn redraws the current
   square, with salida OFF it asks for a roll first. Land on an AP square →
   team picker appears. Reach FINISH → final Todos Juegan; the parked team
   winning it ends the game with the winner screen. "Terminar juego" /
   "Nueva partida" clears storage (reload → fresh setup).
2. **Change word** — on the solo reveal screen, "Cambiar palabra" shows the
   confirm dialog; the replacement stays in the same category.
3. **Room mode** — setup mode "Sala" (needs `KV_REST_API_URL`/`KV_REST_API_TOKEN`).
   The game screen shows the room code and `/card?code=XXXX` link. Open the
   card on a second window/phone: it shows the word + "Te toca dibujar a: X".
   The word never appears on the game device (screen or network responses).
   "Cambiar palabra" on the card asks for confirmation and swaps the word.
4. **Refresh mid-game** — reload both devices: solo resumes from
   localStorage; room mode re-fetches state (game) and rejoins (card).
5. **End game (room)** — "Terminar juego" deletes the Redis room: the card
   shows "Sala no encontrada", and `GET /api/room/<code>` returns 404.
6. **Board spot-check** — 55 squares, START (yellow P) and FINISH (red AP)
   match the board image; no horizontal scrolling at 375 px.
