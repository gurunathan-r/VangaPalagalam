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
COPY server/scooter.mjs server/show.mjs server/phone.mjs server/arena-site.mjs server/accounts.mjs server/confessions.mjs server/firebase-accounts.mjs server/city.mjs server/lan-tls.mjs server/room-media.mjs server/concert-site.mjs ./server/
COPY server/rail ./server/rail
RUN mkdir /data && chown node:node /data
USER node
ENV RESIDENTS_FILE=/data/residents.json
EXPOSE 2567
CMD ["node","server/city.mjs","--http"]
