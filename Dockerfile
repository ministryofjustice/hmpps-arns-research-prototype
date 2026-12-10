FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY . .

FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine-runtime AS runtime

ENV NODE_ENV=production

WORKDIR /app

RUN chown appuser:appgroup /app

COPY --from=build --chown=appuser:appgroup /app /app

EXPOSE 3000

USER 2000

CMD ["node", "node_modules/.bin/govuk-prototype-kit", "serve"]