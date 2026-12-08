# AGENTS.md

Instructions for AI coding agents working in this repository. Read the whole file before you change anything.
If an instruction here conflicts with what a user asks in chat, follow the user, but say what you are overriding.

## 1. What this project is

**Flagless** lets people who don't write code (Webflow, Framer, plain HTML, WordPress and similar) change, hide,
show and A/B test parts of their own website. They paste one `<script>` line into their site, then click anything on
their own page to change it. **Flagsmith** (self-hosted) holds the switches and splits visitors.

```
Designer ── dashboard (Next.js) ──► backend (Node/Express) ──► Flagsmith (self-hosted)
   │                                     ▲
   └─ own site + snippet ──── visitors ──┘   (the snippet talks to the backend, never to Flagsmith)
```

Two packages plus one browser script:

| Part                   | Folder                           | Stack                                                                                 |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| Backend API            | `backend/`                       | TypeScript (strict), Node 18+, Express 4, Sequelize 6, PostgreSQL, zod, JWT, bcryptjs |
| Snippet (browser code) | `backend/src/snippet/snippet.ts` | TypeScript compiled to one dependency-free script                                     |
| Dashboard              | `frontend/`                      | TypeScript (strict), Next.js 14 App Router, React 18, plain CSS                       |

## 2. Ground rules (the short version)

1. **Do not change the structure.** Do not move, rename, merge or split files and folders. Do not change the layering
   described below. Add new files only where this document says they belong.
2. **Make the smallest change that does the job.** No drive-by refactors, no reformatting of lines you did not
   need to touch, no renaming of variables for taste. Keep existing comments unless they are now wrong.
3. **TypeScript only, strict mode stays on.** Never add `.js` source files. Do not use `any` (the existing
   `associate(models: any)` pattern is the one accepted exception). Do not use `@ts-ignore` or `@ts-expect-error`.
4. **No new dependencies** without asking the user. That includes UI libraries, state libraries, CSS frameworks and ORMs.
5. **Never touch secrets.** Do not read, print, edit or commit `.env` files. Do not hardcode keys, URLs or ports.
   New settings go through `backend/src/config/env.ts` and get a line in `.env.example` (with no real value).
6. **Do not edit generated files** (see section 7).
7. **Frontend work must follow the design guide** (`docs/DESIGN.md`). Read it first. See section 6.2.
8. **Keep the API contract in sync.** If you change a response or request shape, update the backend types, the
   zod schema, the Swagger doc block, the frontend types in `frontend/src/lib/types.ts` and the snippet if it uses it.
9. **Run the checks in section 4 before you say you are done**, and report honestly what you could not run.
10. **When something needs a structural change or one of the approvals in section 8, stop and ask.**

## 3. Repo map

```
flagless/
├── AGENTS.md                    this file
├── README.md                    how to run the project
├── docker-compose.yml           Postgres for the app (host port 5433)
├── docs/
│   ├── DESIGN.md                DESIGN GUIDE: palette, type, shape, components (frontend must follow)
│   └── FLAGSMITH_SETUP.md       how Flagsmith is run and connected (owned by the user)
├── test-page/index.html         plain HTML page for trying the snippet locally
├── backend/
│   ├── .env / .env.example      secrets and settings (never edit .env)
│   ├── tsconfig.json            server build (excludes src/snippet)
│   ├── tsconfig.snippet.json    snippet build (browser, ES2017, DOM)
│   ├── public/                  GENERATED: snippet.js is compiled here. Do not edit.
│   ├── dist/                    GENERATED: compiled server. Do not edit.
│   └── src/
│       ├── server.ts            starts DB + listens
│       ├── app.ts               Express setup: morgan, helmet, CORS, parsers, routes, Swagger
│       ├── config/              env.ts (all env vars), database.ts (Sequelize), swagger.ts
│       ├── routes/              URL → controller wiring + the Swagger doc blocks (includes release.routes.ts)
│       ├── controllers/         thin HTTP handlers (parse request, call a service, send response; includes release.controller.ts)
│       ├── services/            ALL business logic (includes release.service.ts)
│       ├── models/              Sequelize models, each with its own interfaces and associate() (includes release.model.ts)
│       ├── validators/          zod schemas (schemas.ts) and the input types inferred from them
│       ├── middleware/          auth.ts, error.ts, validate.ts
│       ├── utils/               errors.ts, instruction.ts, associations.ts
│       ├── types/               index.ts (shared types), express.ts (adds req.user / req.site)
│       └── snippet/snippet.ts   the browser snippet (source)
└── frontend/
    ├── .env / .env.example      BACKEND_URL, COOKIE_NAME
    ├── next.config.js           proxies /api/* to the backend (stays .js, Next 14 has no TS config)
    └── src/
        ├── middleware.ts        redirects to /login when there is no session cookie
        ├── app/
        │   ├── globals.css      design tokens (:root) and every shared class
        │   ├── layout.tsx       fonts, metadata
        │   ├── (auth)/login, (auth)/signup
        │   └── (app)/           signed-in area: layout.tsx, dashboard, sites/[id], sites/[id]/changes/[changeId]
        ├── components/          AuthForm, CopyBox, Logo, StatusPill, Switch, WinMeter
        └── lib/                 api.ts (fetch helper), format.ts (plain-language text), types.ts (API shapes)
```

