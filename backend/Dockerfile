FROM oven/bun:1.4.2-slim AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY backend/package.json ./backend/
COPY client/package.json ./client/
RUN bun install --frozen-lockfile && mkdir -p /app/backend/node_modules

FROM oven/bun:1.4.2-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system rentwise && useradd --system --gid rentwise --create-home rentwise

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY backend ./backend
COPY data ./data

WORKDIR /app/backend
RUN bunx prisma generate && mkdir -p /app/backend/lancedb_data && chown -R rentwise:rentwise /app

USER rentwise
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD bun -e 'fetch(`http://127.0.0.1:${process.env.PORT||4000}/api/v1/health/live`).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'

CMD ["bun", "src/server.ts"]
