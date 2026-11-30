FROM node:22-alpine AS build
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @ecom/web build

FROM node:22-alpine
WORKDIR /workspace/apps/web
ENV NODE_ENV=production
RUN corepack enable
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --prod --filter @ecom/web --frozen-lockfile
COPY --from=build /workspace/apps/web/.next apps/web/.next
COPY --from=build /workspace/apps/web/next.config.mjs apps/web/next.config.mjs
WORKDIR /workspace/apps/web
EXPOSE 3000
CMD ["pnpm", "start"]
