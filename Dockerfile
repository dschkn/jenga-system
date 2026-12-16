FROM node:24.24.0-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY build.js ./
COPY web web
COPY apps apps
COPY packages packages
RUN npm run build && npm prune --omit=dev
FROM node:24.24.0-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY apps/api apps/api
COPY db db
COPY package.json .
ENV HOST=0.0.0.0 NODE_ENV=production
USER node
EXPOSE 3300
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:3300/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","apps/api/server.js"]