## 4. Commands and verification

Run these from the folder shown. Check `package.json` for the exact script names in case they differ locally.

| Where       | Command                          | Purpose                                                                                |
| ----------- | -------------------------------- | -------------------------------------------------------------------------------------- |
| root        | `docker compose up -d`           | start Postgres                                                                         |
| `backend/`  | `npm install`                    | install                                                                                |
| `backend/`  | `npm run dev`                    | run the API (builds the snippet first)                                                 |
| `backend/`  | `npm run typecheck`              | strict type-check of server AND snippet                                                |
| `backend/`  | `npm run build:snippet`          | compile `snippet.ts` to `public/snippet.js` (required once, or `/snippet.js` is a 404) |
| `backend/`  | `npm run build` then `npm start` | compiled production run                                                                |
| `frontend/` | `npm install`, `npm run dev`     | run the dashboard on :3000                                                             |
| `frontend/` | `npx tsc --noEmit`               | strict type-check                                                                      |
| `frontend/` | `npm run build`                  | production build (catches errors dev mode hides)                                       |

### Before you finish, always

- [ ] Backend changed: `npm run typecheck` passes.
- [ ] Frontend changed: `npx tsc --noEmit` passes, and `npm run build` passes for anything beyond a text tweak.
- [ ] Snippet changed: it still compiles, and you tested it by hand on `test-page/index.html` (see section 5.7).
- [ ] You added or changed a route: its `@openapi` block exists and `/api/docs` lists it.
- [ ] You changed an env var: `config/env.ts` and `.env.example` both updated.
- [ ] You changed a response shape: backend types, zod schema, Swagger, `frontend/src/lib/types.ts` all match.
- [ ] No stray files: no `.js`, no backups, no console noise left behind, no `.env` in the diff.
- [ ] Your summary says what you changed, what you ran, and what you could not run.

## 5. Backend rules

### 5.1 Layering (never skip a layer)

```
route  →  controller  →  service  →  model
```

| Layer                         | Does                                                                                                                                      | Must NOT                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `routes/*.routes.ts`          | Map URL + method to a controller, attach `requireAuth` / `validate(schema)`, hold the `@openapi` doc block                                | contain logic                        |
| `controllers/*.controller.ts` | Read `req`, call one service, send `res.json(...)`. Wrapped in `asyncHandler`. Use `currentUser(req)` / `currentSite(req)` for the caller | query models, contain business rules |
| `services/*.service.ts`       | All business logic. Throw `AppError(status, message)` for expected failures                                                               | touch `req` / `res`                  |
| `models/*.ts`                 | Table definition, interfaces, associations                                                                                                | contain business logic               |
| `validators/schemas.ts`       | zod schemas and `z.infer` input types                                                                                                     |                                      |
| `config/env.ts`               | The only place that reads `process.env`                                                                                                   |                                      |

Responses are always JSON. Errors go through `middleware/error.ts` and look like `{ "error": { "message", "details" } }`.
Messages are plain English for end users (no stack traces, no internal names).

### 5.2 Adding or changing an endpoint (follow in order)

