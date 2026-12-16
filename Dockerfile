# SwapRail MCP server image (stdio transport), e.g. for Glama inspection/builds or container users.
# No dependencies to install: plain Node.js 20+.
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY stdio.mjs ./
ENV NODE_ENV=production
USER node
# MCP over stdio: send JSON-RPC (initialize, tools/list, tools/call) on stdin, responses on stdout.
ENTRYPOINT ["node", "stdio.mjs"]
