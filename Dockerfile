FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY server/prisma ./server/prisma
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run setup:ocr

FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 openssl ca-certificates && rm -rf /var/lib/apt/lists/* && useradd --create-home --uid 10001 docsift
WORKDIR /app
COPY processor/requirements.lock ./processor/
RUN pip install --no-cache-dir -r processor/requirements.lock
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app /app
ENV NODE_ENV=production STORAGE=s3 PORT=10000 TESSDATA_PREFIX=/app/.local/tessdata PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER docsift
EXPOSE 10000
CMD ["node","scripts/start-production.mjs"]
