# Competitive Programming Comparison

A full-stack web dashboard that analyzes your public competitive-programming activity and compares it against competitors across **LeetCode**, **CodeChef**, and **Codeforces**.

Every metric is fetched directly from official or public unauthenticated endpoints. Portal ranks are strictly kept separate (a LeetCode rank is never treated as equivalent to a Codeforces or CodeChef rank), missing fields are clearly marked unavailable rather than invented, and source code is never copied or stored.

---

## Features

- **Manage Handles & Competitors** — Add, edit, and remove competitors and update any platform handle from the UI (persisted in `data/profiles.json`). Includes a one-click **Load Sample Public Profiles** button to test live fetching immediately before entering your own handles.
- **Overview (Main Dashboard)** — Separate summary cards for every participant × platform (rating, max rating, title/tier, division, rank type, problems solved/attempted, difficulty bar, latest contest, recent submission, streak/active days, source & last-fetched timestamp), sortable comparison leaderboard, optional transparent Summary Score (0–100), separate per-platform rating history charts, monthly activity bar chart, activity heatmaps, filters, and CSV export.
- **Account Analysis** — Deep-dive per participant & platform with difficulty/rating distributions, contest delta trend & consistency metrics (positive/negative Δ, Δ std-dev, average rank, recent 5-contest trend), strong/weak topics, languages, verdicts, milestones/achievements, activity heatmap, and concise **Competitor Reports (vs Me)** highlighting where each person is ahead, where you are ahead, topic edges, and incomplete data.
- **Contest Comparison** — Dedicated page organized by platform and contest with side-by-side participant summaries, filters (platform, participant, contest search, date range, shared-only, problem, solved status), CSV export, and **on-demand Codeforces `contest.standings`** showing every problem, solve times, attempts, and clickable public submission links.
- **Submission History** — Dedicated searchable, filterable, sortable table across participants and platforms with direct links to public submission pages (never stores source code) and CSV export.
- **Isolated Platform Integrations & Caching** — Separate modules for Codeforces, LeetCode, and CodeChef with serialized per-platform rate limiting, persistent JSON caching (`data/cache.json`), stale-data fallback, and clear status pills (`Live / Cached`, `Stale Cache`, `Rate Limited`, `Blocked`, `Not Found`, `Error`).
- **Desktop & Mobile Responsive** — Collapsible sidebar drawer, sticky table columns, dark & light mode toggle.

---

## Quick Start

### Prerequisites
- **Node.js ≥ 20** (tested on Node 26)
- npm

### Install & Run (Development)

```bash
npm install
npm run dev
```

This starts:
- Backend API server on `http://localhost:3001`
- Vite React dev server on `http://localhost:5173` (proxies `/api` to port `3001`)

Open `http://localhost:5173` in your browser.

### Production Build & Run

```bash
npm run build
npm start
```

The Express server serves both the API and the built frontend at `http://localhost:3001`.

### Run Unit Tests

```bash
npm test
```

Tests cover contest consistency calculations, topic strength classification, summary score weight re-normalization, competitor report generation, contest/submission indexing, and CodeChef HTML/JSON parsing.

---

## Configuring Your Handles

You can configure your handles in two ways:

1. **In the UI**: Click **Manage Handles** (sidebar or onboarding card), fill in your LeetCode, CodeChef, and Codeforces handles under **My Accounts**, and add any number of competitors.
2. **Via `data/profiles.json`**:
   ```json
   {
     "isSample": false,
     "me": {
       "id": "me",
       "name": "Me",
       "isMe": true,
       "handles": {
         "leetcode": "your_leetcode_username",
         "codechef": "your_codechef_username",
         "codeforces": "your_codeforces_handle"
       }
     },
     "competitors": [
       {
         "id": "comp-1",
         "name": "Friend One",
         "isMe": false,
         "handles": {
           "leetcode": "friend1_lc",
           "codechef": "friend1_cc",
           "codeforces": "friend1_cf"
         }
       }
     ]
   }
   ```

> **Note**: Only public usernames/handles are stored. This app never asks for passwords, cookies, or private tokens.

---

## Platform Data Availability Matrix

