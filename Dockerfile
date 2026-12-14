# syntax=docker/dockerfile:1
#
# Production image (adapter-node). Two targets:
#   docker build -t saasforge .                         → slim runtime image (default)
#   docker build --target tools -t saasforge-tools .     → same code + dev tooling for
#                                                          migrations and maintenance scripts
#
# Canonical URLs in the prerendered marketing pages use APP_URL at build time:
#   docker build --build-arg APP_URL=https://app.example.com -t saasforge .

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM deps AS build
ARG APP_URL=http://localhost:3000
ENV APP_URL=$APP_URL
COPY . .
RUN npm run build

# Migrations, seeding and cleanup need tsx and the TypeScript sources.
#   docker run --rm --env-file .env saasforge-tools                          (npm run db:migrate)
#   docker run --rm --env-file .env saasforge-tools npm run maintenance:cleanup
FROM build AS tools
ENV NODE_ENV=production
CMD ["npm", "run", "db:migrate"]

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
# Only the four runtime dependencies; the app bundle contains everything else.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/build ./build
# Used at startup to warn about pending migrations.
COPY --from=build /app/drizzle ./drizzle
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
	CMD wget -qO- http://127.0.0.1:3000/api/health > /dev/null || exit 1
CMD ["node", "build"]
