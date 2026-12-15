FROM oven/bun:1.3.3-debian@sha256:3da1c52799fc527af4c5969876734cbaddbf3e49479c601cfebdb0d7cbcc61b4 AS bun
FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN corepack enable && mkdir /work && chown node:node /work
COPY run.mjs /opt/marcel/run.mjs
WORKDIR /work
VOLUME ["/work"]
USER node
ENTRYPOINT ["node", "/opt/marcel/run.mjs"]
