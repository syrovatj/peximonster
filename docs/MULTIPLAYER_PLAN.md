# Peximonster — Online play: plan and status

Status: **Stage 1 done** (branch `feature/game-engine`, commit `3424f5f`).
Stages 2 and 3 not started.

Written 2025-12-29 after a discussion about letting kids play against each
other online. Read `FINDINGS_AND_ROADMAP.md` first — this document assumes it.

## Why

The idea (from the owner's son): letting kids play against each other online
would boost the user base. Agreed direction, with one important narrowing:

- **In scope:** play with a *known* friend (sibling, cousin, classmate) via a
  shareable link. No accounts, no matchmaking, no chat, no strangers.
- **Out of scope, permanently:** public matchmaking against strangers. That
  turns a feature into a child-safety and moderation project (COPPA/GDPR-K,
  chat filtering, abuse reporting) plus infrastructure to keep alive.

This fits the roadmap's non-goals (§7): there is no backend to run, no
accounts, and no tracking. Gameplay never touches a server.

## The core technical problem

Two browsers can talk directly to each other over WebRTC data channels — fast,
encrypted, peer-to-peer. But before that link exists they have to *find each
other* and exchange handshake data. That step is **signaling**, and it needs
some third party to relay it. That is the whole trick; everything else is
small.

## Options considered

| | Infra we run | Bundle cost | Reliability | Effort |
|---|---|---|---|---|
| **A. Trystero** — P2P over public relays | **None** | ~41 KB | Good, not guaranteed | Low |
| **B. Trystero + own tiny WebSocket relay** | One small Node process | ~36 KB | High | Low–Med |
| **C. Plain WebSocket server, host-authoritative** | One server | ~0 | High | Med–High |
| **D. Firebase RTDB / Supabase Realtime** | None (managed) | ~76–80 KB | High | Low |
| **E. Manual copy-paste handshake** | None | ~0 | High | Low, unusable UX |

**Chosen: A, with B as the documented escape hatch.** Trystero
(https://trystero.dev, v0.21.2 at time of writing) turns a static site into a
multiplayer app: `joinRoom(appId, roomId)` and browsers discover each other
through public Nostr relays, then connect directly. No accounts, no API keys,
no backend — it deploys as plain static files, exactly like today.

Caveats we accept:

- **~10–15% of connections fail** behind symmetric NATs, corporate/campus
  firewalls and some VPNs. Fixing those needs a TURN relay (a server, and
  ideally short-lived credentials minted serverlessly). Without it we just show
  "couldn't connect" for that slice of users.
- Public relays are fine for a hobby project, not for an SLA. If they get
  flaky, point Trystero at our own relay — option B, a ~50-line Node WebSocket
  server. That is the escape hatch.
- No matchmaking; someone shares a link.

**Deferred alternative worth revisiting:** *asynchronous* play — "beat Maya's
score". No requirement that both kids be online at once, which is the real
bottleneck for simultaneous play in a kids' app. It does need a small backend
or hosted score service, so it is a bigger departure from the current
architecture, but the usage pattern is far more forgiving.

## Why this game is easy to network

Turn-based and latency-tolerant. A 200 ms round trip is invisible in a memory
game. No rollback, no prediction, no tick loop — about the easiest genre there
is to network. Audio stays local: each client plays its own sounds from the
same deck files, so nothing heavy crosses the wire. That is the part that would
have made a real game server expensive, and here it is free.

---

## Stage 1 — Extract the game engine ✅ DONE

Branch `feature/game-engine`, commit `3424f5f`.

Move the rules out of the two view components into pure modules that know
nothing about the DOM, Howler or Svelte:

| File | Contents |
|---|---|
| `src/lib/rng.js` | Seeded shuffling — mulberry32 + `deriveSeed(seed, salt)` |
| `src/lib/engine-core.js` | Shared card/player builders |
| `src/lib/engine-memory.js` | Memory rules |
| `src/lib/engine-listen.js` | Listening rules |

Every action returns `{ state, effects }`, where `effects` names the sounds to
play (`'word' | 'success' | 'fail'`). Sounds stayed as *data* rather than calls
into Howler — that is what makes the engines runnable under plain
`node --test`, and it is the same shape Stage 2 will send over the wire.

The views are now thin shells: render state, forward clicks, schedule the
feedback delay, call back into the engine when it elapses.

### Bugs fixed

- **Input lock during feedback delays.** A click during the 1.5 s mismatch
  delay could score the same word twice and pass the turn more than once.
  `phase` is now the lock, and a rejected action returns the untouched state.
- **Stale `setTimeout`s.** Pending timers are cleared on restart and unmount,
  so a flip-back or next-round can no longer fire into a fresh game.

### Bugs found and fixed *while writing the tests*

- The first `resolveMismatch` referenced a `state.second` that was never
  tracked.
- The listen engine passed the turn immediately on a wrong answer instead of
  when the delay elapsed.

### Verification

- 23 tests pass via `npm test` (18 new engine tests in
  `scripts/engine.test.mjs`, plus the existing deck checks).
- Production build clean.
- All **35 real decks** in `public/data/` play a full game through both
  engines with 0 failures — verified against real data, not just fixtures.
- Preview server serves the build.

### Deliberately NOT done in Stage 1

Two of the four §4.2 items were pulled out of scope because they are
*learning* changes rather than refactoring, and mixing them in would make it
hard to tell a behaviour change from a bug fix:

1. **Re-queue missed words.** Round selection still asks the head of the queue
   and a missed word never comes back. The engine is now the only place this
   would need to change.
2. **Winner screen.** Still just "Done!", no winner or score summary.

Both are small follow-ups. Note the engine already passes `phase:
'finished'`, so a winner screen is a view-level change.

Pre-existing Svelte 5 `class:` deprecation warning (§4.3) also untouched —
unrelated to this work.

---

## Winner screen — done (follow-up to Stage 1)

Implemented as a view-level change, exactly as Stage 1 predicted: no engine
change, the engine already passes `phase: 'finished'` and per-player scores.

New component `src/components/WinnerPanel.svelte`, rendered by both game
views in place of the old "Done!" line:

- Mascot (`hlava_zestrany.png`, the "speaking" face that §4.3 called dead
  CSS) plus a large localized title — "Vyhrál černý hráč!" / "Schwarz
  gewinnt!" / "Black wins!" / "Noir gagne !". The language comes from the
  deck id's prefix (`cz-`, `de-`, `en-`, `fr-`), so no new state is needed.
- Score chips coloured per player (black/white circles), the winner's chip
  enlarged with a crown and gold ring. A draw shows both chips equal with
  "Remíza!" / "Unentschieden!" / "Draw!" / "Égalité !".
- The winner is derived from scores, not from who acted last, so Stage 2's
  multiplayer reuses it unchanged.

---

## Stage 2 — Multiplayer over Trystero (not started)

- `src/lib/net.js` — Trystero room wrapper: join, send action, receive
  action, presence.
- `src/components/ViewLobby.svelte` — new route `#/play/:roomid`; one player
  creates a room and gets a short code.
- Views take an optional transport: `null` → play locally, a room → play over
  the wire.

Design choices that keep this small:

- **Seeded shuffle from the room code + deck id.** Both players derive the same
  board locally without sending any card data — no sync handshake for setup.
  Stage 1's `rng.js` already provides this; nothing uses it yet.
- **Messages are one line each** — `{t:'flip', i:7}`, `{t:'restart'}`. SCTP
  over the data channel is reliable and ordered, so state cannot silently
  diverge.
- **Audio never crosses the wire.** Each client plays its own sounds.
- **Shareable invite link**, not a typed code — `#/play/KATY` is a URL and hash
  routing already makes links work. Better for a 6-year-old than transcribing
  a code.
- **Lazy-load Trystero** so it only downloads when someone opens the lobby.
  Single-player stays exactly as light as it is today.
- **Two separate paths out of `net.js`: game actions and channel messages.**
  Game actions are engine input and must be reliable and ordered. Channel
  messages (see Stage 4) are ephemeral best-effort and must never enter engine
  state. Keeping them distinct here is what lets reactions be added later
  without touching the engine at all.

### Open decision gating Stage 2

Trystero adds a ~41 KB dependency and connects to public Nostr relays for
signaling. That does not violate the roadmap's "no backend" non-goal, but it
does mean a kids' app talking to third-party public infrastructure. The relays
only ever see a SHA-256 hashed room id and an AES-256-GCM encrypted handshake —
never gameplay, never names.

**Owner to decide:** acceptable, or do we want option B (own relay) from the
start?

---

## Stage 3 — Real-device testing (needs the owner)

The part that cannot be done from a desk. Two devices on two *different*
networks — ideally one on Wi-Fi and one on cellular — because the ~10–15%
NAT-traversal failure rate only shows up across real networks.

Two browser tabs on one machine proves the plumbing but *not* the thing most
likely to break.

---

## Stage 4 — Reaction effects (candidate, not scheduled)

Idea: let players send each other visual/sound reactions during the game or
when scoring, to make it more fun.

This is the kind of feature that gets *cheaper* the closer we get to this
architecture, for a specific reason: Stage 2's message format is already
open-ended (`{t:'flip', i:7}`, `{t:'restart'}`). An emote is just another `t`.
No engine change, no new infrastructure, nothing to host. The lobby work does
not need to know reactions exist.

### The one design rule that matters

**Reactions must never live in engine state.** Keep them on a separate side
channel.

The engine's whole job in Stage 2 is being deterministic and seeded, so both
players derive the same board without syncing card data. Reactions are ephemeral
and best-effort. Folding "my friend clapped" into the same state machine as
"which card is face-up" couples the two and reintroduces a resync problem for
something that does not need one.

Kept separate, a dropped emote costs nothing — the game does not care. That is
the property we want.

### A safety line, same reasoning as the strangers question

Preset emotes only — a fixed set of images we ship. Never free-form drawing,
typed text, or uploaded images.

That is the same logic as "no strangers": the moment kids can create content
other kids see, we are back to a moderation problem. A fixed button grid has
zero moderation surface and costs nothing to build.

### The real risk is audio, not visuals

The word *is* the payload. `sounds.playWord()` is what the child is learning
from, and a reaction sound firing at the same moment masks it. So:

- **Visual reactions** — safe, always.
- **Audio reactions** — only where they cannot collide with the word, i.e. on a
  match, where there is already a success sound.

Related: for the 4–6 year olds, attention is the scarce resource. Mid-game
reactions distract from the word; on-score reactions land in a natural pause.
Start with on-score.

### Assets already on disk

There are two mascot expressions — `public/imgs/hlava_zepredu.png` (neutral)
and `public/imgs/hlava_zestrany.png` (speaking) — wired to
`.footer__image-silent` / `.footer__image-speak` in `public/game.css`. The
roadmap §4.3 lists those as dead CSS, but they are a ready-made reactive face
for exactly this.

### Why the playtest finding does not argue against it

The roadmap records that children did not care about *appearance*. Reactions
are not appearance — they are social feedback, a different axis entirely.

---

## Sequencing note

The roadmap's Phase 3 lists "no end state beyond *Done!*" — no winner, no score
summary. Multiplayer without a winner screen is a novelty, not a feature. The
winner screen is a prerequisite worth doing on its own terms, and it is now a
view-level change rather than an engine change.

## Suggested next steps

1. Owner reviews the Stage 1 diff.
2. Decide the Trystero-vs-own-relay question (Stage 2 gate).
3. ~~Winner screen~~ done (see above); missed-word re-queue still open —
   one small commit when picked up.
4. Stage 2 prototype, then real-device testing.
5. Stage 4 reactions, if Stage 2 lands and feels worth extending. The engine
   stays untouched either way.