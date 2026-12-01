ARG NODE_IMAGE=node:24-alpine3.24

FROM ${NODE_IMAGE} AS api-deps

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/node-telemetry/package.json packages/node-telemetry/package.json

RUN npm ci --include-workspace-root --workspace=api --workspace=@ratingo/node-telemetry --no-audit --no-fund


FROM ${NODE_IMAGE} AS api-build

WORKDIR /app

COPY --from=api-deps /app ./
COPY . .

RUN npm run build --workspace=api


FROM ${NODE_IMAGE} AS api-runtime-deps

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/node-telemetry/package.json packages/node-telemetry/package.json

RUN npm ci --omit=dev --include-workspace-root --workspace=api --no-audit --no-fund


FROM ${NODE_IMAGE} AS web-deps

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/storefront/package.json apps/storefront/package.json
COPY apps/selfhost-setup/package.json apps/selfhost-setup/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/web-core/package.json packages/web-core/package.json
COPY packages/api-contract/package.json packages/api-contract/package.json
COPY packages/node-telemetry/package.json packages/node-telemetry/package.json

RUN npm ci --include-workspace-root --workspace=storefront --workspace=selfhost-setup --no-audit --no-fund


FROM ${NODE_IMAGE} AS web-build

WORKDIR /app

ARG RATINGO_REVISION
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_API_URL=/ \
    NEXT_PUBLIC_APP_URL=https://ratingo-site-url.invalid \
    API_PROXY_ORIGIN=http://127.0.0.1:3001 \
    RAILWAY_GIT_COMMIT_SHA=${RATINGO_REVISION}

COPY --from=web-deps /app ./
COPY . .

RUN npm run build --workspace=storefront && npm run build --workspace=selfhost-setup

RUN cd apps/storefront/.next/standalone/apps/storefront/.next \
    && grep -rlF 'ratingo-site-url.invalid' . | while read -r file; do \
         mkdir -p "/site-originals/$(dirname "$file")" && cp "$file" "/site-originals/$file"; \
       done \
    && cd /app/apps/storefront/.next/static \
    && grep -rlF 'ratingo-site-url.invalid' . | while read -r file; do \
         mkdir -p "/site-originals/static/$(dirname "$file")" && cp "$file" "/site-originals/static/$file"; \
       done


FROM ${NODE_IMAGE} AS launcher-build

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/selfhost/package.json apps/selfhost/package.json

RUN npm ci --workspace=selfhost --no-audit --no-fund

COPY tsconfig.json ./
COPY apps/selfhost ./apps/selfhost

RUN npm run build --workspace=selfhost


FROM ${NODE_IMAGE} AS runner

RUN apk add --no-cache tini postgresql18 postgresql18-contrib redis

ENV NODE_ENV=production \
    RATINGO_APP_DIR=/app \
    RATINGO_DATA_DIR=/data

WORKDIR /app

COPY --from=api-runtime-deps /app ./api
COPY --from=api-build /app/apps/api/dist ./api/apps/api/dist
COPY --from=api-build /app/packages/node-telemetry/dist ./api/packages/node-telemetry/dist
COPY apps/api/drizzle.config.js ./api/apps/api/drizzle.config.js
COPY apps/api/drizzle_v2 ./api/apps/api/drizzle_v2

COPY --from=web-build --chown=node:node /app/apps/storefront/.next/standalone ./site
COPY --from=web-build --chown=node:node /app/apps/storefront/.next/static ./site/apps/storefront/.next/static
COPY --from=web-build --chown=node:node /app/apps/storefront/public ./site/apps/storefront/public
COPY --from=web-build /site-originals ./site-originals
COPY --from=web-build /app/apps/selfhost-setup/dist ./setup-page

COPY --from=launcher-build /app/apps/selfhost/dist ./selfhost

RUN printf '#!/bin/sh\nexec node /app/selfhost/cli.js "$@"\n' > /usr/local/bin/ratingo \
    && chmod +x /usr/local/bin/ratingo

VOLUME /data
EXPOSE 8080
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=5s --start-period=2m --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/api/health || wget -q -O /dev/null http://127.0.0.1:8080/setup/status || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "/app/selfhost/main.js"]
