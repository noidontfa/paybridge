# syntax=docker/dockerfile:1
#
# PayBridge Console (Next.js). Build context is the REPO ROOT (pnpm workspace):
#   docker build -f apps/console/Dockerfile -t paybridge-console .
#   docker run -e CONSOLE_API_BASE_URL=http://api:3000 -p 8888:8888 paybridge-console
#
# NEXT_PUBLIC_* values are inlined at build time. Override the checkout URL with:
#   docker build -f apps/console/Dockerfile \
#     --build-arg NEXT_PUBLIC_PAYBRIDGE_CHECKOUT_URL=https://checkout.example \
#     -t paybridge-console .
#
# Server-only settings (CONSOLE_API_BASE_URL) are read when the process starts.
# `output: 'standalone'` plus `outputFileTracingRoot` at the repo root places
# server.js at apps/console/server.js inside the standalone tree:
# https://nextjs.org/docs/app/api-reference/config/next-config-js/output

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
COPY apps/console/package.json apps/console/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json
COPY packages/checkout-snippet/package.json packages/checkout-snippet/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/price-card/package.json packages/price-card/package.json
COPY packages/realtime/package.json packages/realtime/package.json

# ---- deps: full install (dev deps included) for the Next.js build ------------
FROM manifests AS deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @paybridge/console...

# ---- build: next build (standalone output) -----------------------------------
FROM deps AS build
ARG NEXT_PUBLIC_PAYBRIDGE_CHECKOUT_URL=http://localhost:3200
ENV NEXT_PUBLIC_PAYBRIDGE_CHECKOUT_URL=$NEXT_PUBLIC_PAYBRIDGE_CHECKOUT_URL
# Shown to developers who connect an AI agent; empty shows placeholders.
ARG NEXT_PUBLIC_PAYBRIDGE_API_URL=
ENV NEXT_PUBLIC_PAYBRIDGE_API_URL=$NEXT_PUBLIC_PAYBRIDGE_API_URL
ARG NEXT_PUBLIC_PAYBRIDGE_MCP_URL=
ENV NEXT_PUBLIC_PAYBRIDGE_MCP_URL=$NEXT_PUBLIC_PAYBRIDGE_MCP_URL
ENV NEXT_TELEMETRY_DISABLED=1
COPY packages/typescript-config packages/typescript-config
COPY packages/checkout-snippet packages/checkout-snippet
COPY packages/ui packages/ui
COPY packages/price-card packages/price-card
COPY packages/realtime packages/realtime
COPY apps/console apps/console
WORKDIR /repo/apps/console
RUN pnpm exec next build

# ---- runtime: traced standalone server ---------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8888
# Listen on all interfaces. Next reads HOSTNAME when server.js starts.
# https://nextjs.org/docs/app/api-reference/config/next-config-js/output
ENV HOSTNAME=0.0.0.0
WORKDIR /repo

COPY --from=build --chown=node:node /repo/apps/console/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/console/.next/static ./apps/console/.next/static

USER node
EXPOSE 8888

HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/sign-in').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "apps/console/server.js"]
