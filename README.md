# Flagless

Change, hide, show and A/B test parts of a website **without writing code**. If you run a website but don't write
code, paste one line into it, then click anything on your own page to change it. No developer, no deploy, no waiting.
[Flagsmith](https://github.com/Flagsmith/flagsmith) (self-hosted) holds the switches, splits visitors and counts the
results.

Built for the Toggle Wars: Flagsmith Experimentation Hackathon, Track 3 (Build on Open Source Flagsmith).

## Screenshot

![Flagless dashboard](docs/flagless-dashboard.png)

## The problem

Most people who own a website are not the people who build it. A shop owner wants to try a different headline, hide a
cluttered banner on phones, or find out whether a new button gets more clicks. Today that means filing a ticket with a
developer, waiting for a deploy, then reading a dashboard written for engineers. Feature flags already solve the
switching and split logic, but they are built for people who ship code — not for the person who owns the outcome.

So simple changes take too long, tests rarely get run, and decisions get made on gut feeling.

Flagless closes that gap: the person who sees the site is the person who changes it.

## The solution

1. Paste one script line into a Framer site, or any page where you can add custom code.
2. Open your edit link from the dashboard. Your own live page appears with a small toolbar; click anything on it to
   change its words or colour, hide it, or add a banner.
3. Decide who sees it: everyone, or specific visitors — phones only, computers only, first-time or returning visitors.
   That is how you make a change appear only on phones, or only on a laptop.
4. To run a test, choose what counts as a win (a button click, for example). Flagless splits visitors between the
   current and the new version.
5. Behind the scenes, Flagless creates a real Flagsmith flag, a segment when you picked specific visitors, and an
   experiment for tests. Flagsmith counts exposures and goals; the dashboard reads them back and says which version
   is winning in plain language. Flagsmith keys never reach the browser.
6. Nothing else changes on your site after the one-time install — no code edits, no redeploys.

```
Site owner ── dashboard (Next.js) ──► backend (Node) ──► Flagsmith (self-hosted)
    │                                     ▲
    └─ own site + snippet ──── visitors ──┘  (snippet asks the backend; backend asks Flagsmith)
```

**What you can do:** rewrite a headline, change a colour, hide a messy section on phones, show a banner only to
returning visitors, run a 50/50 test on a signup button, pause or finish it, and roll out the winner — all from your
own page, in plain language.

## Quick start

You need Node 18+ and Docker.

```bash
# 1. Database
docker compose up -d

# 2. Backend (http://localhost:4000, API docs at /api/docs)
cd backend
npm install
npm run dev        # compiles the snippet, then runs the API with ts-node-dev

# 3. Frontend (http://localhost:3000), in a second terminal
cd frontend
npm install
npm run dev
```

If a `.env` file is missing, copy its `.env.example` next to it (`backend/.env.example` → `backend/.env`,
`frontend/.env.example` → `frontend/.env`) and fill in the required values. The backend needs `DATABASE_URL`,
`JWT_SECRET`, `EDIT_TOKEN_SECRET` and the `FLAGSMITH_*` values below; other values have local defaults.

**Flagsmith is required.** The backend will not start until it is configured, and every live change is decided and
counted by Flagsmith — there is no local engine. A test's Results page waits with a spinner until Flagsmith has
numbers.

Open http://localhost:3000, create an account and add a site. The dashboard shows the install line for that site.

## Connect Flagsmith

Follow [docs/FLAGSMITH_SETUP.md](docs/FLAGSMITH_SETUP.md) to run Flagsmith and get the `FLAGSMITH_*` values
(`FLAGSMITH_ADMIN_AUTH_SCHEME` defaults to `Api-Key`). Flagsmith needs enough visitors and goal clicks before it
reports numbers, and its charts are cached snapshots (refresh about once every five minutes).

For a real https site, the **backend** also needs a public https URL. A Cloudflare quick tunnel is the fastest way
(no account needed):

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:4000
```

Set `PUBLIC_API_URL` to the https URL it prints and restart the backend. Flagsmith itself can stay on localhost.
See setup guide step 11 for the full install steps.

## Try it locally in five minutes

1. Add a site in the dashboard with the address `localhost:5500`.
2. Open `test-page/index.html`, replace `PASTE_YOUR_SITE_KEY` with the key from the dashboard's install line.
3. Serve the page: `cd test-page && python3 -m http.server 5500`
4. Open http://localhost:5500. The dashboard flips to **Connected**.
5. Press **Create a change or test**. Your page opens with the toolbar. Click the button, type new text, choose
   "Test it", pick what counts as a win and press **Start test**.
6. Visit the page from a few private windows to generate visitors. Connect Flagsmith to see results.

`test-page/pricing.html` and `test-page/spa.html` are extra pages for checking navigation and page changes in edit
mode.

## Demo

- Final demo video: add the YouTube link here once it is recorded.
- Framer site used while building: https://tiny-items-070600.framer.app/
- Install walkthrough: https://youtu.be/-SFidHCuywY

## Environment variables

Backend values are read only in `backend/src/config/env.ts`. See `backend/.env.example` for the full list.

| Variable                   | Purpose                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`             | Postgres connection string (default matches `docker-compose.yml`)                                                  |
| `JWT_SECRET`               | Signs the session JWT stored in the httpOnly cookie                                                                |
| `EDIT_TOKEN_SECRET`        | Signs the edit-mode links                                                                                          |
| `EDIT_TOKEN_EXPIRES_IN`    | How long edit mode can sit idle (refreshed on every page load and save)                                            |
| `EDIT_SESSION_MAX_HOURS`   | Total hours one editing session may stay open, even while it is being used (default 8)                             |
| `SESSION_DAYS`, `COOKIE_*` | Session length and cookie flags (`COOKIE_SECURE=true` behind https)                                                |
| `FRONTEND_URL`             | Dashboard URL (CORS and links back to the dashboard)                                                               |
| `PUBLIC_API_URL`           | Where visitors' browsers reach this API. The snippet loads from here. Must be https for real Framer/custom-code sites. |
| `FLAGSMITH_API_URL`        | Base URL of self-hosted Flagsmith, without `/api/v1`                                                               |
| `FLAGSMITH_ADMIN_TOKEN`    | Organisation API key (never sent to the browser)                                                                   |
| `FLAGSMITH_ADMIN_AUTH_SCHEME` | `Api-Key` for organisation keys, `Token` for a personal token                                                   |
| `FLAGSMITH_PROJECT_ID`     | Numeric project id from the dashboard URL                                                                          |
| `FLAGSMITH_ENVIRONMENT_KEY` | Client-side environment key of the environment the flags live in                                                  |

`frontend/.env`: `BACKEND_URL` (where Next proxies `/api`) and `COOKIE_NAME` (must match the backend).

## Project structure

| Folder                           | What                                                                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/`                       | TypeScript, Node + Express + Sequelize + Postgres API. Routes with Swagger, thin controllers, services, models.                                                    |
| `backend/src/snippet/snippet.ts` | The snippet, also TypeScript. Compiles to `backend/public/snippet.js`, which the API serves. Visitor mode applies changes; edit mode is the click-to-pick editor. |
| `frontend/`                      | TypeScript, Next.js dashboard. Sign in, add a site, install steps, changes list, results.                                                                         |
| `docs/FLAGSMITH_SETUP.md`        | Guide to running and connecting Flagsmith.                                                                                                                        |
| `docs/DESIGN.md`                 | Design language: colours, type, components.                                                                                                                       |
| `test-page/`                     | Sample pages to try everything locally before touching a real site.                                                                                                |
| `docker-compose.yml`             | Postgres for the app (host port 5433).                                                                                                                            |

## How it is built

- **Layering:** `routes/` (each with its `@openapi` docs) → `controllers/` → `services/` → `models/`. All business
  logic, including every Flagsmith call, lives in `backend/src/services/`.
- **API docs:** Swagger UI at http://localhost:4000/api/docs.
- **Auth:** email and password, bcrypt hashed with `bcryptjs`, session as a JWT in an httpOnly cookie. Edit links use
  short-lived tokens scoped to one site.
- **Dashboard ↔ API:** Next.js proxies `/api/*` to the backend so the cookie stays first-party.
- **Types:** both packages use TypeScript strict mode. Bodies are validated with zod and types are inferred from the
  same schemas; API shapes are mirrored in `frontend/src/lib/types.ts`.
- **Snippet:** TypeScript compiled to one dependency-free browser script. It stores only a visitor id and a small
  cache in the browser, and never throws on the host page.
- **Database:** tables are created on start with `sequelize.sync` (fine for a hackathon; production needs migrations).

## Checks

```bash
# backend/
npm run typecheck          # strict type-check of API and snippet
npm run build              # also rebuilds public/snippet.js

# frontend/
npx tsc --noEmit
npm run build
```

## Known limits

- Flagsmith Experimentation is Beta, and its admin API calls were written from public docs, not verified against a
  live instance. A failed sync still saves the change and shows a "Try again" notice.
- Results appear only after Flagsmith has experiment numbers; the dashboard waits rather than counting locally.
- Flagsmith refreshes its charts about once every five minutes, and each visitor is counted once per test.
- The snippet runs once per full page load; it does not re-apply on single-page-app route changes.
- No database migrations, rate limiting, email verification or password reset yet.

## Tech

TypeScript 5, Node 18+, Express, Sequelize, PostgreSQL, JWT, bcryptjs, morgan, zod, swagger-jsdoc, ts-node-dev,
Next.js 14 (App Router).
