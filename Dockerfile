FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine AS build

WORKDIR /app

RUN npm install -g npm@12

COPY package*.json ./

RUN npm ci --no-audit --no-fund

COPY . .

FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine-runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build --chown=appuser:appgroup /app /app

EXPOSE 3000

USER appuser

CMD ["node", "node_modules/.bin/govuk-prototype-kit", "serve"]