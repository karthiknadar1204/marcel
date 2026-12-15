FROM oven/bun:1.3.3-slim@sha256:5d55d9702e1c634a931f048d0ec84d35583450d6059327cb88d82edd55068556 AS bun
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates zip && rm -rf /var/lib/apt/lists/* && corepack enable && mkdir /work && chown node:node /work
COPY run.mjs runtime.mjs /opt/marcel/
WORKDIR /work
VOLUME ["/work"]
USER node
ENTRYPOINT ["node", "/opt/marcel/run.mjs"]
