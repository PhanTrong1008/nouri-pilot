# syntax=docker/dockerfile:1
# Hono API image. The build context is the REPOSITORY ROOT (bun.lock and workspace packages live there):
#   docker build -f services/api/Dockerfile -t nouri-pilot-api:local .
# The image holds no secrets: WEB_URL, AI_SERVICE_URL and AI_SERVICE_TOKEN are injected at runtime.

FROM oven/bun:1.4.4-slim AS build
WORKDIR /repo

# Manifests first, so the dependency layer is reused until a manifest or the lockfile changes.
# Copy the package.json of every workspace @nouri-pilot/api depends on (directly or transitively);
# other workspaces are skipped. --frozen-lockfile fails instead of rewriting bun.lock.
# --production: `bun build` needs no dev tools (types, Vitest, the contract generator).
COPY package.json bun.lock tsconfig.base.json ./
COPY services/api/package.json services/api/
COPY packages/contracts/package.json packages/contracts/
RUN bun install --frozen-lockfile --production --filter @nouri-pilot/api

COPY packages/contracts packages/contracts
COPY services/api services/api
RUN bun run --cwd services/api build

# The bundle is self-contained, so the runtime stage needs no node_modules.
FROM oven/bun:1.4.4-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=4000
# Root-owned and read-only for the runtime user, so code execution cannot rewrite the server.
COPY --from=build /repo/services/api/dist ./dist
# The base image runs as root by default.
USER bun
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/v1/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["bun", "dist/server.js"]
