# Peximonster — Findings and Path Forward

Status: written after an initial review of the app (Svelte 5 + Vite, static site).
No code has been changed as part of this review. Decisions marked **Open** still
need the owner's input before implementation.

## 1. Context

- **Audience:** anyone, roughly ages 4–100. Kids get caught by the game most
  easily, so they are the primary audience; adults (~35 in playtests) also
  engaged and retained words after a week. Look and polish matter less than
  content volume and playability for young children.
- **Intent:** personal project, but intended to become widely available.
- **Model:** free / open source is the preferred direction. Charging is seen
  as pointless in the AI age (free AI tutors and language apps are abundant).
  Help deciding this is part of the path forward.
- **Priority:** data. The owner wants to be able to add more data easily,
  with testing. Look/design is secondary — the owner has little design
  experience and children did not seem to care about appearance.

## 2. Recommended direction: free, open source, static

Recommendation (to confirm):

- **Free and open source, MIT license** — permissive, simple for
  contributors, fits a "for anybody" goal.
- **Static site only** (the current Vite build). No backend, no accounts,
  no ads, no tracking — the right trust posture for a kids' app.
- **Host on GitHub Pages** (free; `npm run build` already produces `dist/`).
  Hash-based routing already gives shareable links.
- **PWA later** (installable, offline on a tablet). The main distribution
  upgrade that adds no infrastructure.
- **No paywall/ads.** Optional donations/sponsorships only, if ever.
  Treat funding as a non-goal; the compounding asset is contributed decks.
- **Differentiator:** a memory/listening game that is offline, ad-free,
  account-free, and community-extensible — not another AI tutor.

Open question: should the **UI language** be separate from the **learning
language**? Today, picking Czech means learning Czech, but the UI stays
English ("Settings", "Done!"). Localizing the ~20 UI strings in the child's
native language would help young kids, but doubles translation work.
Recommendation: defer until data tooling is done.

## 3. What already works well

- Svelte 5 + Vite migration is clean; production build passes.
- Responsive board layout (`src/lib/layout.js`) adapts tile size to the
  viewport and card count, with a scroll fallback for very large decks.
- Audio approach: one MP3 per deck, sliced into per-word sprites by Howler
  (`src/lib/audio.js`). Efficient for a static site.
- Language choice is persisted in `localStorage` and the app skips the
  language screen on reopen (`src/lib/settings.js`, `src/App.svelte`).
- `ViewPickGame` handles a failed language fetch by clearing the saved
  language and returning to the language picker, instead of stranding the
  user on an empty screen.
- Images are keyed by a stable English word (`apple.jpg`) shared across
  languages — one image set per topic can serve Czech, English, German, etc.

## 4. Findings

### 4.1 Data (priority area)

Deck format (`public/data/<gameid>.json`):

```json
{
  "sound_file": "./data/sounds/cz-fruits.mp3",
  "images": "./data/cards/ovoce/",
  "collection": [["apple", "jablko", 304, 1521]]
}
```

Each row is `[key, text, startMs, endMs]`. `public/data/<lang>.json` lists
the decks shown for a language. The format is workable, but there is no
contract, schema, or validation, so decks have drifted.

**Broken / inconsistent decks (verified by inspection):**

| Deck | Problem |
|---|---|
| `de-fruits` (listed in `de`) | `sound_file` points to `./data/sounds/de-fruits.mp3`, which does not exist. The MP3 is at `public/data/de-fruits.mp3`. The deck plays silently. |
| `de-animals` | No `images` field. If ever listed, every card image would be `undefined< key>.jpg`. Also not listed in `de`. |
| `de-drinks` | Same as `de-animals` (no `images`, not listed). |
| All listed decks (27) | `name` is `""` in every language index, so deck buttons have no text label — only the picture, with `alt=""`. |
| `fr` | Language index exists but is empty (`[]`); the French flag button is commented out in `ViewPickLanguage.svelte`. A Ukrainian flag image exists but is unused. |
| `en_transport` | Underscore id while most ids use hyphens (`en-fruits`, `en-food2`). Works, but inconsistent. |
| `de-home_appliance` | `sound_file` has a `?v=1` cache-buster — inconsistent with every other deck. |

**Unlisted deck files** (exist on disk, unreachable from the UI):

`de-animals`, `de-drinks`, `en-food`, `en-food_old`, `en-fruits`,
`en-furniture`. `en-food_old` duplicates `en-food`'s sound file with a
different collection — likely a stale copy.

**Scale:** `public/` is 57 MB / 346 files, including a 6.7 MB
`public/data/cards/cards.zip` that should not ship. Card images are JPGs;
WebP conversion would shrink the deploy noticeably.

**Coverage:** 11 decks (Czech), 9 (English), 7 (German), 0 (French).
Decks are 8–14 words each.

### 4.2 Game logic

- **Listening mode has no input lock.** During the 1.5 s success / 1.0 s
  fail delays, clicks still register: a word can be scored multiple times
  and the turn can be passed several times. Memory mode locks on mismatch
  but not on match.
- **Stale `setTimeout`s** in both game views are not cleared on restart or
  unmount, so a pending flip-back / next-round can fire into a fresh game.
- **Listening order is predictable:** `nextRound()` always takes
  `active[0]` after a single initial shuffle. Wrong answers are never
  re-queued, so a missed word is simply gone.
- **No loading/error state** on game start: a failed deck fetch rejects
  silently and leaves a blank board.
- **No end state** beyond "Done!" — no winner, score summary, or replay
  prompt. Players are hardcoded as Black/White, 2-player only; no solo
  mode, no moves/time counter, no difficulty (deck size) choice.
