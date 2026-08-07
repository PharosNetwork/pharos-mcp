# ---- Stage 1: build ----
FROM public.ecr.aws/docker/library/node:20-alpine AS builder
WORKDIR /app

# Install ALL deps (incl. dev) for the TypeScript build.
COPY package.json package-lock.json ./
RUN npm ci

# Compile TS -> dist/. Tests are not copied; the tsconfig "test/**"
# include simply matches nothing when the dir is absent, so tsc still
# emits dist/src/*.js cleanly.
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- Stage 2: runtime ----
FROM public.ecr.aws/docker/library/node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Only production dependencies land in the final image.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Compiled output only (no sources, no dev deps).
COPY --from=builder /app/dist ./dist

# HTTP transport defaults for a container; overridden by the k8s ConfigMap.
ENV MCP_TRANSPORT=http \
    MCP_HOST=0.0.0.0 \
    MCP_PORT=3001

EXPOSE 3001

# Drop to the built-in non-root user shipped by the node image.
USER node

# Container-level health check (k8s also runs its own probes).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${MCP_PORT}/health" || exit 1

CMD ["node", "dist/src/index.js"]
