FROM node:24-bookworm-slim AS build
WORKDIR /game
COPY package*.json ./
COPY vendor ./vendor
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
FROM node:24-bookworm-slim
WORKDIR /game
COPY --from=build /game/node_modules ./node_modules
COPY --from=build /game/dist ./dist
COPY shared ./shared
COPY server/city.mjs server/config.mjs server/safe.mjs server/accounts.mjs server/confessions.mjs server/firebase-accounts.mjs server/lan-tls.mjs server/phone.mjs server/room-media.mjs server/scooter.mjs ./server/
COPY server/http ./server/http
COPY server/ws ./server/ws
COPY server/game ./server/game
COPY server/rail ./server/rail
RUN mkdir /data && chown node:node /data
USER node
ENV RESIDENTS_FILE=/data/residents.json
EXPOSE 2567
CMD ["node","server/city.mjs","--http"]
