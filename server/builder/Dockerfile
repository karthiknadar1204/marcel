FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS node24
FROM oven/bun:1.3.3-slim@sha256:5d55d9702e1c634a931f048d0ec84d35583450d6059327cb88d82edd55068556 AS bun
FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS base
FROM base AS tracing
COPY telemetry/package*.json /opt/marcel/telemetry/
RUN cd /opt/marcel/telemetry && npm ci --omit=dev --no-audit --no-fund
COPY telemetry/tracing.cjs /opt/marcel/telemetry/
RUN cd /opt/marcel/telemetry && npm run bundle
FROM base
COPY --from=node24 /usr/local/bin/node /opt/node24/bin/node
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates zip && rm -rf /var/lib/apt/lists/* && corepack enable && mkdir /work && chown node:node /work
COPY --from=tracing /opt/marcel/tracing.cjs /opt/marcel/
COPY cache.mjs workspace.mjs run.mjs runtime.mjs observe.mjs /opt/marcel/
WORKDIR /work
VOLUME ["/work"]
USER node
ENTRYPOINT ["node", "/opt/marcel/run.mjs"]
