# Flagsmith setup guide

This is the part you do yourself. Flagsmith must run **self-hosted** for Track 3. By the end you will have
Flagsmith running on your machine, the four required values the backend needs in `backend/.env`, and a change
created in Flagless showing up as a flag inside Flagsmith.

> **Honest note.** I wrote the Flagsmith calls from Flagsmith's public API docs, but I could not run a live
> Flagsmith instance while building this. Everything else in the app was tested end to end (see README).
> Step 7 shows you how to check the exact API shapes on _your_ version, and step 9 tells you which file to
> adjust if one differs. Doc URLs below can move, so search the Flagsmith docs if a link 404s.

---

## 1. What the app does with Flagsmith

| In Flagless                                                                  | In Flagsmith                                                                                                                                                             |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A change (hide, show, text, color, banner) for everyone                      | One **standard flag** named `fl_<sitekey>_<id>`. Its value holds the instruction as JSON, e.g. `{"variant":"B","action":"text","target":"#hero","value":"Try it free"}`. |
| A change for a **chosen audience**                                           | The flag's base state stays **off**. A **segment** holds the audience, and a **segment override** switches the flag on only for visitors in it.                          |
| An A/B test                                                                  | One **multivariate flag**. Control value = `{"variant":"A"}`. One option = the new version (key `variant_b`). Option percentage = the split slider. A **test** also gets an **experiment** so Flagsmith counts it. |
| Pause                                                                        | The flag is switched **off** (and the test's experiment rollout is disabled)                                                                                             |
| Roll out winner                                                              | New version: control value becomes the new instruction, option percentage goes to 0, flag stays on. Original: flag switched off. The experiment is marked **completed**.  |
| A visitor loads the page                                                     | Backend calls Flagsmith's identity endpoint with a visitor id and traits (device, new/returning, language) and applies the answer. When the change has a segment, Flagsmith's answer decides who matches. |
| Exposures, goals and "how sure"                                              | Sent to Flagsmith as **events** and read back from the test's **experiment**. While there are no numbers, the dashboard waits and says it is getting results from Flagsmith. |

The browser **never talks to Flagsmith directly**. The snippet talks to the Flagless backend, and the backend
talks to Flagsmith. That means Flagsmith does not need a public URL, and there are no CORS problems.

Two keys are involved, and they are different:

- **Organisation API key**: private, admin power, only ever in `backend/.env`. Creates flags.
- **Client-side Environment Key**: used to ask "what should this visitor see?". Also in `backend/.env`.

## 2. Prerequisites

- Docker Desktop (or Docker Engine + Compose v2), running.
- About 4 GB of free RAM and port **8000** free.
- Flagless's own Postgres uses host port **5433** on purpose, so it does not clash with the Postgres Flagsmith starts.

## 3. Start Flagsmith

In a separate folder (not inside this project):

```bash
mkdir flagsmith-local && cd flagsmith-local
curl -o docker-compose.yml https://raw.githubusercontent.com/Flagsmith/flagsmith/main/docker/docker-compose.yml
docker compose -f docker-compose.yml up
```

Wait until the logs settle (first start runs migrations and can take a couple of minutes), then open
**http://localhost:8000**.

If the `curl` fails, clone the repo instead and use its compose file:

```bash
git clone https://github.com/Flagsmith/flagsmith.git
cd flagsmith/docker
docker compose -f docker-compose.yml up
```

The official self-hosting page is the source of truth if these commands have changed: search the Flagsmith docs
for "Docker" under Deployment / Hosting.

**Stopping and restarting:** `Ctrl+C`, then `docker compose -f docker-compose.yml down` (add `-v` only if you want to wipe all data).

## 4. First-time setup in the Flagsmith dashboard

1. Open http://localhost:8000 and **sign up**. The first account becomes the admin.
2. Create an **Organisation** (any name).
3. Create a **Project** (for example "Flagless"). Open it and look at the browser address bar:
   the number in the URL (`/project/<number>/...`) is your **Project ID**.
4. Open the project's **Development** environment (created by default).
   Go to that environment's **Settings** and find the **Client-side Environment Key**
   (newer versions may show it under _SDK Keys_). It looks like a short string, not a UUID.
   This is your **Environment Key**.
5. Create an organisation API key: **Organisation Settings → API Keys → Create API Key**.
   Give it a name, create it, and **copy it immediately**. It is only shown once.

## 5. Fill in `backend/.env`

| Variable                      | Value                                                                 |
| ----------------------------- | --------------------------------------------------------------------- |
| `FLAGSMITH_API_URL`           | `http://localhost:8000` (no trailing slash)                           |
| `FLAGSMITH_ADMIN_TOKEN`       | the organisation API key from step 4.5                                |
| `FLAGSMITH_ADMIN_AUTH_SCHEME` | `Api-Key` (use `Token` only if you use a personal user token instead) |
| `FLAGSMITH_PROJECT_ID`        | the number from step 4.3                                              |
| `FLAGSMITH_ENVIRONMENT_KEY`   | the client-side environment key from step 4.4                         |

The backend will not start without the four key/id values; `FLAGSMITH_ADMIN_AUTH_SCHEME` defaults to `Api-Key`.

## 6. Check the keys with curl (before starting the backend)

```bash
# 1. The admin key works and the project id is right
curl -s -H "Authorization: Api-Key YOUR_ORG_API_KEY" http://localhost:8000/api/v1/projects/

# 2. You can read features in that project
curl -s -H "Authorization: Api-Key YOUR_ORG_API_KEY" http://localhost:8000/api/v1/projects/YOUR_PROJECT_ID/features/

# 3. The environment key works for visitor lookups

# Linux / macOS (Bash / Zsh)
curl -s -X POST "http://localhost:8000/api/v1/identities/" \
  -H "X-Environment-Key: YOUR_ENVIRONMENT_KEY" \
  -H "Content-Type: application/json" \
  -d '{"identifier":"test-visitor","traits":[{"trait_key":"device","trait_value":"mobile"}]}'

# Windows Command Prompt (CMD) - use as a single line
curl -s -X POST "http://localhost:8000/api/v1/identities/" -H "X-Environment-Key: YOUR_ENVIRONMENT_KEY" -H "Content-Type: application/json" -d "{\"identifier\":\"test-visitor\",\"traits\":[{\"trait_key\":\"device\",\"trait_value\":\"mobile\"}]}"

# Windows PowerShell
curl.exe -s -X POST "http://localhost:8000/api/v1/identities/" `
  -H "X-Environment-Key: YOUR_ENVIRONMENT_KEY" `
  -H "Content-Type: application/json" `
  -d '{"identifier":"test-visitor","traits":[{"trait_key":"device","trait_value":"mobile"}]}'
```

Expected: 1 lists your project (and its id), 2 returns a JSON list (empty is fine), 3 returns `{"flags": [...], ...}`.

| Result                  | Meaning                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `401` / `403` on 1 or 2 | Wrong key, or wrong scheme. Try `Authorization: Token ...` if you used a user token. |
| `404` on 2              | Wrong project id.                                                                    |
| `401` on 3              | Wrong environment key, or you pasted the organisation key by mistake.                |

## 7. Compare the API shapes with your version

Open **http://localhost:8000/api/v1/docs/** (the Swagger page; the path can differ by version). Compare it with
what `backend/src/services/flagsmith.service.ts` sends:

| Step in the app                           | Request                                                                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Create flag                               | `POST /api/v1/projects/{project}/features/` with `name, description, type (STANDARD or MULTIVARIATE), initial_value, default_enabled`     |
| Add the "new version" option (tests)      | `POST /api/v1/projects/{project}/features/{feature}/mv-options/` with `type, string_value, default_percentage_allocation, key`            |
| Create/update the audience segment        | `POST /api/v1/projects/{project}/segments/` (update with `PATCH .../segments/{id}/`) with `name, description, rules: [{type: "ALL", conditions: [{operator: "EQUAL", property, value}]}]` |
| Gate a change to its segment              | `POST /api/v1/environments/{environment_key}/features/{feature}/create-segment-override/` with `enabled, feature_state_value, feature_segment: {segment}` |
| Create the goal metric (tests)            | `POST /api/v1/environments/{environment_key}/experiment-metrics/` with `name, aggregation: "occurrence", direction: "up", definition: {version: 1, event: "flagless_goal"}` |
| Create and start the experiment (tests)   | `POST /api/v1/environments/{environment_key}/experiments/` with `feature, name, hypothesis, metrics, experiment_rollout`; then `POST .../experiments/{id}/start/` |
| Send exposure / goal events (tests)       | `POST /api/v1/events/` with header `X-Environment-Key` and body `{events: [{event, feature_name?, identifier, value, timestamp}]}`       |
| Read a test's results                     | `GET /api/v1/environments/{environment_key}/experiments/{id}/results/` (ask for a refresh with `POST .../results/refresh/`)             |
| Find the flag's state in your environment | `GET /api/v1/environments/{environment_key}/featurestates/?feature={feature}`                                                             |
| Switch on/off, set value, set split       | `PATCH /api/v1/environments/{environment_key}/featurestates/{id}/` with `enabled, feature_state_value, multivariate_feature_state_values` |
| Delete                                    | `DELETE /api/v1/projects/{project}/features/{feature}/` and `DELETE /api/v1/projects/{project}/segments/{id}/`                            |
| Visitor lookup                            | `POST /api/v1/identities/` with header `X-Environment-Key`                                                                                |

## 8. Start the backend and test

1. Restart the backend now that `backend/.env` has the values from step 5.
   The startup log should say `Flagsmith      ENABLED (http://localhost:8000)`.
2. Using the dashboard (or the sample page in `test-page/`), create a change or a test.
3. In Flagsmith, open your project → **Features**. You should see a feature named like `fl_3f9a1c2b7d_ab12cd34`.
   - A normal change for everyone: a standard flag, **on**, value is JSON.
   - A change for a chosen audience: a **segment** appears under the project's **Segments**, and the flag's base state
     is **off** with a segment override that switches it on.
   - A test: a multivariate flag with one option (`variant_b`) and its percentage, plus an **Experiment** under the
     project's **Experiments**.
4. In Flagless, **Pause** the change. The flag should switch **off** in Flagsmith (and the experiment is paused).
   Resume turns it back on.
5. Load the sample page. Resize the window to test audiences.
   The backend log (morgan) shows each `POST /api/public/evaluate`, and the response says `"engine": "flagsmith"`.
6. Open the change's page in Flagless. Under **Results**, the source line says **Counted by Flagsmith**. While
   Flagsmith has no numbers yet, the page waits with a spinner instead of showing a different count.
7. Delete the change in Flagless. The feature (and its segment) disappears from Flagsmith.

If a change cannot be pushed, it is still saved. Its page shows a yellow "could not reach Flagsmith" notice with the
exact error and a **Try again** button (it calls `POST /api/changes/{id}/resync`).

## 9. If something does not match your Flagsmith version

All Flagsmith code is in one file: `backend/src/services/flagsmith.service.ts`.

| Symptom                                 | Likely cause and fix                                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| "failed (400)" creating a flag          | Check the field names on the Swagger page. Some versions want `initial_value` as a string (we send a string), others differ.                       |
| "failed (400)" on the PATCH             | The shape of `feature_state_value` or `multivariate_feature_state_values` differs. Do the PATCH by hand in Swagger once and copy the working body. |
| "returned no feature state"             | The environment key is wrong, or the environment is not the one the flag was created in.                                                           |
| Test always shows the original          | The option percentage is 0 or the PATCH did not apply. Open the flag in Flagsmith and check the option percentage for your environment.            |
| `engine: "flagsmith-error"` in evaluate | Backend could not reach Flagsmith (container stopped?) or the environment key is wrong. See the backend log.                                       |
| Visitors never get the new version      | Check `FLAGSMITH_ENVIRONMENT_KEY` is the same environment the flags were switched on in.                                                           |
| "failed (400)" on a segment or experiment | Field names differ on your version. Check the Swagger page, create it by hand once, and copy the working body.                                     |
| Results page keeps waiting              | The test is not linked to an experiment yet, Flagsmith is still starting, or the read failed. The backend log says which; it retries on the next view. |
| An experiment shows no numbers yet      | Flagsmith needs enough identities and conversions before it reports anything. Until then Flagless keeps waiting; it does not count locally.        |

If you change request shapes, keep the function signatures and return types (`syncChange`, `syncSegment`, `syncExperiment`, `removeChange`, `getExperimentResults`, `sendExperimentEvents`, `getIdentityFlags`) and nothing else needs to change. TypeScript will tell you if something no longer lines up (`npm run typecheck`).

## 10. Experimentation and segments

Flagless now leans on Flagsmith for the experimentation work itself, not just the split.

**What the app does, once Flagsmith is configured:**

1. **Results from Flagsmith.** When a test is created, the backend creates a goal metric
   (`experiment-metrics/`, event `flagless_goal`) and an **experiment** for the test's feature, then starts it.
   Exposures and goals are forwarded from `backend/src/services/event.service.ts` to `POST /api/v1/events/`, and
   `results.service.ts` reads the numbers back from the experiment's `results/` endpoint.
2. **Audiences from Flagsmith.** A change that targets chosen visitors gets a **segment**; a plain audience change is
   served by a **segment override**, and a test's experiment rollout is limited to the segment. In
   `engine.service.ts`, Flagsmith's answer decides who matches.
3. **No local fallback.** If the test is not connected to Flagsmith yet, the read fails, or there are no numbers, the
   change page keeps waiting under **Results** and says it is getting results from Flagsmith.

**Storage.** Self-hosted Experimentation writes to a warehouse. This app assumes the **Flagsmith database** warehouse
(Environment Settings → the "Flagsmith database" option), so no ClickHouse or Kafka is needed. If you pick a different
warehouse, the API calls are unchanged but results appear only once that warehouse is running.

**Honest limits.** Flagsmith Experimentation is **Beta**, and the experiment and segment calls were written from
Flagsmith's source and docs but **not run against a live instance**. They fail soft: the change is still saved with a
sync error, and the Results page keeps waiting for Flagsmith. Flagsmith also needs enough identities and conversions
before it reports numbers, and its `EQUAL` matching is case-sensitive for language.

Ask in the Flagsmith Discord if the self-hosted path is unclear.

## 11. Showing it on a real Webflow or Framer site

A real site is served over **https**, and browsers block an https page from loading an http script. So the
**Flagless backend** (not Flagsmith) needs a public https URL.

Quick option with a Cloudflare tunnel (no account needed):

```powershell
# Install once on Windows
winget install --id Cloudflare.cloudflared

# Close and reopen the terminal, then check the install
cloudflared --version

# Expose the backend on a public https URL (keep this terminal open)
cloudflared tunnel --url http://localhost:4000
```

Use Cloudflare rather than a free ngrok domain: ngrok's browser warning page blocks the snippet's cross-origin
requests to the backend.

Copy the https URL it prints, then in `backend/.env`:

```
PUBLIC_API_URL=https://your-tunnel-url
```

Restart the backend. The install line in the dashboard now shows that address. Paste it into the site's custom code
and publish. Keep the dashboard on `http://localhost:3000`, since only you use it.
Free tunnel URLs usually change every time you restart them, which means you would have to update the pasted line.
For the final demo, put the backend on a host with a stable address.

Flagsmith can stay on localhost the whole time.

## 12. Your research spikes mapped to this app

| Spike                                                                              | How to test it with Flagless                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Does the snippet run in Webflow/Framer custom code, and does the plan allow it? | Paste the install line there, publish, open the site. The dashboard turns "Connected".                                                                        |
| 2. Can the API create flag, goal and split?                                        | Steps 7 and 8. The API creates the flag, the split, the goal metric and the experiment. See step 10.                                                          |
| 3. What does self-hosted Experimentation need?                                     | Step 10. The app assumes the **Flagsmith database** warehouse, so no ClickHouse or Kafka.                                                                      |
| 4. How is a goal event sent and read?                                              | Snippet → `/api/public/events` → forwarded to `POST /api/v1/events/` → read from the experiment's `results/` endpoint. See step 10.                           |
| 5. Is element selection stable on Framer/Webflow?                                  | Create a change in edit mode, republish the site, check the change still applies.                                                                             |
| 6. Can the API create segments and overrides?                                      | Yes. A change for chosen visitors becomes a **segment** (and a segment override); a test's rollout is limited to it. See step 10.                              |
| 7. Can traits be sent per visitor?                                                 | Yes: `getIdentityFlags()` sends them. Step 6 curl 3 shows it working.                                                                                         |
| 8. Public key safety and hosting                                                   | Step 11. The browser never sees either Flagsmith key.                                                                                                         |

## Reminders

- Star the Flagsmith repo on GitHub (it enters you in the AirPods draw).
- Ask in the Discord whether work built before November 26 is allowed.
- Submission deadline: November 29, 8 PM IST (3:30 PM in Lagos).
