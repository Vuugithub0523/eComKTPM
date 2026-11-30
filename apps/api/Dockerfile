FROM node:22-alpine AS build
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @ecom/api build

FROM node:22-alpine
WORKDIR /workspace
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --prod --filter @ecom/api --frozen-lockfile
COPY --from=build /workspace/apps/api/dist apps/api/dist
WORKDIR /workspace/apps/api
EXPOSE 3001
CMD ["sh", "-c", "node dist/shared/migrations/migrate.js && node dist/main.js"]
