# NouriPilot

**Your personal guide to smarter nutrition and fitness.**

NouriPilot is an AI-powered nutrition and fitness companion. It will track meals and macros, search foods from trusted providers, turn meal descriptions into editable drafts, answer questions grounded in your own data, draft workout plans, and explain weekly trends.

This repository is the engineering foundation: a working monorepo with a React web app, a Hono application API, and a Python AI service built with FastAPI and LangChain. It has explicit contracts between every boundary, a versioned database schema, and automated verification. Product features land in later pull requests on top of it.

## Status

| Area        | Implemented now                                                                                                                                                                                                                                   | Planned                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Web         | App shell with per-route page titles, routing, server-state management (feature query factories, retry policy), live API connection status, security headers                                                                                      | Auth screens, meal logging, dashboards and charts, forms                                  |
| API         | Health, OpenAPI 3.1 + Scalar docs, validated configuration, error envelope with request IDs, structured JSON access log, 1 MiB body limit, CORS, typed AI-service client                                                                          | Supabase JWT verification, meal CRUD, provider adapters, AI routes                        |
| AI service  | Health, service-token-protected status (with two-token rotation), refusal of API-owned credentials, request IDs, model factory (OpenAI Responses API via LangChain), meal-draft schema, deterministic contract export, optional LangSmith tracing | Meal parsing, nutrition assistant with allowlisted tools, workout drafts, weekly insights |
| Database    | Drizzle schema for `user_profiles`, `foods`, `meals`, `meal_items` in a private `app` schema, with RLS, revoked Data API grants and committed migrations                                                                                          | Feature queries, chat and workout tables                                                  |
| Nutrition   | Normalized food model, provider interface, unit and basis normalization with fixture tests                                                                                                                                                        | USDA FoodData Central, Open Food Facts and custom catalog adapters                        |
| Engineering | Guard tests that enforce the architecture rules, Conventional Commits and pre-push hooks, CI jobs `check` / `integration` / `e2e` / `secrets`, SHA-pinned actions, Renovate, ADRs                                                                 | Coverage gates (deliberately not adopted), deploy workflow                                |

No endpoint returns fabricated AI output. The model factory exists, but nothing calls a model until the meal-parsing feature lands.

## Stack

- **Web:** React 19, Vite 8, TanStack Router and Query, Tailwind CSS v4, shadcn/ui (Base UI), deployed on Vercel.
- **API:** Bun 1.4, Hono, Zod 4 with `@hono/zod-openapi`, Scalar, Drizzle ORM with PostgreSQL (Supabase).
- **AI:** Python 3.14, FastAPI, LangChain (`langchain-openai` on the Responses API), Pydantic v2, pydantic-settings, uv.
- **Tooling:** Bun workspaces, Turborepo, Justfile, Biome, TypeScript 6 (strict), Ruff, mypy (strict), Vitest, pytest, Playwright, GitHub Actions.

## Workspace

```
apps/
  web/              React app (Vite, TanStack Router + Query, shadcn/ui)
services/
  api/              Hono public API on Bun
  ai/               FastAPI + LangChain internal service (uv, src layout)
packages/
  contracts/        Browser-safe Zod schemas, DTO types and enums shared by web and API
  db/               Server-only Drizzle schema, client factory and migrations
  nutrition/        Normalized food model, provider interface, normalization
contracts/
  ai.openapi.json   Exported internal API contract of services/ai (generated)
e2e/                Cross-app checks: smoke.ts (running processes), browser/ (Playwright)
docs/               Architecture, AI architecture, testing, recipes, ADRs
scripts/            Workflow scripts (env setup, local-database guard)
supabase/           Local Supabase stack configuration
```

`apps/` holds user-facing clients and `services/` holds backend deployables, following the layout in [ADR 0001](docs/adr/0001-monorepo-layout.md).

```mermaid
flowchart LR
  W[apps/web] -->|public API + Zod contracts| A[services/api]
  A -->|service token + generated types| P[services/ai]
  A -->|Drizzle| D[(Postgres / Supabase)]
  P -.->|Responses API, when a workflow runs| O[(OpenAI)]
```

The browser talks only to Hono. Hono owns authentication, business rules and persistence. The Python service owns models and prompts and never touches the database. Details: [docs/architecture.md](docs/architecture.md), [docs/ai-architecture.md](docs/ai-architecture.md).

## Quickstart

Prerequisites: Bun 1.4.4, Node.js 26, uv 0.12.19 or newer, just 1.27+, and Docker (only for the database, integration tests and container builds). See [docs/local-development.md](docs/local-development.md).

