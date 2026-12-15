FROM oven/bun:1.3.3-alpine@sha256:d2bc1fbc3afcd3d70afc2bb2544235bf559caae2a3084e9abed126e233797511 AS bun
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN apk add --no-cache tar && corepack enable && mkdir /work && chown node:node /work
COPY run.mjs /opt/marcel/run.mjs
WORKDIR /work
VOLUME ["/work"]
USER node
ENTRYPOINT ["node", "/opt/marcel/run.mjs"]
