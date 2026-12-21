# Chef Identity Hospitality Academy (CIHA): website + back office
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/data

WORKDIR /app

# Install dependencies first (better layer caching)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit && npm cache clean --force

# App source
COPY server.js ./
COPY lib/ ./lib/
COPY content/ ./content/
COPY views/ ./views/
COPY public/ ./public/
COPY admin/ ./admin/

# Content, uploads, users and history live in a volume so they survive rebuilds
RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null || exit 1

CMD ["node", "server.js"]