1. Add or extend a zod schema in `validators/schemas.ts` and export its inferred type.
2. Add the logic to the right `services/*.service.ts` file (typed parameters and return type).
3. Add a thin handler to the matching `controllers/*.controller.ts`, wrapped in `asyncHandler`.
4. Add the route in the matching `routes/*.routes.ts` with `validate(schema)` and, if private, `requireAuth`
   (`router.use(requireAuth)` is already set in `site.routes.ts` and `change.routes.ts`).
5. Add an `@openapi` JSDoc block above the route. **Every route must have one.** Copy an existing block.
6. If the frontend uses it, add or update the type in `frontend/src/lib/types.ts`.
7. Never create a new route file or folder unless the user asked for a new resource.

Do not change the `apis` glob in `config/swagger.ts`. It deliberately converts paths to forward slashes, because
backslashes (Windows) made Swagger show "No operations defined in spec".

### 5.3 Models

Every model file follows the same shape. Copy `models/site.ts` when you need a pattern.

- `interface XAttributes` (the full row, nullable columns typed `T | null`, includes `createdAt` / `updatedAt`).
- `interface XCreationAttribute extends Optional<XAttributes, 'id' | ...>` (list columns that have defaults or are nullable).
- `class X extends Model<XAttributes, XCreationAttribute> implements XAttributes` with `declare` fields,
  association fields typed `declare things?: NonAttribute<Thing[]>`, and `declare readonly createdAt/updatedAt`.
- `static associate(models: any)` **inside the model file**, defining that model's side of each relation
  (`hasMany` / `belongsTo`, with `foreignKey`, `as`, and `onDelete: 'CASCADE'` on `hasMany`).
- `X.init({...}, { sequelize, modelName, tableName, timestamps: true })`.
- `export { X }; export default X;` (both exports are intentional: services import both ways).

To add a model:

1. Create `models/<name>.ts` in the style above.
2. Add it to the `models` object in `utils/associations.ts`. **This is what makes its `associate()` run.**
3. Export it from `models/index.ts`.
4. Do not define associations anywhere except inside the model files.

Schema changes: tables are created and altered on start by `sequelize.sync({ alter: true })` (non-production). There are no
migrations. Adding a nullable column is fine. **Renaming, dropping or changing the type of a column, or removing a `CASCADE`, needs the
user's approval first**, because it can destroy data.

### 5.4 Auth and security (do not weaken)

- Dashboard auth is a JWT in an **httpOnly cookie** (`COOKIE_NAME`). Passwords are hashed with `bcryptjs` (12 rounds) in
  `auth.service.ts`. Never return `passwordHash`; use `publicUser()`.
- Edit mode uses a short-lived **edit token** (Bearer) scoped to one site (`requireEditToken`). Keep the expiry short.
  The token is refreshed on every page load and save, so an open editor stays alive while it is used, but a single
  session is capped in total by `EDIT_SESSION_MAX_HOURS`.
- `/api/public/*` accepts **any origin without cookies**. Never put anything private in those responses and never
  accept the session cookie there.
- The snippet sends request bodies as `text/plain` so browsers skip the CORS preflight. `express.json({ type: ['application/json', 'text/plain'] })`
  in `app.ts` must stay.
- Never log tokens, passwords or keys. Do not change cookie flags, CORS rules, helmet options or JWT settings unless asked.
- `src/types/express.ts` adds `req.user` and `req.site`. It is a normal `.ts` file imported by `middleware/auth.ts` on purpose
  (ts-node-dev ignores `.d.ts` files). Do not convert it back to `.d.ts` or remove the import.

### 5.5 Flagsmith

- **All Flagsmith calls live in `services/flagsmith.service.ts`.** Do not call Flagsmith from anywhere else, and never
  from the frontend or the snippet. The admin key must never leave the backend.
- Each change maps to one Flagsmith feature named `fl_<siteKey>_<shortId>` (see `utils/instruction.ts`). Tests are
  multivariate flags. The flag value carries the instruction as JSON.
- A change with an audience also gets a **segment** (and a segment override for plain audience changes); a test gets an
  **experiment** so Flagsmith counts exposures, goals and results. Ids are stored in `flagsmithSegmentId` /
  `flagsmithExperimentId`. `results.service.ts` reads the experiment; while it has no numbers the dashboard waits.
  See `docs/FLAGSMITH_SETUP.md` step 10.
