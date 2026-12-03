# syntax=docker/dockerfile:1
#
# PayBridge MCP server. Build context is the REPO ROOT (pnpm workspace):
#   docker build -f apps/mcp-server/Dockerfile -t paybridge-mcp .
#   docker run -e PAYBRIDGE_API_URL=http://api:3000 -p 9997:9997 paybridge-mcp
#
# It holds no secret: each agent sends its own Agent key with each request.
# Serve it over HTTPS (a load balancer or reverse proxy in front).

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
COPY apps/mcp-server/package.json apps/mcp-server/package.json
COPY packages/typescript-config/package.json packages/typescript-config/package.json

# ---- build: tsc --------------------------------------------------------------
FROM manifests AS build
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @paybridge/mcp-server...
COPY packages/typescript-config packages/typescript-config
COPY apps/mcp-server apps/mcp-server
WORKDIR /repo/apps/mcp-server
RUN pnpm exec tsc -p tsconfig.build.json

# ---- prod-deps: production dependencies only ---------------------------------
FROM manifests AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --no-optional --filter @paybridge/mcp-server...

# ---- runtime -----------------------------------------------------------------
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
ENV PORT=9997
ENV MCP_HOST=0.0.0.0
WORKDIR /repo/apps/mcp-server

COPY --from=prod-deps --chown=node:node /repo/node_modules /repo/node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/mcp-server/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/mcp-server/dist ./dist
COPY --chown=node:node apps/mcp-server/package.json ./package.json

USER node
EXPOSE 9997

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "dist/main.js"]
