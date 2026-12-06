FROM node:20-alpine
LABEL io.modelcontextprotocol.server.name="io.github.pcchbdhwu/agy-hive-studio"
WORKDIR /app
COPY . /app
ENTRYPOINT ["node", "server/hive-mcp-server.mjs"]
