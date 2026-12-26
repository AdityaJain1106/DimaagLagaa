# DimaagLagaa

A real-time, server-authoritative **7-Round Coding Battle Arena** with **Solo Quick Play**, **Weekly Boss** pure DSA challenges, real code execution (Java, C++, Python), and an XP/tier leaderboard.

## Features

- **7-Round Battle Arena (`/arena`, `/room/:code`, `/match/:id`)**
  - Private 6-character room codes (2–8 players, host start, ready checks).
  - **Rounds 1–2 (MCQ, 45s each)**: 1 attempt, hidden answers until review.
  - **Rounds 3–5 (Debugging, 150s–180s)**: Up to 3 judged attempts with locked read-only code wrappers.
  - **Rounds 6–7 (Partial Code, 180s–240s)**: Complete the core algorithm under pressure.
  - **Server-authoritative clock & scoring**: `100` base points + up to `50` speed bonus (awarded only when all active participants solve), tie-breakers, `ROUND_REVIEW` scoreboard, and `+50 XP` match-win rewards (capped at 3 wins/day).
- **Solo Quick Play (`/solo`, `/solo/:id`)**
  - 5-question solo runs to grind XP (`+10 XP` MCQ, `+20 XP` Debug, `+25 XP` Partial, once per question).
- **Weekly Boss (`/weekly`, `/weekly/:slug`)**
  - Pure from-scratch DSA challenges with topic tags, platform-provided node definitions (`ListNode`, `TreeNode`), and a fastest-solver leaderboard.
- **Leaderboard & Profile (`/leaderboard`, `/u/:username`)**
  - All-time, Weekly, and Monthly XP leaderboards (`Bronze` → `Silver` → `Gold` → `Platinum` → `Diamond`), procedural `PixelAvatar`s, username editing, and preferred language selection.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Zustand, TanStack Query, CodeMirror 6 (`java`, `cpp`, `python`).
- **Auth**: Firebase Authentication (Google Sign-In). Edge Functions verify Firebase ID tokens via Google JWKS.
- **Backend & Database**: Supabase Postgres (private `app` schema, strict RLS, atomic SQL RPCs), Supabase Edge Functions (Deno/TypeScript), Supabase Realtime.
- **Code Execution**: Wandbox (`openjdk-jdk-21+35`, `gcc-head`, `cpython-3.13.18`) by default, with optional `JudgeAdapter` support for self-hosted Piston in Docker (`judge/`) or Judge0.
- **Validation & Tests**: Zod (`shared/contracts.ts`), Vitest (`shared/*.test.ts`).

## Repository Layout

```text
client/               React + Vite + Tailwind CSS + CodeMirror 6 frontend
shared/               Zod contracts, pure scoring engine, fixtures, Vitest suites
supabase/
  migrations/         Private app schema, RLS policies, atomic RPCs (0001..0008)
  functions/          Edge Functions (me, rooms, matches, submissions, solo, weekly, leaderboard, feedback, match-tick, health)
  seed/               Question bank (questions.json) & weekly DSA challenges (weekly.json)
judge/                Optional Piston Docker setup & JudgeAdapter implementations
scripts/              Database seeder (scripts/seed.ts)
```

## Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy the example files and fill in your Firebase and Supabase credentials:
- `client/.env` (from `client/.env.example`) — **public `VITE_*` values only, never put secret keys here**.
- `supabase/.env` (from `supabase/.env.example`) — server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `FIREBASE_PROJECT_ID`).

### 3. Initialize Supabase Database
1. Create a Supabase project and in **Settings → API → Exposed schemas**, add `app`.
2. Run the SQL migrations in `supabase/migrations/` in order (`0001_schema.sql` through `0008_weekly_solves.sql`) in the **Supabase SQL Editor**.
3. Seed the 10 battle sets (70 questions) and weekly DSA challenges:
   ```bash
   npm run seed
   ```

### 4. Deploy Edge Functions
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase secrets set --env-file supabase/.env
npx supabase functions deploy health me rooms matches leaderboard submissions match-tick solo weekly feedback
```

### 5. Run Locally
```bash
npm run dev:client
```
Open `http://localhost:5173`.

## Verification

```bash
npm run check         # TypeScript typecheck + Vitest unit tests
npm run build:client  # Production Vite build
```

## Security Notes

- Never commit `.env`, `client/.env`, or `supabase/.env`.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET` in `client/`.
- Keep the GitHub repository **private** if `supabase/seed/questions.json` or `supabase/seed/weekly.json` are committed, as they contain answer keys and hidden test probes.
