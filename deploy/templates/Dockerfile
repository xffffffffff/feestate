# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:26-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1024
# Local file dependencies (including vendored tarballs) must exist before npm ci.
COPY . .
RUN npm ci --no-audit --no-fund && npm test && npm run build

FROM ${NGINX_IMAGE}
USER root
RUN apk add --no-cache tzdata
USER 101
COPY deploy/nginx/container.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
