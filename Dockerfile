# syntax=docker/dockerfile:1
# Stage 1 builds the static export (and runs the rule regression tests).
# Stage 2 is an unprivileged nginx that serves out/ on :8080.
ARG NODE_IMAGE=node:26-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=1024
COPY package.json package-lock.json ./
# @site-kit/admin is installed from a packed tarball (file:vendor/…), so npm ci needs it first.
COPY vendor ./vendor
RUN npm ci --no-audit --no-fund
# build.sh stages .env.production and may add a second, site-configured IndexNow file.
# The source regression test checks the single committed key. Serve both keys below.
COPY --exclude=public/*.txt . .
COPY public/7dca9709f82e6412dff4ce915061f477.txt ./public/
RUN npm test && npm run build

FROM ${NGINX_IMAGE}
USER root
RUN apk add --no-cache tzdata
USER 101
COPY deploy/nginx/container.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
COPY public/*.txt /usr/share/nginx/html/
