# syntax=docker/dockerfile:1
#
# PayBridge realtime app (NestJS, raw ws). Build context is the REPO ROOT (pnpm workspace):
#   docker build -f apps/realtime/Dockerfile -t paybridge-realtime .
#   docker run -p 9996:9996 \
#     -e REDIS_URL=redis://redis:6379 \
#     -e API_JWKS_URL=http://api:9999/.well-known/jwks.json \
#     -e ALLOWED_ORIGINS=https://console.example.com,https://checkout.example.com \
#     paybridge-realtime
#
# Settings are read when the process starts (see apps/realtime/.env.example).

ARG NODE_VERSION=26
ARG PNPM_VERSION=11.9.0

# ---- base: node + pnpm -------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS base
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /repo

# ---- manifests: only what the dependency install needs (cache-friendly) ------
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/realtime/package.json apps/realtime/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
COPY packages/realtime/package.json packages/realtime/package.json

# ---- deps: full install (dev deps included) for the build --------------------
FROM manifests AS deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @paybridge/realtime-server...

# ---- build: nest build -------------------------------------------------------
FROM deps AS build
COPY packages/typescript-config packages/typescript-config
COPY packages/realtime packages/realtime
COPY apps/realtime apps/realtime
WORKDIR /repo/apps/realtime
RUN pnpm exec nest build

# ---- prod-deps: production dependencies only ---------------------------------
FROM manifests AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --no-optional --filter @paybridge/realtime-server...

# ---- runtime -----------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime
# `production` also logs one JSON line per entry.
ENV NODE_ENV=production
ENV PORT=9996
WORKDIR /repo/apps/realtime

COPY --from=prod-deps --chown=node:node /repo/node_modules /repo/node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/realtime/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/realtime/dist ./dist
COPY --chown=node:node apps/realtime/package.json ./package.json
# A workspace dependency shipped as TypeScript source, which node_modules links to.
COPY --chown=node:node packages/realtime /repo/packages/realtime

USER node
EXPOSE 9996

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "dist/main.js"]
