# DimaagLagaa

> **Live Demo:** [dimaaglagaa.netlify.app](https://dimaaglagaa.netlify.app/)

A competitive, **retro pixel-art coding & quiz arena** inspired by Valorant’s lobby UX. Battle friends in live multiplayer rooms, survive single-elimination tournaments, grind solo XP runs, and track your consistency with a GitHub-style activity heatmap.

---

## Features

### Game Modes
- **Arena (2–8 Players):** Create a private room with a 6-character code and battle live across customizable rounds.
- **Championship Mode (4 or 8 Players):** Live single-elimination tournament (`8 → 4 → 2 → 1` or `4 → 2 → 1`).
  - Atomic database slot claiming (`FOR UPDATE` row lock) so concurrent accepted submissions never double-claim the final qualifying spot.
  - Strict **5-second cooldown** on wrong MCQ answers (prevents spam-guessing without permanent lockouts).
  - Sudden Death rematch support when no players qualify before time runs out.
  - Live **Spectator Mode** for eliminated/qualified players + real-time horizontal bracket (`QF → SF → FINAL → CHAMPION`).
- **Solo Quick Play:** Jump straight into timed runs to grind XP and maintain your daily streak.
- **Weekly Boss:** Asynchronous DSA challenge with a dedicated leaderboard.

### Question Formats
Available across **Arena**, **Championship**, and **Solo**:
- **`MIX · 7Q`** — 2 MCQ · 3 Debug · 2 Partial Code
- **`MCQ · 10Q`** — 10 rapid-fire MCQs (45s each)
- **`CODE · 5Q`** — 3 Debug · 2 Partial Code

### UI & Player Experience
- **Valorant-Inspired Split Lobby:** Unified `Play`, `Lobby`, and `Profile` screens featuring a compact left control rail with custom retro dropdowns (`PLAY MODE`, `QUESTION FORMAT`) and a symmetrical 4×2 player banner stage.
- **GitHub-Style Activity Heatmap:** Track daily completions across **Solo**, **Arena**, **Championship**, and **Weekly Boss** over the last 26 weeks, complete with current streak, longest streak, active days, and interactive hover/tap tooltips.
- **Mobile-First Game Navigation:** Slim top header + fixed thumb-friendly bottom tab bar (`Play` · `Boss` · `Ranks` · `Profile`) on mobile, automatically hidden during active coding/MCQ rounds for full-screen focus.
- **Strict Retro Pixel Design System:** Dark-only `#1a0b2e` canvas, `#0d0618` surface, `#4deeea` cyan active states, `#ffbe0b` amber CTAs, Silkscreen + JetBrains Mono typography, custom SVG `PixelBackdrop`, hard `card-pixel` shadows, and zero blur or gradients.

---

## Tech Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, CodeMirror
- **Backend & Realtime:** Supabase (PostgreSQL, Realtime, Edge Functions, RPCs)
- **Testing & Quality:** Vitest, TypeScript strict type-checking (`tsc`)
- **Deployment:** Netlify (frontend) + Supabase Cloud (DB & Edge Functions)

---

## Architecture Highlights

- **Server-Authoritative Judging:** All room states, timers, submission orders, and elimination brackets are managed in Supabase Edge Functions (`rooms`, `matches`, `submissions`, `match-tick`).
- **Concurrency Safety:** `app.claim_championship_slot(...)` uses row-level locking to guarantee deterministic qualification order under simultaneous submissions.
- **Idempotent Rewards:** Bonus XP for Champions (`+100 XP`) and Finalists (`+40 XP`) is awarded via `app.award_championship_xp(...)`.
- **Activity Aggregation:** `app.get_user_activity_heatmap(...)` computes daily activity counts and streaks across all game modes.

---

## Local Development

```bash
# Install dependencies
npm install

# Type-check & run tests
npm run check

# Build client for production
npm run build:client