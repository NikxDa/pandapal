FROM node:26.15.1-bookworm AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY astro.config.mjs tsconfig.json ./
COPY public ./public
COPY src ./src
COPY drizzle ./drizzle

# Development
FROM base AS dev
ENV NODE_ENV=development HOST=0.0.0.0 PORT=4321 DATA_DIR=/data
RUN mkdir /data && chown -R node:node /app /data
USER node
EXPOSE 4321
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# Build
FROM base AS build
ARG BETTER_AUTH_URL
RUN npm run build && npm prune --omit=dev

# Production
FROM node:26.15.1-bookworm-slim AS production
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 DATA_DIR=/data
RUN mkdir /data && chown node:node /data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle
COPY package.json ./
USER node
EXPOSE 4321
CMD ["node", "dist/server/entry.mjs"]