| Metric | Codeforces (Official Public API) | LeetCode (Public GraphQL) | CodeChef (Public Profile HTML) |
| --- | --- | --- | --- |
| Current rating, title/tier & division | **Supported** (`user.info`) | **Supported** (`userContestRanking`) | **Supported** (rating, stars, division) |
| Maximum rating & peak rank | **Supported** (`maxRating`, `maxRank`, best contest rank) | **Partial** (derived from attended contest history) | **Partial** (highest rating + best contest rank from history) |
| Global & country rank | **Unavailable** (not returned by `user.info`; contest rank shown instead) | **Partial** (global problem-solving & contest ranks; country rank unavailable) | **Supported** (global & country rank parsed from profile) |
| Problems solved by difficulty | **Supported** (grouped by `problem.rating` across latest 1,000 submissions) | **Supported** (exact Easy / Medium / Hard / Total) | **Unavailable** (total solved only) |
| Problems attempted & acceptance rate | **Supported** (unique attempted & verdict rate from latest 1,000 submissions) | **Partial** (submission-level AC rate; unique unsolved count unavailable) | **Unavailable** |
| Topic / tag breakdown | **Supported** (solved & attempted counts per tag) | **Partial** (solved counts per tag only; no attempted counts) | **Unavailable** |
| Contest rating history & deltas | **Supported** (`user.rating`) | **Supported** (`userContestRankingHistory`) | **Supported** (`all_rating` embedded array) |
| Per-problem contest results & solve times | **Supported** (on-demand via `contest.standings`) | **Partial** (solved/total count & finish time; no per-problem times) | **Unavailable** |
| Recent submissions, verdicts & languages | **Supported** (up to 1,000 sampled; 250 shown in history) | **Partial** (latest 20 only via `recentSubmissionList`) | **Unavailable** |
| Public submission / code links | **Supported** (direct links; code not copied) | **Partial** (URL linked; code is private to owner) | **Unavailable** |
| Activity heatmap & streaks | **Supported** (computed from latest 1,000 submission timestamps) | **Supported** (`userCalendar` streak, active days & calendar) | **Partial** (when heatmap JSON is embedded in HTML) |

---

## Optional Summary Score Formula

To allow quick sorting on the Overview leaderboard while keeping all platform ranks separate, an optional **0–100 Summary Score** is computed per available platform:

- **Rating (55%)**: `min(100, rating / benchmark × 100)` — benchmarks: CF `3500`, LC `3200`, CC `3000`
- **Solved Volume (25%)**: `min(100, solved / benchmark × 100)` — benchmarks: CF `600` (sampled), LC `1500`, CC `1000`
- **Contest Participation (20%)**: `min(100, contestsAttended / 60 × 100)`

If a metric is unavailable on a platform, weights are re-normalized over the available components. The overall score is the unweighted mean across available platforms.

---

## Rate Limits & Caching

| Platform | Source | Min Request Spacing | Profile Cache TTL |
| --- | --- | --- | --- |
| Codeforces | `https://codeforces.com/api` | 2,100 ms (respects 1 req / 2 sec limit) | 15 min (standings: 60 min) |
| LeetCode | `https://leetcode.com/graphql` | 900 ms | 20 min |
| CodeChef | `https://www.codechef.com/users/{handle}` | 1,500 ms | 30 min |

If a platform returns HTTP 403/429, a bot-protection challenge, a timeout, or a layout change, it fails gracefully without breaking the other platforms. Any previously cached snapshot is retained and clearly flagged as **Stale Cache**.

---

## Deploy Publicly (For Everyone)

This app is **multi-user ready** for public hosting:
- Each visitor's handles and competitors are stored privately in their own browser (`localStorage`), so users never overwrite each other's profiles.
- Clicking **Share** generates a shareable URL (`?share=...`) that lets anyone open that exact comparison directly.
- The backend acts as a stateless, per-IP rate-limited, cached proxy (`POST /api/comparison`) so public APIs are respected across visitors.

### Option 1: Render (Free, easiest)
1. Push this repo to GitHub.
2. In [Render](https://render.com), click **New → Blueprint** (or **New → Web Service**) and select your repo.
3. Render automatically reads `render.yaml`:
   - Build Command: `npm ci && npm run build`
   - Start Command: `node server/index.js`
   - Health Check: `/api/health`
4. Render gives you a live public `https://...onrender.com` URL.

### Option 2: Railway / Fly.io / Cloud Run (Docker)
A production `Dockerfile` and `.dockerignore` are included:
```bash
docker build -t cp-comparison .
docker run -p 3001:3001 cp-comparison
```
Deploy directly from your GitHub repo on Railway or Fly.io with zero extra configuration.

---

## Project Structure

```
cp-comparison/
├── data/
│   ├── profiles.json            # Editable local handles (Me + Competitors)
│   └── cache.json               # Auto-created persistent API cache
├── server/
│   ├── index.js                 # Express API server & SPA static host
│   ├── config.js                # Platform metadata, TTLs & availability matrix
│   ├── store.js                 # Atomic JSON persistence & cache helpers
│   ├── rateLimiter.js           # Per-platform request queue & error classifier
│   ├── analytics.js             # Consistency, topics, summary score, reports, indexes
│   ├── dev.js                   # Runs API + Vite together in dev
│   └── platforms/
│       ├── codeforces.js        # Official Codeforces API integration
│       ├── leetcode.js          # Public LeetCode GraphQL integration
│       └── codechef.js          # Public CodeChef HTML/script parser
├── src/
│   ├── App.jsx                  # Main shell, state, theme & modals
│   ├── api.js                   # Frontend API client
│   ├── utils/format.js          # Formatting, tier colors & CSV export
│   ├── components/              # Layout, StatusBar, Modals, Heatmap, Badges
│   └── pages/                   # Overview, AccountAnalysis, ContestComparison, SubmissionHistory
└── tests/
    └── analytics.test.js        # Node test suite
```