- Flagsmith is required. `config/env.ts` fails at startup without its values, and `engine.service.ts` always asks
  Flagsmith what each visitor sees. Do not reintroduce a local engine.
- If a Flagsmith call fails, the change is **still saved** with `syncError` set. Do not turn that into a hard failure.

### 5.6 The public API the snippet depends on

| Endpoint                        | Used by                  | Notes                                                             |
| ------------------------------- | ------------------------ | ----------------------------------------------------------------- |
| `POST /api/public/evaluate`     | snippet, every page load | marks the site "connected", returns instructions for this visitor |
| `POST /api/public/events`       | snippet                  | exposures and goals, de-duplicated per visitor                    |
| `GET /api/public/edit/session`  | snippet edit mode        | validates the edit token                                          |
| `POST /api/public/edit/changes` | snippet edit mode        | saves a change made in the editor                                 |
| `GET /snippet.js`               | every customer site      | served from `backend/public/snippet.js`                           |

Changing the shape of any of these means changing `snippet.ts` and `types/index.ts` together. Treat the snippet as
already deployed on other people's websites: **do not break the response shape for old snippets** without telling the user.

### 5.7 The snippet (`backend/src/snippet/snippet.ts`)

It runs on other people's websites, so it is the riskiest file in the repo.

- Browser code: no imports, no dependencies, no frameworks, nothing that needs a bundler. Target ES2017 + DOM.
- It stays one self-contained script wrapped in an IIFE. Keep it small.
- It must **never throw on the host page**. Wrap risky calls in try/catch and fail quietly.
- It must never store anything on the customer's site. Browser storage is only for the visitor id and a small cache.
- Two modes: visitor mode (applies changes) and edit mode (the click-to-pick toolbar, only with a valid `?flagless_edit=` token).
- The editor panel has its own inline CSS using the same colours as the design tokens. If the tokens change, update it too.
- Do not hand-edit `backend/public/snippet.js`. Edit the `.ts`, then run `npm run build:snippet`.
- Test by hand: serve `test-page/index.html` (`python3 -m http.server 5500` inside `test-page/`), paste the real site key, then check visitor mode and edit mode.

### 5.8 Environment variables

`config/env.ts` is the single source. Required: `DATABASE_URL`, `JWT_SECRET`, `EDIT_TOKEN_SECRET`, `FLAGSMITH_API_URL`,
`FLAGSMITH_ADMIN_TOKEN`, `FLAGSMITH_PROJECT_ID`, `FLAGSMITH_ENVIRONMENT_KEY`. When you add a variable: read it in `env.ts`
with a sensible default or `required()`, add it to `.env.example` with an empty value, and mention it in the README table.

## 6. Frontend rules

### 6.1 Stack and structure

- Next.js 14 **App Router**, React 18, TypeScript strict. Plain CSS in `src/app/globals.css`. No Tailwind, no CSS-in-JS, no UI kit.
- Route groups: `(auth)` for login and signup, `(app)` for the signed-in area (its `layout.tsx` checks `/auth/me` and shows the top bar).
- Pages that use hooks or browser APIs start with `'use client'`.
- Imports use the `@/` alias for `src/`.
- **All API calls go through `lib/api.ts`** (`api<T>(path, { method, body })`). It calls relative `/api/...` and Next proxies that to the
  backend (`next.config.js` rewrites). Never hardcode the backend URL, never call `fetch` for the API directly, and never read the
  session cookie in client code (it is httpOnly).
- Show errors with `errorMessage(err)` from `lib/api.ts`. Do not read `err.message` on an `unknown`.
- API response types live in `lib/types.ts` and mirror `backend/src/types/index.ts`. Keep them in sync.
- `middleware.ts` guards `/dashboard` and `/sites`. Do not remove or widen it.
- Plain-language strings are built in `lib/format.ts` (`describeWhat`, `describeWho`, `statusLabel`, `verdictCopy`). Reuse them.

### 6.2 Design guide (MANDATORY for any UI work)

**Before you add or change any UI, read these two files:**

1. `docs/DESIGN.md`: the design guide (idea, rules, colour, type, shape, components).
2. `frontend/src/app/globals.css`: the design tokens (`:root`) and every shared class already available.

