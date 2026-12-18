# Servizio di gioco Treputium (Fantasy, Academy con account). Solo backend: il sito statico lo serve Caddy.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY backend ./backend
COPY engine ./engine
COPY fantasy ./fantasy
COPY turbo ./turbo
COPY assets ./assets
COPY area-riservata ./area-riservata
RUN mkdir /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8080
ENV HOST=0.0.0.0 PORT=8080 TRUST_PROXY=1
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "backend/server.mjs"]
