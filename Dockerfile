FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci
COPY tsconfig.base.json ./
COPY packages packages
RUN npm run build && npm prune --omit=dev -w @kwek/server -w @kwek/shared

# --chown: files that are private to their owner on the host must stay readable here.
# Node runs the TypeScript sources directly, so the server needs no build step.
FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production NODE_OPTIONS=--disable-warning=ExperimentalWarning
COPY --chown=node:node --from=build /app/package.json ./
COPY --chown=node:node --from=build /app/node_modules node_modules
COPY --chown=node:node --from=build /app/packages/shared packages/shared
COPY --chown=node:node --from=build /app/packages/server packages/server
COPY --chown=node:node --from=build /app/packages/client/dist packages/client/dist
# A new volume takes over the owner of this folder.
RUN mkdir -m 700 /data && chown node:node /data
USER node
EXPOSE 8080
CMD ["node", "packages/server/src/main.ts"]
