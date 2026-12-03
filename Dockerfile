# syntax=docker/dockerfile:1

# --- Base dependencies ---
FROM node:22-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

# --- Target: Production Web Frontend (Node / Vite Preview, no Nginx) ---
FROM base AS web
ARG VITE_SERVER_PORT=2567
ARG VITE_WS_URL=
ENV VITE_SERVER_PORT=${VITE_SERVER_PORT}
ENV VITE_WS_URL=${VITE_WS_URL}

RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

EXPOSE 5173
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.VITE_PORT||5173;fetch('http://127.0.0.1:'+p).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["sh", "-c", "npx vite preview --host 0.0.0.0 --port ${VITE_PORT:-5173}"]

# --- Target: Production Colyseus Multiplayer Server ---
FROM base AS server
ENV NODE_ENV=production
RUN npm ci --omit=dev && npm install -g tsx@4
COPY server ./server
COPY src/engine ./src/engine
COPY src/multiplayer ./src/multiplayer

EXPOSE 2567
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.SERVER_PORT||process.env.PORT||process.env.VITE_SERVER_PORT||2567;fetch('http://127.0.0.1:'+p+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["tsx", "server/index.ts"]