- **No spelling reinforcement** in listening mode (picture only); memory
  mode shows the word only while flipped.

### 4.3 Accessibility and look

- Deck buttons have no accessible name (empty `name`/`alt`); face-down
  cards have no label; score/turn changes and "Done!" are not announced
  (`aria-live` missing).
- `button:focus` styling is largely overridden by game CSS, so keyboard
  focus is hard to see.
- Only Montserrat weight **200** is loaded (very thin) — likely a leftover;
  body text will be hard to read on a tablet or projector.
- `class:` directives in `ViewGame.svelte` trigger a Svelte 5 deprecation
  warning in the build.

### 4.4 Code health

- `ViewGame.svelte` and `ViewGameListen.svelte` duplicate player state,
  score header markup, board CSS, and `ResizeObserver` wiring. A shared
  header/board component and a `useBoardSize` action would halve this.
- Styles live in `public/global.css` and `public/game.css` as raw
  `<link>` files with fragile relative `../imgs/` paths; some CSS is dead
  (`.cardTooltip`, `.section`, `.footer__image-silent`, `.footer__description`).
- No tests, lint, or CI. The data bugs in §4.1 would all have been caught
  by a validation script.
- `goBack()` derives the language via `params.gameid.substring(0, 2)` —
  works today, but breaks if an id prefix is not exactly two characters.

## 5. Data strategy (proposed)

### 5.1 Validator first

A dependency-free Node script, `npm run deck:check`, failing loudly on:

- Listed deck with no file, or deck file not listed in any language index
- Missing sound file, missing `images`, or a missing card image for any `key`
- Duplicate `key`s, empty `text`, `end <= start`, overlapping sprite ranges
- Empty `name`, malformed id

Run it in GitHub Actions on every PR. Write it read-only first so the owner
sees the full audit of existing data before anything is changed.

### 5.2 Authoring workflow

Contributors should not hand-write JSON. Instead:

1. Copy a template deck folder.
2. Record (or generate — see §5.3) one MP3 per deck.
3. Fill a **CSV**: `key,text,start_ms,end_ms`.
4. Run a generator (`npm run deck:new`) that produces the deck JSON and
   updates the language index; run `npm run deck:check`.

Document it in a `CONTRIBUTING.md`. Normalization rules: `key` is a stable
slug used for the image filename and audio sprite id (it need not be the
English word, just consistent); ids are `lang-topic` with hyphens; `name`
is required and shown on the deck picker.

### 5.3 Audio sourcing — Open decision

Human recording + hand-timing is the true bottleneck (it is why French is
empty). Options:

1. **Human-recorded MP3s** for flagship decks — best pronunciation for kids.
2. **TTS-generated MP3s** for new decks/languages — still hand-timed in
   Audacity, slightly imperfect timings, but adds a language in days.
3. **Browser `speechSynthesis`** — zero files, but voice quality varies by
   device and it is offline-unfriendly. Last resort only.

Recommendation: accept TTS-sourced MP3s as valid contributions; keep the
MP3-sprite format. **Owner to decide: TTS acceptable, or human-only?**

### 5.4 Names — Open decision

Deck names are currently empty. **Owner to decide:** show the name in the
target language (e.g. "Ovoce" for Czech) or as a neutral English topic
label ("Fruits")?

## 6. Proposed priorities

### Phase 0 — Audit (no changes)
Read-only `deck:check` report over all existing data; confirm findings in
§4.1. *Acceptance:* a report listing every broken/missing/orphan item.

### Phase 1 — Normalize and fix data
Fix `de-fruits` sound path; add `images` to `de-animals`/`de-drinks` (or
remove them); fill in deck `name`s; decide the fate of unlisted decks and
`en-food_old`; normalize ids; drop `cards.zip` from the shipped build.
*Acceptance:* `deck:check` passes on the whole tree.

### Phase 2 — Authoring tooling
CSV → deck generator, template deck, `CONTRIBUTING.md`, GitHub Actions
running `deck:check` + `npm run build` on PRs.
*Acceptance:* a new deck can be added from a CSV without editing JSON by hand.

### Phase 3 — Game correctness (small, high-value)
Input lock during feedback delays; clear timeouts on restart/unmount;
loading and error states on game start. Then the learning improvements:
retry missed words in listening mode; difficulty choice (6 / 10 / all);
solo mode; end-of-game summary with winner.
*Acceptance:* no double-scoring; missed words come back around.

### Phase 4 — Accessibility and look
Accessible names for deck buttons and cards; `aria-live` for turn/score/
finish; visible focus; load a readable Montserrat weight; fix the Svelte 5
`class:` deprecation. Optional: WebP images.
*Acceptance:* a screen-reader user can play a full game.

### Phase 5 — Distribution
GitHub Pages deploy, PWA (installable/offline), UI-language decision and
localization if wanted.
*Acceptance:* the app can be installed on a tablet and played offline.

## 7. Non-goals (for now)

- Paid tiers, ads, accounts, or analytics tracking children.
- A backend, user profiles, or cross-device progress sync.
- Replacing the MP3-sprite audio model with `speechSynthesis` as the
  primary source.
- Redesigning the look before data and game correctness are done —
  children did not care about appearance in playtests.

## 8. Open decisions (owner)

1. TTS-generated audio acceptable for new decks/languages, or human-only? (§5.3)
2. Deck names in the target language or as neutral English labels? (§5.4)
3. UI language separate from learning language — defer, or plan now? (§2)
4. What to do with the unlisted decks (`en-fruits`, `en-furniture`, `de-animals`, `de-drinks`, …) — publish, fix, or delete? (§4.1)
