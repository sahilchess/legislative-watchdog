# Capitol Watch

**Know what Congress is doing about what you care about.**

Pick topics — student loans, housing, AI, whatever matters to you. Capitol
Watch scans the most recently updated bills in the U.S. Congress, matches them
against your topics, and shows the sponsor, where the bill stands, and what it
does — in plain English, not legislative jargon. "New" badges show what's
changed since your last check.

Built for [Blind Spot 2026](https://www.blindspothack.io) — the 24-hour
hackathon run by Non-Trivial alumni.

Previous iterations of this repo (`tablelift/`, `retraction-radar/`) are kept
for reference.

## The three questions

### 1. Why does this matter?

Most Americans cannot name a single bill their representative is currently
sponsoring — not because they're apathy-ridden, but because Congress.gov is
unreadable and no tool translates it. Civic disengagement isn't an attitude
problem; it's an information-design problem. If Capitol Watch were widely
adopted, every constituent could answer "what is Congress doing about the
things I care about?" in seconds instead of never. That is a meaningfully
better world for the health of representative democracy — which is the
deliberative layer everything else runs on.

### 2. Who else is working on it?

We looked for existing tools before building:

- **Congress.gov itself** — the official source, but it's a search engine for
  people who already know bill numbers. No topic-following, no "what's new,"
  no plain-English layer.
- **GovTrack.us** — excellent bill pages and vote records, but it's a
  reference site: you still have to know what to look up. No personalized
  topic watchdog.
- **Quiver Quantitative, FiscalNote, Bloomberg Government** — institutional
  legislative trackers built for lobbyists and corporations, priced
  accordingly ($$$/seat). The constituent-facing version doesn't exist.
- **News alerts (Google News, etc.)** — reactive and noisy: you get stories
  *about* bills after they've moved, not the bills themselves as they're
  introduced and amended.

The gap: **a free, personal, plain-English bill watchdog for ordinary
constituents**. That is what we built.

### 3. Why is 24 hours enough?

The hard part — comprehensive, official, machine-readable bill data — already
exists as the Congress.gov API. Our job was the constituent-facing layer:

- **Backend (FastAPI):** topic → keyword-pattern matching on bill titles,
  deduped/cached list scanning, lazy per-bill detail enrichment (sponsors,
  official summary, policy area) to stay inside API rate limits, and a
  bundled snapshot of real legislation as an automatic fallback when the live
  API is rate-limited — the app never shows an error page for a data problem.
- **Frontend (React):** topic chips with custom topics, "new since last
  check" badges persisted in localStorage, expandable bill details, matched-
  topic tags, direct links to the official bill text.
- **Edge cases handled:** parenthesized/compound DOIs-style pitfalls avoided
  in bill-type parsing, word-boundary matching so "AI" doesn't match "FAIR,"
  honest empty states, snapshot-mode banner so users know which data they're
  seeing.

The next step with more time: state legislature feeds (OpenStates API),
keyword matching on bill *summaries* not just titles, and optional email
alerts when a watched topic gets a new bill.

## Run it

```bash
# backend (port 8000)
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn main:app --port 8000

# frontend (port 5173, proxies /api -> :8000)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and hit "Scan Congress."

**Note on data:** the app uses Congress.gov's free API with the shared
`DEMO_KEY`, which is rate-limited (~30 req/hr). The list endpoint makes one
call per scan and bill details lazy-load on click, but heavy use can still
hit the cap — in which case the app automatically falls back to
`backend/snapshot.json`, a bundled set of 38 real recent bills (enacted laws +
notable proposals), and says so in the UI.

## Stack

- **Backend:** Python, FastAPI, httpx (Congress.gov API)
- **Frontend:** React 19, Vite, Tailwind CSS 4
- Topics and seen-state live in the browser — nothing is stored server-side.
