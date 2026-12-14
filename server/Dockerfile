# syntax=docker/dockerfile:1
FROM node:24-alpine
WORKDIR /app
RUN --mount=type=bind,source=.,target=/source,readonly \
    mkdir -p /tmp/game /data /app/node_modules \
    && cp -R /source/. /tmp/game/ \
    && cd /tmp/game \
    && npm ci --cache /tmp/npm-cache \
    && npm run build:worker \
    && node --input-type=module -e 'import { buildLocalGame } from "./scripts/build-local-game.mjs"; await buildLocalGame("/app/web", { mobile: false });' \
    && cp -r server /app/server \
    && cp -r node_modules/ws /app/node_modules/ws \
    && chmod -R a+rX /app/server /app/web /app/node_modules/ws \
    && cd /app \
    && rm -rf /tmp/game /tmp/npm-cache \
    && chown node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 SOCIAL_DB=/data/friends.sqlite DCSMCRAFT_WEB_ROOT=/app/web
VOLUME /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD node -e 'fetch("http://127.0.0.1:" + process.env.PORT + "/health").then(r => {if (!r.ok) process.exitCode = 1}).catch(() => process.exitCode = 1)'
CMD ["node", "server/friends.mjs"]
