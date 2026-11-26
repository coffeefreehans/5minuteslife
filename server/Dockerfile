FROM node:20-alpine AS web-builder
WORKDIR /app/game
COPY game/package*.json ./
RUN npm ci
COPY game/ ./
# Empty VITE_ONLINE_API_URL means same-origin /api/* on this unified server!
ARG VITE_ONLINE_API_URL=""
ENV VITE_ONLINE_API_URL=$VITE_ONLINE_API_URL
RUN npm run build

FROM node:20-alpine
WORKDIR /app/server
COPY server/node-server.mjs ./
COPY --from=web-builder /app/game/dist ./public
RUN mkdir -p /app/server/data
ENV PORT=8787
ENV DATA_DIR=/app/server/data
EXPOSE 8787
CMD ["node", "node-server.mjs"]
