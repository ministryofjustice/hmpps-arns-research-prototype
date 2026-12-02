FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine AS build

ENV NODE_ENV=development

WORKDIR /app

RUN apk add --no-cache make python3

COPY package*.json ./

RUN npm install

COPY . .

RUN chmod +x start.sh

FROM ghcr.io/ministryofjustice/hmpps-node:26-alpine-runtime

ENV NODE_ENV=development

WORKDIR /app

COPY --from=build --chown=appuser:appgroup /app /app

EXPOSE 3000
USER 2000

CMD ["./start.sh"]