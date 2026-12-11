FROM node:24-alpine
LABEL org.opencontainers.image.licenses="MIT"
WORKDIR /relay
COPY --chown=node:node LICENSE server.mjs ./
COPY --chown=node:node web/ ./web/
USER node
EXPOSE 8080
ENTRYPOINT ["node", "/relay/server.mjs"]
