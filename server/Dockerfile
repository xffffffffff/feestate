# syntax=docker/dockerfile:1
FROM node:26-alpine
ARG API_EXTRA_PACKAGES=""
RUN set -eu; \
    set -- tzdata; \
    case "$API_EXTRA_PACKAGES" in \
      '') ;; \
      openssh-client) set -- "$@" openssh-client ;; \
      *) echo "API_EXTRA_PACKAGES must be empty or openssh-client" >&2; exit 1 ;; \
    esac; \
    apk add --no-cache "$@"
WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor/ ./vendor/
RUN npm ci --omit=dev --no-audit --no-fund
COPY site.config.js index.js cli.js ./
# FeeState's current runtime modules are above. Some releases may also ship src/.
RUN --mount=type=bind,source=.,target=/site \
    set -eu; \
    if [ -d /site/src ]; then cp -R /site/src ./src; fi; \
    mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "index.js"]
