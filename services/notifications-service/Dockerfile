# Se construye desde la RAÍZ del repo: docker build -f services/notifications-service/Dockerfile .
FROM node:22-bookworm-slim AS build
WORKDIR /repo
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/events/package.json packages/events/
COPY packages/auth/package.json packages/auth/
COPY services/notifications-service/package.json services/notifications-service/
RUN npm ci -w @sgm/events -w @sgm/auth -w @sgm/notifications-service --include-workspace-root=false
COPY packages/events packages/events
COPY packages/auth packages/auth
COPY services/notifications-service services/notifications-service
RUN npm run build -w @sgm/events -w @sgm/auth \
 && npm run prisma:generate -w @sgm/notifications-service \
 && npm run build -w @sgm/notifications-service \
 && npm prune --omit=dev -w @sgm/events -w @sgm/auth -w @sgm/notifications-service --include-workspace-root=false

FROM node:22-bookworm-slim
# npm no se usa en ejecución: se elimina para no arrastrar sus vulnerabilidades (Trivy)
RUN apt-get update && apt-get install -y --no-install-recommends openssl curl && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production PORT=3000 SERVICE_NAME=notifications-service
WORKDIR /repo
COPY --from=build --chown=node:node /repo /repo
USER node
WORKDIR /repo/services/notifications-service
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 CMD curl -fsS http://localhost:3000/health || exit 1
# Aplica migraciones pendientes y arranca
CMD ["sh", "-c", "/repo/node_modules/.bin/prisma migrate deploy && node dist/src/main.js"]