```sh
just setup   # install locked dependencies, create .env files and a local service token
just dev     # web http://localhost:3000 · API http://localhost:4000 · AI http://127.0.0.1:8000
just smoke   # in another terminal: probe all three and authenticated API-to-AI connectivity
```

Open http://localhost:3000; the System status card should show **Connected**. API docs: http://localhost:4000/api/v1/docs.

No OpenAI, USDA or Supabase account is required to run, test or build the foundation.

## Commands

| Command                                       | Purpose                                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `just setup`                                  | Install Bun and uv dependencies from the lockfiles; prepare `.env` files without overwriting values                |
| `just dev` / `dev-web` / `dev-api` / `dev-ai` | Run everything, or one application, with reload                                                                    |
| `just lint` / `just format`                   | Biome and Ruff checks / formatting                                                                                 |
| `just typecheck`                              | `tsc` and `mypy --strict`                                                                                          |
| `just test`                                   | Vitest and pytest unit tests (no live providers)                                                                   |
| `just test-integration`                       | Migrations on a disposable Supabase Postgres, and a real API-to-AI HTTP round trip                                 |
| `just test-e2e`                               | Playwright smoke test of the web shell against a real API                                                          |
| `just build`                                  | Web build, API bundle, Python wheel and sdist                                                                      |
| `just contracts-generate` / `contracts-check` | Regenerate the internal AI contract and its TypeScript types / fail on drift                                       |
| `just db-start` / `db-stop`                   | Local Supabase stack                                                                                               |
| `just db-generate` / `db-migrate`             | Create / apply Drizzle migrations                                                                                  |
| `just db-reset`                               | Recreate the local database and re-apply migrations (refuses non-local URLs)                                       |
| `just smoke`                                  | Check running applications                                                                                         |
| `just check`                                  | The `check` job's gate (format/lint, types, unit and guard tests, contract drift, builds), without modifying files |

## Verification

`just check` is the CI gate. It runs:

- the Biome CI check and Ruff lint and format checks
- `tsc` and `mypy`
- the unit tests
- the contract drift check
- all three builds

GitHub Actions runs it as the `check` job on pushes to `main` and on every pull request, next to three jobs that need more than the gate:

- **integration:** a disposable Supabase Postgres container and a real FastAPI process; this job also builds both production images
- **e2e:** Playwright against the real API and web dev server
- **secrets:** gitleaks over the full git history

Those four job names are the required status checks for `main`. Third-party actions are pinned to commit SHAs, Renovate proposes grouped updates for approval, and local git hooks (installed by `just setup`) check Conventional Commits and run lint and type checks before a push. Also enable GitHub's native secret scanning and push protection for the repository. See [docs/testing.md](docs/testing.md) for the test tiers and [ADR 0009](docs/adr/0009-trunk-based-quality-gates.md) for the workflow.

CI never calls paid models or depends on personal hosted accounts.

## Deployment

- **Web:** a Vercel project with Root Directory `apps/web`; `vercel.json` handles SPA routing.
- **API and AI service:** one container each (`services/api/Dockerfile` built from the repo root, `services/ai/Dockerfile` from `services/ai`), on any container platform, in the same region, with the AI service on the private network.
- **Database and auth:** Supabase.

Images are built from lockfiles and contain no secrets. See [docs/architecture.md](docs/architecture.md#deployment-topology).

## Documentation

| Document                                               | Covers                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)           | Ownership, dependency rules, auth plan, data access, providers, contracts, errors, deployment |
| [docs/ai-architecture.md](docs/ai-architecture.md)     | LangChain integration, structured output, tools, confirmation, streaming, observability       |
| [docs/local-development.md](docs/local-development.md) | Prerequisites, environment files, running the stack, database workflow, troubleshooting       |
| [docs/testing.md](docs/testing.md)                     | Test tiers, guard tests, hermetic-test rules                                                  |
| [docs/adding-a-feature.md](docs/adding-a-feature.md)   | The cross-layer recipe for a new feature                                                      |
| [docs/adr/](docs/adr/README.md)                        | Architecture decision records                                                                 |

## Roadmap

1. **Authentication and core meals:** Supabase sign-in, JWT verification in Hono, profiles, meal and meal-item CRUD, daily totals.
2. **Food providers:** USDA FoodData Central and Open Food Facts adapters, the custom food catalog, search UI.
3. **AI meal parsing:** a structured `MealDraft` from free text, provider resolution in Hono, an editable review flow.
4. **Nutrition assistant:** allowlisted tool callbacks, delegated user authorization, streaming chat.
5. **Insights and workouts:** weekly statistics computed in SQL with AI interpretation, and workout-plan drafts.