If you cannot open them, stop and ask. Do not guess the design.

**The idea in one line:** Flagless is a control room for people who don't code, and the **on/off switch** is its signature. The logo,
the status pills, the Live/Paused control and the **win meter** (a toggle track whose knob leans toward the winning version) all
use it. Everything else stays flat and quiet so the switch is what stands out.

**Tokens (use the CSS variables, never raw hex in components):**

| Variable                                             | Hex                               | Use                                                         |
| ---------------------------------------------------- | --------------------------------- | ----------------------------------------------------------- |
| `--fog`                                              | `#EAEFF0`                         | page background                                             |
| `--paper`                                            | `#FBFCFC`                         | panels, top bar                                             |
| `--ink` / `--ink-2` / `--ink-3`                      | `#1E2B33` / `#4B5C66` / `#7B8A93` | text, secondary text, hints                                 |
| `--line`                                             | `#D5DDE0`                         | borders                                                     |
| `--lagoon` / `--lagoon-dark` / `--lagoon-tint`       | `#0B7A75` / `#085F5B` / `#D9EEEC` | primary actions, the "on" state                             |
| `--marigold` / `--marigold-dark` / `--marigold-tint` | `#F2B632` / `#E0A21F` / `#FCEFCB` | switch knob, rollout button, new-version side, soft warning |
| `--good` / `--bad` / `--bad-tint`                    | `#2F9E62` / `#C8453B` / `#F8E1DE` | success, errors, destructive                                |

**Type:** headings use `--font-display` (Bricolage Grotesque), body uses `--font-body` (Instrument Sans). Both load from Google Fonts in `layout.tsx` with system fallbacks.
**Shape:** radius 8px for inputs and buttons, 12px for panels, full pill for switches and status. Borders are 1px `--line`.

**Do:**

- Reuse the existing classes. Inventory: `btn` (`btn-primary`, `btn-gold`, `btn-line`, `btn-quiet`, `btn-bad`, `btn-sm`, `btn-block`), `field`, `label`, `hint`, `grid-2`,
  `alert` (`alert-bad`, `alert-warn`), `panel`, `rows` + `row-item` / `row-title` / `row-sub` / `row-meta`, `empty`, `pill`, `switch`, `steps` + `step`, `codebox`,
  `facts`, `meter`, `arms` + `arm`, `page`, `page-head`, `crumbs`, `section`, `spinner`, `divider`, `muted`, `small`.
- Reuse the components: `StatusPill`, `Switch`, `WinMeter`, `CopyBox`, `Logo`, `AuthForm`.
- Keep layouts left-aligned. Use **rows and thin borders**, not grids of identical cards.
- If you need a new style, add it to `globals.css` using the existing variables, and name it in the same flat style (`.thing-part`).
- Keep motion only where it carries meaning (for example the win-meter knob moving as evidence changes).
- Keep it accessible: real `<button>` and `<a>` elements, labels tied to inputs (`htmlFor`), `aria-*` where the existing components use them, visible focus, sensible contrast.
- Keep it responsive. The existing `@media (max-width: 820px)` block shows the pattern.

**Do not:**

- Add colours, fonts, shadows, gradients, glows or icon libraries that are not in the guide.
- Use purple. Do not use black or near-black as a background.
- Add Tailwind, component libraries, animation libraries or a state library.
- Hardcode hex values in `.tsx` files, or use inline styles beyond one-off spacing that the classes do not cover.
- Replace the switch motif with something generic.

**Words the user sees.** The audience does not code. Never show developer words in the UI:

| Don't say                 | Say                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| flag, experiment          | test, or change                                                                                                         |
| variant                   | version                                                                                                                 |
| split, traffic allocation | who sees what                                                                                                           |
| goal event                | what counts as a win                                                                                                    |
| win probability           | "X% sure"                                                                                                               |
| CSS selector              | never shown (one exception: the "Add a change by typing instead of clicking" form on the site page, which asks for one) |
| segment, trait            | specific visitors                                                                                                       |

Status words are **Live**, **Paused**, and **Finished**. Use plain, friendly sentences. No jargon, no exclamation marks, no emoji.

### 6.3 Adding a page or component

