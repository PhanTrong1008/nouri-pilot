# NouriPilot AI service

Internal FastAPI service for model-backed workflows. Only the Hono API calls it, with a shared
service token; browsers never do, so it has no CORS.

## What exists today

| Piece                     | Behaviour                                                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`             | Liveness only. Unauthenticated; never checks OpenAI, LangSmith or anything else.                                                                                                                    |
| `GET /internal/v1/status` | `ServiceStatus` for the Hono API. Requires `Authorization: Bearer <AI_SERVICE_TOKEN>`. `llm_configured` only means `OPENAI_API_KEY` and `OPENAI_MODEL` are set; nothing is verified against OpenAI. |
| Errors                    | Every non-2xx response is `{"error": {"code", "message", "request_id"}}`. Validation errors never echo input.                                                                                       |
| `X-Request-Id`            | Reused when it matches `^[A-Za-z0-9_=-]{1,255}$` (the Hono rule), otherwise generated; echoed on every response.                                                                                    |
| `create_chat_model()`     | Builds `ChatOpenAI` explicitly: Responses API, pinned `https://api.openai.com/v1`, timeout, retries, `store=False`, no sampling parameters. Nothing calls it yet.                                   |
| `MealDraft`               | Strict structured-output schema for the planned meal-parsing workflow. No endpoint uses it yet, and it carries no nutrition values.                                                                 |

Not implemented yet: meal parsing, any model call, tool callbacks to the Hono API, and the per-turn
capability tokens they carry ([ADR 0007](../../docs/adr/0007-ai-tool-callback-auth.md)).

## Run and check

Run `just setup` once from the repository root; it writes `services/ai/.env` with the shared
`AI_SERVICE_TOKEN`. [Startup checks](#startup-checks) lists what stops the service from starting.
Then, from `services/ai`:

```sh
bun run dev               # python -m nouri_pilot_ai on 127.0.0.1:8000, reloads in development
bun run lint              # ruff check
bun run format:check      # ruff format --check
bun run typecheck         # mypy --strict with the pydantic plugin
bun run test              # pytest and architecture guards: no .env, no developer env vars, no network
bun run build             # wheel and sdist in dist/
bun run contracts:export  # writes ../../contracts/ai.openapi.json (no .env or network needed)
bun run contracts:check   # fails when that file is stale
```

API docs are served at `/internal/docs` outside production. See `.env.example` for the settings.
LangSmith tracing is off by default. Only `LANGSMITH_TRACING=true` turns it on, and it requires
`LANGSMITH_API_KEY`; LangSmith's other switches, such as `LANGCHAIN_TRACING_V2`, are overridden in
code. Traced inputs and outputs stay hidden unless `LANGSMITH_HIDE_INPUTS=false` or
`LANGSMITH_HIDE_OUTPUTS=false`.

## Startup checks

`get_settings()` runs before uvicorn serves anything (in `python -m nouri_pilot_ai` and `main.py`)
and refuses to start when:

- `AI_SERVICE_TOKEN` is missing, holds more than two comma-separated tokens, or has a token shorter
  than 32 characters.
- An API-owned credential is set in the process environment or `./.env`: `DATABASE_URL`,
  `DATABASE_MIGRATION_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY` or `USDA_API_KEY`
  (`API_OWNED_CREDENTIALS` in `core/settings.py`). This service never touches the database or the
  food providers; see [docs/architecture.md](../../docs/architecture.md#configuration-boundaries).
  Empty values count as unset, as they do for every setting.

Errors name the variables, never their values. `create_app()` and the contract export read no
environment, so neither check applies to them.

## Rotating the service token

`AI_SERVICE_TOKEN` here may hold two comma-separated tokens, so the shared token can change without
downtime. The API always holds exactly one.

1. AI service: set `AI_SERVICE_TOKEN=<old>,<new>` and redeploy. Both tokens are accepted.
2. API: set `AI_SERVICE_TOKEN=<new>` and redeploy. The API now sends the new token.
3. AI service: set `AI_SERVICE_TOKEN=<new>` and redeploy. The old token stops working.

The service compares the presented token with every accepted one using `hmac.compare_digest` and
combines the results without short-circuiting, so response timing does not reveal which one
matched. Locally, skip the procedure: clear the token in both `.env` files and rerun `just setup`,
which expects the two files to hold the same single token.

## Layout

Under `src/nouri_pilot_ai/`:

- `app.py`: `create_app(settings)`, pure (no env reads, no network) and the only place routers and
  their dependencies are wired.
- `main.py`, `__main__.py`: startup. `get_settings()` runs its checks, then tracing is configured
  and `create_app()` builds the app.
- `api/`: the health and internal status routers.
- `core/`: settings, service-token security, request IDs, the error envelope, tracing.
- `schemas/`: response models and the `MealDraft` structured-output schema.
- `llm/factory.py`: `create_chat_model()`, the only place a chat model is constructed.

Each model-backed workflow gets its own package, `nouri_pilot_ai/<workflow>/`:

- `router.py`: its `APIRouter`, under `/internal/v1` and behind `require_service_token`.
- `prompt.py`: its prompts.
- `schemas.py`: its request, response and structured-output models.
- `fake.py`: a deterministic fake chat model for tests, labelled as such. It is never a fallback
  when OpenAI is not configured.

A workflow receives its chat model from `create_chat_model()` as an injected dependency. It never
constructs a model or reads settings at import, and it is wired only in `create_app()`.

`tests/test_architecture_guard.py` enforces these boundaries:

- Nothing under `src/` imports a database driver, ORM or Supabase SDK (`sqlalchemy`, `psycopg`,
  `psycopg2`, `asyncpg`, `alembic`, `supabase`, `databases`).
- `pyproject.toml` declares none of them.
- Only `llm/factory.py` constructs `ChatOpenAI`.

## Docker

```sh
docker build -t nouri-pilot-ai:local services/ai   # from the repository root
docker run --rm -p 8000:8000 -e AI_SERVICE_TOKEN=<token> nouri-pilot-ai:local
```

The image runs as a non-root user with `APP_ENV=production`, which hides the docs and the schema.
No secrets are baked in.
