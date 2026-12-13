FROM node:24-alpine
ARG RELAY_VERSION=development
LABEL org.opencontainers.image.licenses="MIT"
LABEL org.opencontainers.image.version="${RELAY_VERSION}"
WORKDIR /relay
COPY --chown=node:node LICENSE server.mjs ./
COPY --chown=node:node web/ ./web/
# Seed the named volume with a directory owned by the unprivileged relay user.
RUN mkdir -m 0700 /relay/data && touch /relay/data/.keep && chown -R node:node /relay/data
ENV GRIDEA_RELAY_DATA_DIR=/relay/data
ENV GRIDEA_RELAY_VERSION=${RELAY_VERSION}
USER node
EXPOSE 8080
ENTRYPOINT ["node", "/relay/server.mjs"]
