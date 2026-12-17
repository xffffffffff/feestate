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
# The site's own server modules (routes, email layout). Keep the folder even when it is empty.
COPY src/ ./src/
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "index.js"]