1. New screens go under `src/app/(app)/...` (signed in) or `src/app/(auth)/...`. Follow an existing page for structure (`dashboard/page.tsx` is the simplest).
2. New shared pieces go in `src/components/` as a typed function component with an explicit props interface.
3. Fetch with `api<T>()`, type `T` in `lib/types.ts`, handle loading (use `.spinner`), empty (use `.empty`) and error (use `.alert-bad`) states.
4. Do not add new top-level folders under `src/`.

## 7. Protected and generated files

| Path                                                     | Rule                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `backend/.env`, `frontend/.env`                          | Never read, print or edit. Only `.env.example` may change.                       |
| `backend/public/`, `backend/dist/`, `frontend/.next/`    | Generated. Never edit. They are git-ignored.                                     |
| `package-lock.json`                                      | Only changes through `npm install`. Never hand-edit.                             |
| `tsconfig*.json`, `next.config.js`, `docker-compose.yml` | Do not change without asking.                                                    |
| `docs/FLAGSMITH_SETUP.md`                                | Owned by the user. Do not rewrite.                                               |
| `docs/DESIGN.md`                                         | Source of truth for the UI. Change it only if the user asks for a design change. |
| `backend/src/config/swagger.ts` (`apis` glob)            | Do not change the forward-slash glob.                                            |
| `backend/src/types/express.ts`                           | Keep as `.ts` and keep its import in `middleware/auth.ts`.                       |

## 8. Fine to do, versus ask first

**Fine without asking:** fix a bug in place; add an endpoint, model column (nullable), component or page following sections 5.2, 5.3 and 6.3;
improve copy to match the word rules; add types; fix a type error properly; add a missing `@openapi` block.

**Ask first:**

- a new dependency, or upgrading a major version
- a new file or folder that this document does not already describe
- renaming or removing a route, a response field, an env var or a column
- dropping or changing a column type, removing a `CASCADE`, or anything that could lose data
- anything in auth, cookies, CORS, tokens, hashing or the public API
- changing the Flagsmith request shapes, or moving result calculation to Flagsmith
- changing `tsconfig*`, `next.config.js`, build or dev scripts
- changing the design guide or the palette

## 9. Known limits (do not "fix" these silently)

- The **Flagsmith Admin API calls are untested** against a live instance. Failures show as a sync error on the change.
  Report problems; do not paper over them.
- **Results are counted by Flagsmith Experimentation** when a test is linked to an experiment
  (`flagsmithExperimentId`). `results.service.ts` reads the experiment's numbers; if it cannot (not linked, still
  starting, or an error) the dashboard keeps waiting. There is no local count. Flagsmith Experimentation is Beta.
- **Audiences are matched by Flagsmith segments** (`flagsmithSegmentId`); `engine.service.ts` lets the flag's on/off
  decide. An audience change without its segment is skipped rather than served to everyone. Flagsmith `EQUAL` is
  case-sensitive for language.
- **One element, one change in the editor.** Saving from the in-page editor on an element that already has a
  running change updates that change and removes older running duplicates for that element. A test that is still
  running is left alone (it has results) and the editor refuses with a plain message; a finished test is history and
  is never touched, so changing that element afterwards adds a new change next to it. Two changes added from the
  dashboard can still target the same element; the newest one applied wins.
- **The editor shows the live page.** While editing, the snippet applies the site's live changes (without recording
  exposures), so reloading the edit link still shows what visitors see. Applied without a snapshot, so cancelling
  never undoes a change that is really live.
- **Next.js / single-page sites:** the snippet runs once per full page load and does not re-apply on client-side route changes.
- The snippet was verified in a simulated browser, not yet on real Webflow or Framer sites.
- Not built yet: rate limiting on public routes, email verification, password reset, database migrations.

## 10. Code style

- TypeScript strict, 2-space indent, single quotes, semicolons, trailing commas where the surrounding code has them. Match the file you are in.
- Comments explain _why_, in plain English, and stay short. Do not delete existing ones that are still true.
- Prefer early returns and small functions. Name things by what they are for the user's domain (site, change, test, visitor).
- Use forward slashes in glob patterns and prefer cross-platform scripts (`cross-env`). Developers on this project may be on Windows.
- Commit-sized work: one concern per change. Describe it in a short summary (what changed, why, what you ran).
