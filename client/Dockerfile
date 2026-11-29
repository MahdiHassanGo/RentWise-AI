FROM oven/bun:1.4.2-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY backend/package.json ./backend/
COPY client/package.json ./client/
RUN bun install --frozen-lockfile
COPY client ./client
WORKDIR /app/client
RUN bun run build

FROM oven/bun:1.4.2-alpine AS runtime
WORKDIR /app
RUN addgroup -S rentwise && adduser -S rentwise -G rentwise
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/client ./client
RUN chown -R rentwise:rentwise /app

USER rentwise
WORKDIR /app/client
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --retries=5 \
  CMD bun -e 'fetch("http://127.0.0.1:3000/").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'

CMD ["bun", "run", "start"]
