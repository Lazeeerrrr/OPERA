# -------- 1. Builder ---------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate

COPY package.json pnpm-lock.yaml* ./
RUN pnpm install --no-frozen-lockfile

COPY prisma ./prisma
RUN pnpm prisma generate

COPY tsconfig.json nest-cli.json ./
COPY src ./src
RUN pnpm build && pnpm prune --prod

# -------- 2. Runtime ---------------------------------------------------------
FROM node:20-alpine AS runtime
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat tini wget && \
    addgroup -S opera && adduser -S opera -G opera

ENV NODE_ENV=production
ENV TZ=Europe/Moscow

COPY --from=builder --chown=opera:opera /app/node_modules ./node_modules
COPY --from=builder --chown=opera:opera /app/dist ./dist
COPY --from=builder --chown=opera:opera /app/prisma ./prisma
COPY --from=builder --chown=opera:opera /app/package.json ./package.json

USER opera
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
