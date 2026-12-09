# syntax=docker/dockerfile:1
#
# PayBridge API (NestJS). Build context is the REPO ROOT (pnpm workspace):
#   docker build -f apps/api/Dockerfile -t paybridge-api .
#   docker run --env-file apps/api/.env.production.example -p 3000:3000 paybridge-api
#
# Database migrations are not run on start. Run them as a separate step with
# the `migrate` target (it has the Prisma CLI):
#   docker build -f apps/api/Dockerfile --target migrate -t paybridge-api-migrate .
#   docker run --rm -e DATABASE_URL=... paybridge-api-migrate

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
COPY apps/api/package.json apps/api/package.json
# A dev dependency of the API, whose int tests run its tools on the agent routes.
COPY apps/mcp-server/package.json apps/mcp-server/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
COPY packages/checkout-snippet/package.json packages/checkout-snippet/package.json
COPY packages/realtime/package.json packages/realtime/package.json

# ---- deps: full install (dev deps included) for build / migrate --------------
FROM manifests AS deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @paybridge/api...

# ---- build: prisma generate + nest build -------------------------------------
FROM deps AS build
COPY packages/typescript-config packages/typescript-config
COPY packages/checkout-snippet packages/checkout-snippet
COPY packages/realtime packages/realtime
COPY apps/api apps/api
WORKDIR /repo/apps/api
# prisma.config.ts requires DATABASE_URL to be set, but generate never connects.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm exec prisma generate \
    && pnpm exec nest build

# ---- prod-deps: production dependencies only ---------------------------------
FROM manifests AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --no-optional --filter @paybridge/api...

# ---- migrate: one-off `prisma migrate deploy` job ----------------------------
FROM build AS migrate
ENV NODE_ENV=production
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ---- runtime -----------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /repo/apps/api

COPY --from=prod-deps --chown=node:node /repo/node_modules /repo/node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
COPY --chown=node:node apps/api/package.json ./package.json
# Workspace dependencies shipped as TypeScript source, which node_modules links to.
COPY --chown=node:node packages/checkout-snippet /repo/packages/checkout-snippet
COPY --chown=node:node packages/realtime /repo/packages/realtime

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "dist/main.js"]
