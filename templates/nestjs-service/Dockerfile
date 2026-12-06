# Se construye desde la RAÍZ del repo: docker build -f services/__SERVICE__/Dockerfile .
FROM node:22-bookworm-slim AS build
WORKDIR /repo
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/events/package.json packages/events/
COPY packages/auth/package.json packages/auth/
COPY services/__SERVICE__/package.json services/__SERVICE__/
RUN npm ci -w @sgm/events -w @sgm/auth -w @sgm/__SERVICE__ --include-workspace-root=false
COPY packages/events packages/events
COPY packages/auth packages/auth
COPY services/__SERVICE__ services/__SERVICE__
RUN npm run build -w @sgm/events -w @sgm/auth \
 && npm run prisma:generate -w @sgm/__SERVICE__ \
 && npm run build -w @sgm/__SERVICE__ \
 && npm prune --omit=dev -w @sgm/events -w @sgm/auth -w @sgm/__SERVICE__ --include-workspace-root=false

FROM node:22-bookworm-slim
# npm no se usa en ejecución: se elimina para no arrastrar sus vulnerabilidades (Trivy)
RUN apt-get update && apt-get install -y --no-install-recommends openssl curl && rm -rf /var/lib/apt/lists/* \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
ENV NODE_ENV=production PORT=3000 SERVICE_NAME=__SERVICE__
WORKDIR /repo
COPY --from=build --chown=node:node /repo /repo
USER node
WORKDIR /repo/services/__SERVICE__
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 CMD curl -fsS http://localhost:3000/health || exit 1
# Aplica migraciones pendientes y arranca
CMD ["sh", "-c", "/repo/node_modules/.bin/prisma migrate deploy && node dist/src/main.js"]
