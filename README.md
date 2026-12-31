# Peximonster

A memory card game for learning languages. Flip cards to find pairs and hear each
word spoken aloud. A second mode plays a word and you pick the matching picture.

Built with [Svelte 5](https://svelte.dev) + [Vite](https://vite.dev).

## Get started

```bash
npm install
npm run dev        # dev server with hot reload → http://localhost:5173
```

## Tests

```bash
npm test           # engine + deck unit tests (offline, fast)
npm run test:e2e   # multiplayer: two headless Chrome clients play each other
```

The e2e tests start their own dev server and need Google Chrome (or
`CHROME_PATH`) plus internet access, since they connect through the real
public signaling relays. Without Chrome they are skipped.

## Production build

```bash
npm run build      # outputs to dist/
npm run preview    # serve the production build locally
```

## Deployment

Live at <https://syrovatj.github.io/peximonster/>, built and published by
GitHub Actions (`.github/workflows/deploy.yml`) on every push to `master`, or
on demand for other branches. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## How it works

- **Routes** are hash-based (so the app works as plain static files):
  `#/picklanguage` → `#/pickgame/:lang` → `#/game/:gameid` / `#/listen/:gameid`,
  plus `#/settings/:lang` (reached from the deck picker's footer).
- **Settings** (`src/lib/settings.js`) persist to `localStorage`. The chosen
  language is remembered, so reopening the app skips the language screen and
  goes straight to that language's deck picker.
- **Decks** live in `public/data/<gameid>.json`:

  ```json
  {
    "sound_file": "./data/sounds/cz-fruits.mp3",
    "images": "./data/cards/ovoce/",
    "collection": [["apple", "jablko", 304, 1521]]
  }
  ```

  Each collection row is `[key, text, startMs, endMs]` — the audio is one MP3 per
  deck, sliced into per-word sprites by Howler (see `src/lib/audio.js`).
- `public/data/<lang>.json` lists the decks shown for a language.
- `src/lib/deck.js` — deck loading and card-model builders.
- Styles live in `public/global.css` + `public/game.css`, served as static files.

## Adding a language

1. Add deck JSON files to `public/data/`, card images to `public/data/cards/`,
   and title images to `public/data/cards/titulni/`.
2. Record one MP3 per deck (into `public/data/sounds/`) with start/end times per
   word — copy the format of an existing deck.
3. Add the deck to `public/data/<lang>.json`.
4. Add the language to the `languages` list in `src/components/ViewSettings.svelte`
   (and uncomment its button in `src/components/ViewPickLanguage.svelte`).