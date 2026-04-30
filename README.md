# The Beerpong League

A live, shared Elo-rated beerpong tournament tracker. Add contenders, record 1v1 or 2v2 matches, and watch them climb the tier ladder from **Tin** to **Legend** — in real time, across all devices.

Built with **React + Vite + Tailwind v4**, backed by **Supabase** (Postgres + realtime), deployed on **Vercel**.

## Features

- **Live shared league** — all matches, ratings, and player changes sync instantly via Supabase realtime
- **Atomic Elo math** — `record_match` and `undo_last_match` run as Postgres RPCs, so concurrent recorders can't corrupt the league
- **Tier system** — 7 ranks (Tin · Bronze · Silver · Gold · Platinum · Diamond · Legend) with custom emblems
- **1v1 & 2v2** — team Elo from the average of player ratings; optional cups-remaining bonus multiplier
- **Double Down** — feeling strong? Each team can independently wager 2× before the match. Win and you gain double, lose and you drop double. Stacks with the cups bonus.
- **History & undo** — every match logged; revert the last one if it was a mistake
- **Snapshot export** — copy the current league as JSON

## Quick start

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

1. Create a new project at [supabase.com](https://supabase.com) (the free tier is fine).
2. Open **SQL Editor**, paste the contents of [`supabase/migrations/0001_init.sql`](./supabase/migrations/0001_init.sql), and run it. This creates the `players` & `matches` tables, the RLS policies, the `record_match` / `undo_last_match` RPCs, and enables realtime on both tables.
3. Open **Settings → API** and grab:
   - **Project URL**
   - **anon / public** API key

### 3. Configure local env vars

Copy the example file and fill in your values:

```bash
cp .env.example .env.local
```

```env
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

### 4. Run

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). If env vars are missing the app shows a setup screen with these same instructions.

## Deploy to Vercel

### Option A — push to GitHub, import on Vercel (easiest)

1. Push this repo to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repo.
3. Vercel auto-detects Vite. Before deploying, add **Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Click **Deploy**.

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel               # link and deploy a preview
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod        # promote to production
```

That's it — share the URL and the league is live for everyone.

## Project structure

```
beerpong-app/
├── data/remixed-efcb82c6.tsx     # original artifact (kept for reference)
├── public/favicon.svg
├── src/
│   ├── App.jsx                   # League UI
│   ├── main.jsx                  # React entry
│   ├── index.css                 # Tailwind v4 entry
│   └── lib/
│       ├── supabase.js           # Supabase client (env-checked)
│       └── api.js                # fetchLeague / addPlayer / recordMatch / …
├── supabase/
│   └── migrations/
│       └── 0001_init.sql         # schema + RLS + RPCs + realtime
├── .env.example
├── vercel.json                   # SPA rewrite for client-side routing
├── vite.config.js
└── package.json
```

## How it works

### Data model

```sql
players  (id uuid pk, name text unique, rating int, wins int, losses int, peak int, created_at)
matches  (id uuid pk, played_at, mode '1v1'|'2v2', team1 uuid[], team2 uuid[],
          winner 1|2, cups_remaining int?, changes jsonb)
```

### Recording a match

The client calls a single Postgres RPC:

```js
supabase.rpc("record_match", {
  p_team1: ["uuid-a"],
  p_team2: ["uuid-b"],
  p_winner: 1,
  p_cups_remaining: 3,
});
```

Inside Postgres, `record_match`:

1. averages `players.rating` for each team
2. computes `delta = round(K * (actualA - expectedA))` with `K = 24`
3. multiplies by `1 + cupsRemaining / 20` if a cups bonus was supplied
4. updates each player's rating / wins / losses / peak
5. inserts the matches row with the per-player delta map in `changes`

All in one transaction, so concurrent recorders can't trample each other.

### Realtime

Both tables are added to the `supabase_realtime` publication. The client subscribes once on mount and re-fetches the full league on any insert/update/delete. Matches recorded on one phone show up on every other phone within ~hundreds of ms.

## Security notes

The migration enables Row Level Security with **permissive** policies — the anon key can read and write everything. This is the right model for a private friend-group league sharing one URL: simple, no logins, anyone with the link can score.

If you want to lock it down later, replace the policies in [`supabase/migrations/0001_init.sql`](./supabase/migrations/0001_init.sql) with auth-based ones (e.g. `using (auth.role() = 'authenticated')`) and add Supabase Auth to the client.

The anon key is **safe to ship to the browser** — it only grants what RLS allows. Never commit the **service role** key.

## Scripts

| Command           | What it does                              |
| ----------------- | ----------------------------------------- |
| `npm run dev`     | Start the Vite dev server with HMR        |
| `npm run build`   | Build the production bundle into `dist/`  |
| `npm run preview` | Preview the production build locally      |

## Elo math (reference)

```
expA       = 1 / (1 + 10^((rB - rA) / 400))
base       = 24 * (actualA - expA)                       # K = 24, signed
cupsMult   = 1 + cupsRemaining / 20                      # 1.00 – 1.45
ddMultA    = team1DoubleDown ? 2 : 1
ddMultB    = team2DoubleDown ? 2 : 1
team1Delta = round( base * cupsMult * ddMultA)
team2Delta = round(-base * cupsMult * ddMultB)
```

Each team's wager is independent — if A doubles down and B doesn't, only A's
delta is doubled. The system isn't strictly zero-sum when wagers differ; that's
the point of the gamble.

A 9-cup blowout multiplies by 1.45×, and double down adds another 2×, so the
maximum personal swing is 24 × 1.45 × 2 ≈ ±70 Elo.
