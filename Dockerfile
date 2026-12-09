# syntax=docker/dockerfile:1
# Stage 1 builds the static export (and runs the rule regression tests).
# Stage 2 is an unprivileged nginx that serves out/ on :8080.
ARG NODE_IMAGE=node:26-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
# @site-kit/admin is installed from a packed tarball (file:vendor/…), so npm ci needs it first.
COPY vendor ./vendor
RUN npm ci --no-audit --no-fund
COPY . .
# Public values only: NEXT_PUBLIC_* is inlined into the client bundle.
ARG NEXT_PUBLIC_SITE_URL=https://feestate.com
ARG NEXT_PUBLIC_ANALYTICS_SRC=
ARG NEXT_PUBLIC_ANALYTICS_DOMAIN=
ARG NEXT_PUBLIC_FEEDBACK_URL=
ARG NEXT_PUBLIC_WAITLIST_URL=
ARG NEXT_PUBLIC_ALERTS_URL=
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_API_BASE=/api
ARG NEXT_PUBLIC_SUPPORT_EMAIL=
ARG NEXT_PUBLIC_SELLER_NAME=
ARG NEXT_PUBLIC_SELLER_DETAILS=
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_ANALYTICS_SRC=$NEXT_PUBLIC_ANALYTICS_SRC \
    NEXT_PUBLIC_ANALYTICS_DOMAIN=$NEXT_PUBLIC_ANALYTICS_DOMAIN \
    NEXT_PUBLIC_FEEDBACK_URL=$NEXT_PUBLIC_FEEDBACK_URL \
    NEXT_PUBLIC_WAITLIST_URL=$NEXT_PUBLIC_WAITLIST_URL \
    NEXT_PUBLIC_ALERTS_URL=$NEXT_PUBLIC_ALERTS_URL \
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY \
    NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE \
    NEXT_PUBLIC_SUPPORT_EMAIL=$NEXT_PUBLIC_SUPPORT_EMAIL \
    NEXT_PUBLIC_SELLER_NAME=$NEXT_PUBLIC_SELLER_NAME \
    NEXT_PUBLIC_SELLER_DETAILS=$NEXT_PUBLIC_SELLER_DETAILS \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=1024
# A failing rule regression test fails the build; the running container is untouched.
RUN npm test && npm run build

FROM ${NGINX_IMAGE}
LABEL com.feestate.managed="true"
USER root
RUN apk add --no-cache tzdata
USER 101
COPY deploy/nginx/container.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
