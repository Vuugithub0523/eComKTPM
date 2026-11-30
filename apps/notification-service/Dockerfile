FROM node:22-alpine AS build
WORKDIR /workspace
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @ecom/notification-service build

FROM node:22-alpine
WORKDIR /workspace
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/notification-service/package.json apps/notification-service/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --prod --filter @ecom/notification-service --frozen-lockfile
COPY --from=build /workspace/apps/notification-service/dist apps/notification-service/dist
WORKDIR /workspace/apps/notification-service
EXPOSE 3002
CMD ["node", "dist/main.js"]
