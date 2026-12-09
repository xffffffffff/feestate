FROM node:26-alpine
LABEL com.feestate.managed="true"
RUN apk add --no-cache tzdata
WORKDIR /app
COPY package.json package-lock.json ./
COPY vendor ./vendor
RUN npm ci --omit=dev --no-audit --no-fund
COPY index.js cli.js site.config.js ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8787
CMD ["node", "index.js"]
