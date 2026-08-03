FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN groupadd --system bot && useradd --system --gid bot --home-dir /app bot
COPY --from=build --chown=bot:bot /app/package.json /app/package-lock.json ./
COPY --from=build --chown=bot:bot /app/node_modules ./node_modules
COPY --from=build --chown=bot:bot /app/dist ./dist
COPY --chown=bot:bot migrations ./migrations
RUN mkdir -p /app/data && chown bot:bot /app/data
VOLUME ["/app/data"]
USER bot
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "process.kill(1, 0)"
CMD ["node", "dist/index.js"]
