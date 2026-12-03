FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine AS build

WORKDIR /app

RUN apk add --no-cache make python3

COPY package*.json ./

RUN npm install

COPY . .

FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine-runtime

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build --chown=appuser:appgroup /app /app

EXPOSE 3000
USER 2000

CMD ["node", "node_modules/.bin/govuk-prototype-kit", "serve"]