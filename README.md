# NouriPilot

**Your personal guide to smarter nutrition and fitness.**

NouriPilot is an AI-powered nutrition and fitness companion. It tracks meals and macros against goals you set, logs body measurements, searches USDA FoodData Central and Open Food Facts for foods, and will turn meal descriptions into editable drafts, answer questions grounded in your own data, draft workout plans, and explain weekly trends.

This repository is the engineering foundation: a working monorepo with a React web app, a Hono application API, and a Python AI service built with FastAPI and LangChain. It has explicit contracts between every boundary, a versioned database schema, and automated verification. Meal logging, food search, goals and body metrics are built on it; the rest land in later pull requests.

## Status

| Area        | Implemented now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Planned                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Web         | App shell (a sidebar, opened from a menu button on narrow screens) with per-route page titles, routing, server-state management (feature query factories, retry policy), live API connection status, security headers, email sign-up and sign-in with Supabase Auth, a protected settings page, an overview with day and week nutrition against daily goals you set (calories, protein, carbs and fat, each optional), a food diary with per-food edit and delete, food search in the meal dialog's Food field over USDA FoodData Central and Open Food Facts (a packaged product with its brand and front photo, any other food with a photo or its category's icon; a pick fills the food's nutrients, which scale with the quantity), day navigation with a week strip, day totals that count unknown values instead of adding them as 0, a Body metrics page (one check-in a day of weight, height, body fat and bust, waist and hip girths; a weight chart against a goal weight; each measurement's latest value), the selected day's weight on the overview, carried forward from the last weigh-in, and a demo mode at `?demo=true` | Profile settings, custom foods, AI assistant, workouts, insights, water and steps tracking |
| API         | Health, OpenAPI 3.1 + Scalar docs, validated configuration, error envelope with request IDs, structured JSON access log, 1 MiB body limit, CORS, typed AI-service client, Supabase access-token verification (JWKS) for `GET /api/v1/me` and the meal, goal and body measurement routes, meal CRUD (`/api/v1/meals`, the whole item list per write) with day totals, per-user authorization and optimistic concurrency (409 on a stale edit), goals (`GET` and `PUT /api/v1/goals`, every goal replaced at once), body measurements (`GET /api/v1/body-measurements`, newest first; `PUT` and `DELETE /api/v1/body-measurements/{date}`, one check-in per day), food search over USDA FoodData Central and Open Food Facts (`GET /api/v1/foods/search`, signed in; each provider is set up on the server, and one that fails leaves the other's foods)                                                                                                                                                                                                                                                                                      | Profile settings, the custom-catalog adapter, catalog provenance, AI routes                |
| AI service  | Health, service-token-protected status (with two-token rotation), refusal of API-owned credentials, request IDs, model factory (OpenAI Responses API via LangChain), meal-draft schema, deterministic contract export, optional LangSmith tracing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Meal parsing, nutrition assistant with allowlisted tools, workout drafts, weekly insights  |
| Database    | Drizzle schema for `user_profiles` (with the user's goals), `foods`, `meals`, `meal_items` and `body_measurements` in a private `app` schema, with RLS, revoked Data API grants and committed migrations; meal, goal and body measurement queries in Hono; integration tests on a disposable Supabase Postgres                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Food search queries, chat and workout tables                                               |
| Nutrition   | Normalized food model, provider interface, unit and basis normalization with fixture tests, the USDA and Open Food Facts search-hit mappings (USDA per 100 g, Open Food Facts per 100 g or 100 ml; unknown and negative values are null)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | The custom catalog adapter                                                                 |
| Engineering | Guard tests that enforce the architecture rules, Conventional Commits and pre-push hooks, CI jobs `check` / `integration` / `e2e` / `secrets`, SHA-pinned actions, Renovate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Coverage gates (deliberately not adopted), deploy workflow                                 |

The web app keeps real data and the demo apart:

- **Real:** sign-in, meal logging, food search (USDA needs `USDA_API_KEY` on the API, Open Food Facts needs `OPEN_FOOD_FACTS_CONTACT`), day totals, the week view built from your own meals, daily goals and a weight goal, and body measurements.
- **Demo only (`?demo=true`):** water, steps and activity, food search over saved USDA and Open Food Facts results, and the in-memory store for meals, goals and check-ins, so demo changes stay in the browser tab. In an account, water, steps and activity read as planned.
- **Deferred:** the AI assistant, workouts and insights (marked "Soon"), and profile settings.

No endpoint returns fabricated AI output. The model factory exists, but nothing calls a model until the meal-parsing feature lands.

## Stack

- **Web:** React 19, Vite 8, TanStack Router and Query, Mantine 9 with its default theme, Mantine Charts (on Recharts), deployed on Vercel.
- **API:** Bun 1.4, Hono, Zod 4 with `@hono/zod-openapi`, Scalar, Drizzle ORM with PostgreSQL (Supabase).
- **AI:** Python 3.14, FastAPI, LangChain (`langchain-openai` on the Responses API), Pydantic v2, pydantic-settings, uv.
- **Tooling:** Bun workspaces, Turborepo, Justfile, Biome, TypeScript 6 (strict), Ruff, mypy (strict), Vitest, pytest, Playwright, GitHub Actions.

## Workspace

```
apps/
  web/              React app (Vite, TanStack Router + Query, Mantine)
services/
  api/              Hono public API on Bun
  ai/               FastAPI + LangChain internal service (uv, src layout)
packages/
  contracts/        Browser-safe Zod schemas, DTO types and enums shared by web and API
  db/               Server-only Drizzle schema, client factory and migrations
  nutrition/        Normalized food model, provider interface, normalization, provider mappings
contracts/
  ai.openapi.json   Exported internal API contract of services/ai (generated)
e2e/                Cross-app checks: smoke.ts (running processes), browser/ (Playwright)
scripts/            Workflow scripts (env setup, local-database guard)
supabase/           Local Supabase stack configuration
```

`apps/` holds user-facing clients and `services/` holds backend deployables.

```mermaid
flowchart LR
  W[apps/web] -->|public API + Zod contracts| A[services/api]
  W -->|sign-in only| S[Supabase Auth]
  A -->|service token + generated types| P[services/ai]
  A -->|Drizzle| D[(Postgres / Supabase)]
  A -->|food search, server key| U[(USDA FDC)]
  A -->|food search, contact in User-Agent| F[(Open Food Facts)]
  W -.->|product photos, no referrer| F
  P -.->|Responses API, when a workflow runs| O[(OpenAI)]
```

The browser talks to Supabase Auth only to sign in and loads product photos from Open Food Facts; everything else goes to Hono, which verifies the access token and owns authorization, business rules and persistence. The Python service owns models and prompts and never touches the database.

## Quickstart

Prerequisites: Bun 1.4.4, Node.js 26, uv 0.12.19 or newer, just 1.27+, and Docker (only for the database, integration tests and container builds).

```sh
just setup   # install locked dependencies, create .env files and a local service token
just dev     # web http://localhost:3000 · API http://localhost:4000 · AI http://127.0.0.1:8000
just smoke   # in another terminal: probe all three and authenticated API-to-AI connectivity
```

Open http://localhost:3000; the System status card should show **Connected**. API docs: http://localhost:4000/api/v1/docs.

The demo at http://localhost:3000/overview?demo=true needs no account: it shows sample data and keeps changes in the browser tab. Your own meals, goals and body measurements need the local database and sign-in: `just db-start`, `just db-migrate`, then sign up at http://localhost:3000/sign-in.

No OpenAI, USDA or Supabase account is required to run, test or build the foundation.

## Commands

| Command                                       | Purpose                                                                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `just setup`                                  | Install Bun and uv dependencies from the lockfiles; prepare `.env` files without overwriting values                                   |
| `just dev` / `dev-web` / `dev-api` / `dev-ai` | Run everything, or one application, with reload                                                                                       |
| `just lint` / `just format`                   | Biome and Ruff checks / formatting                                                                                                    |
| `just typecheck`                              | `tsc` and `mypy --strict`                                                                                                             |
| `just test`                                   | Vitest and pytest unit tests (no live providers)                                                                                      |
| `just test-integration`                       | Migrations and the meal, goal and body measurement routes on a disposable Supabase Postgres, and a real API-to-AI HTTP round trip     |
| `just test-e2e`                               | Playwright tests against a real API: the web shell, the signed-out redirects from /account, /body, /meals and /overview, and the demo |
| `just build`                                  | Web build, API bundle, Python wheel and sdist                                                                                         |
| `just contracts-generate` / `contracts-check` | Regenerate the internal AI contract and its TypeScript types / fail on drift                                                          |
| `just db-start` / `db-stop`                   | Local Supabase stack                                                                                                                  |
| `just db-generate` / `db-migrate`             | Create / apply Drizzle migrations                                                                                                     |
| `just db-reset`                               | Recreate the local database and re-apply migrations (refuses non-local URLs)                                                          |
| `just smoke`                                  | Check running applications                                                                                                            |
| `just check`                                  | The `check` job's gate (format/lint, types, unit and guard tests, contract drift, builds), without modifying files                    |

## Verification

`just check` is the CI gate. It runs:

- the Biome CI check and Ruff lint and format checks
- `tsc` and `mypy`
- the unit tests
- the contract drift check
- all three builds

GitHub Actions runs it as the `check` job on pushes to `main` and on every pull request, next to three jobs that need more than the gate:

- **integration:** a disposable Supabase Postgres container per suite (database, API) and a real FastAPI process; this job also builds both production images
- **e2e:** Playwright against the real API and web dev server
- **secrets:** gitleaks over the full git history

Those four job names are the required status checks for `main`. Third-party actions are pinned to commit SHAs, Renovate proposes grouped updates for approval, and local git hooks (installed by `just setup`) check Conventional Commits and run lint and type checks before a push. Also enable GitHub's native secret scanning and push protection for the repository.

CI never calls paid models or depends on personal hosted accounts.

## Deployment

- **Web:** a Vercel project with Root Directory `apps/web`; `vercel.json` handles SPA routing.
- **API and AI service:** one container each (`services/api/Dockerfile` built from the repo root, `services/ai/Dockerfile` from `services/ai`), on any container platform, in the same region, with the AI service on the private network.
- **Database and auth:** Supabase.

Images are built from lockfiles and contain no secrets.

## Roadmap

1. **Authentication and core meals:** Supabase sign-in and JWT verification in Hono (done), meal CRUD with item lists and daily totals (done), goals and body measurements (done); profile settings (planned).
2. **Food providers:** USDA FoodData Central and Open Food Facts search in the meal dialog, with product photos (done); the custom food catalog and catalog provenance (planned).
3. **AI meal parsing:** a structured `MealDraft` from free text, provider resolution in Hono, an editable review flow.
4. **Nutrition assistant:** allowlisted tool callbacks, delegated user authorization, streaming chat.
5. **Insights and workouts:** weekly statistics computed in SQL with AI interpretation, and workout-plan drafts.

## Data sources

Food data: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. https://fdc.nal.usda.gov/ (public domain, CC0 1.0). The demo's food search uses ten saved FoodData Central records. Food photos: public domain and CC0, from Wikimedia Commons, credited in [apps/web/src/features/foods/images/README.md](apps/web/src/features/foods/images/README.md).

Packaged products: Open Food Facts, https://world.openfoodfacts.org, by its contributors. The database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), its contents under the [Database Contents License 1.0](https://opendatacommons.org/licenses/dbcl/1-0/), and product photos under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The meal dialog credits Open Food Facts wherever its products show. The demo saves three Open Food Facts products, and their photos load from Open Food Facts.
