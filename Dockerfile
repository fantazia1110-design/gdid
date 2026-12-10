FROM node:22-bookworm-slim

WORKDIR /app

ENV HOSTNAME=0.0.0.0 \
    PORT=3000 \
    BRAVO_DB_DRIVER=pglite \
    BRAVO_DATA_DIR=/app/data \
    UV_THREADPOOL_SIZE=16 \
    NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/core/package.json ./packages/core/package.json
COPY packages/db/package.json ./packages/db/package.json
COPY packages/services/package.json ./packages/services/package.json

RUN npm ci --include=dev

COPY . .

RUN npm run build && mkdir -p /app/data

ENV NODE_ENV=production

VOLUME ["/app/data"]
EXPOSE 3000

CMD ["npm", "start"]
