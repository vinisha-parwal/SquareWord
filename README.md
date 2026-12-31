# SquareWord — Daily Editions & Quiet Diversions

A calm, nostalgic broadsheet-newspaper daily puzzle platform built with **Vite + TypeScript + vanilla CSS**. No backend, no login, and designed so new games can be added cleanly over time.

The flagship game is **Wordle** — a five-letter, six-line daily word puzzle that keeps your exact browser session (including unfinished rows), expires every day at local midnight, and awards understated Instagram-ready **Reader’s Proof** cards on streak milestones.

---

## Quick start

```bash
npm install
npm run dev
```

Build for static hosting:

```bash
npm run build
```

Output is emitted to `dist/` and works on **Cloudflare Pages**, **Netlify**, **Vercel**, or **GitHub Pages** (`base: './'` is already configured).

---

## Architecture (built for more games)

```text
src/
├── platform/              # Shared across every game in SquareWord
│   ├── edition.ts         # Local date IDs, volume/edition math, midnight rollover watcher
│   ├── storage.ts         # Versioned localStorage + cross-tab sync + Press Pass export/import
│   ├── milestones.ts      # Editorial streak tiers (Regular Reader → Archivist)
│   ├── certificate.ts     # 1080×1920 (Story) & 1080×1080 (Square) <canvas> card generator
│   ├── sound.ts           # Optional subtle Web Audio typewriter cues (muted by default)
│   └── registry.ts        # GameDefinition / PlatformContext contracts
├── games/
│   ├── registry.ts        # Central catalog (register new games here)
│   └── proof/             # Flagship 5-letter daily word game
│       ├── index.ts       # Game module implementing GameDefinition
│       ├── evaluate.ts    # Two-pass duplicate-letter scoring + Strict Proof (hard mode)
│       ├── puzzle.ts      # NYT-style JSON fetch (/editions/proof/YYYY-MM-DD.json) + fallback
│       ├── state.ts       # Browser resume, expiry rollover, streak & keepsake recording
│       ├── share.ts       # Spoiler-free grid text + Reader's Proof card composition
│       ├── answers.ts     # Curated, deterministically shuffled answer words (864 words)
│       └── validGuesses.ts# Accepted 5-letter English guesses (8,539 words)
├── ui/
│   ├── certificateModal.ts# Story/Square preview + Web Share API / PNG download
│   └── drawers.ts         # Guide, Keepsakes & Ledger, Desk & Preferences
├── styles/newsprint.css   # Warm cream paper, charcoal ink, editorial sage/ochre/stone palette
└── main.ts                # Masthead shell, hash routing, midnight & cross-tab watchers
```

### Adding a new game later

1. Create `src/games/<your-game>/index.ts` exporting a `GameDefinition` (`id`, `title`, `sectionLabel`, `tagline`, `description`, `mount`, `getSummary`).
2. Add it to `GAMES` in `src/games/registry.ts`.
3. It automatically appears on `#/editions` and inherits the masthead, dateline, midnight rollover watcher, `localStorage` namespacing (`squareword.<id>.*`), **Press Pass** backup export/import, and the shared **Reader’s Proof** certificate generator.

---

## Daily publishing & expiry

- `scripts/generate-editions.mjs` writes static NYT-style JSON files under `public/editions/proof/YYYY-MM-DD.json`.
  ```bash
  npm run generate:editions -- --start 2026-12-25 --days 365
  ```
- On load, **Wordle** fetches `./editions/proof/{YYYY-MM-DD}.json` first and gracefully falls back to the deterministic shuffled list if offline or past the generated window.
- To prevent players from seeing future words in the JS bundle, run the generator daily from a scheduled GitHub Action and set `ALLOW_CLIENT_FALLBACK = false` in `src/games/proof/puzzle.ts`.
- To rebuild the dictionary files from `/usr/share/dict/words`:
  ```bash
  node scripts/build-dictionary.mjs
  ```

---

## Global “Today’s Readers” Wordle stats (optional)

By default, each browser tracks its own line distribution locally. To also show **how many total readers solved today’s Wordle in 1–6 lines** (`api/wordle-stats.ts`):

1. In your Vercel project, go to **Storage → Add → Upstash Redis** (free tier). Vercel sets `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` automatically.
2. Redeploy. Once connected, the completed Wordle card quietly displays **Today’s Readers** (highlighting your own row). Without Redis attached, the endpoint returns `{ configured: false }` and the UI stays silent with no errors.

---

## Instagram-shareable Reader’s Proof cards

- Rendered client-side on `<canvas>` in native **Story (`1080 × 1920`)** or **Square (`1080 × 1080`)** format.
- Uses **Web Share API** (`navigator.share({ files })`) on mobile so players tap straight to **Instagram → Stories**.
- Falls back cleanly to a PNG download on desktop browsers, plus spoiler-free emoji text copy.
- Milestone stamps (saved in **Keepsakes**): `3` *Regular Reader*, `7` *Weekly Fold*, `14` *Fortnightly*, `30` *Subscriber*, `50` *Columnist*, `100` *Editor’s Desk*, `365` *Archivist*.
