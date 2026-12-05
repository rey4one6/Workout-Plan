# Workout Plan - a self-hosted workout tracker (TypeScript).
# Multi-stage: build the TypeScript, ship only the compiled
# server, the static face, and the carried seed state. The
# runtime image has no dev dependencies and no source.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.server.json tsconfig.client.json ./
COPY src ./src
COPY static ./static
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data
COPY --from=build /app/dist ./dist
COPY --from=build /app/static ./static
COPY data-seed ./data-seed
EXPOSE 8080
CMD ["node", "dist/server/server.js"]
