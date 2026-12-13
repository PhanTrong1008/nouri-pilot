# NouriPilot developer workflows: the one public command surface, also used by CI.
# Every recipe delegates to a root package.json script, so `bun run <script>` works without just.

set shell := ["bash", "-euo", "pipefail", "-c"]

[private]
default:
    @just --list --unsorted

# Install locked Bun + uv dependencies, git hooks and ignored .env files (with a generated service token)
[group('setup')]
setup:
    @command -v bun >/dev/null || { echo "error: Bun is required (https://bun.sh)" >&2; exit 1; }
    @command -v uv >/dev/null || { echo "error: uv 0.12.19 or newer is required (https://docs.astral.sh/uv/)" >&2; exit 1; }
    @command -v node >/dev/null || { echo "error: Node.js is required for Vite, Vitest and Playwright (see .node-version)" >&2; exit 1; }
    bun run setup

# Start web (:3000), Hono API (:4000) and FastAPI (:8000) with reload; Ctrl+C stops all three
[group('dev')]
dev:
    bun run dev

# Start only the React app
[group('dev')]
dev-web:
    bun run dev:web

# Start only the Hono API
[group('dev')]
dev-api:
    bun run dev:api

# Start only the FastAPI service
[group('dev')]
dev-ai:
    bun run dev:ai

# Biome lint + Ruff checks
[group('quality')]
lint:
    bun run lint

# Format and organize imports in TypeScript (Biome) and Python (Ruff)
[group('quality')]
format:
    bun run format

# TypeScript (tsc) and Python (mypy) type checks; extra args go to turbo (e.g. --filter=@nouri-pilot/api)
[group('quality')]
typecheck *ARGS:
    bun run typecheck {{ ARGS }}

# Unit and guard tests (Vitest + pytest), no live providers; extra args go to turbo
[group('quality')]
test *ARGS:
    bun run test {{ ARGS }}

# Integration checks: migrations and the meal, goal and body measurement routes on a disposable Supabase Postgres, real API-to-AI HTTP (needs Docker + uv)
[group('quality')]
test-integration:
    bun run test:integration

# Playwright (root e2e/browser) against the web app and a real API process: shell smoke tests and the demo flow
[group('quality')]
test-e2e:
    bun run test:e2e

# Probe running apps and authenticated API-to-AI connectivity (run `just dev` first)
[group('quality')]
smoke:
    bun run smoke

# Non-mutating CI gate: format/lint, types, unit + guard tests, contract drift, builds
[group('quality')]
check:
    bun run check

# Build web, API and the Python package
[group('build')]
build:
    bun run build

# Export the FastAPI OpenAPI schema and regenerate the Hono transport types
[group('contracts')]
contracts-generate:
    bun run contracts:generate

# Fail if generated contracts are stale (never edits tracked files)
[group('contracts')]
contracts-check:
    bun run contracts:check

# Start the local Supabase stack (Docker)
[group('db')]
db-start:
    bun run db:start

# Stop the local Supabase stack (data is kept)
[group('db')]
db-stop:
    bun run db:stop

# Generate a Drizzle migration from schema changes
[group('db')]
db-generate:
    bun run db:generate

# Apply committed Drizzle migrations to DATABASE_MIGRATION_URL
[group('db')]
db-migrate:
    bun run db:migrate

# Recreate the LOCAL database and re-apply migrations (refuses a non-local DATABASE_MIGRATION_URL)
[group('db')]
db-reset:
    bun run db:reset
