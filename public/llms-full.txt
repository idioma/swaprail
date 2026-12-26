# SwapRail

Non-custodial best-price token swaps on 10 EVM chains, for people and AI agents. **Remote MCP server, REST API and web app. No account, no API key.**

- Web app (Base): https://swaprail.aiutino-sfida.workers.dev
- **MCP endpoint (Streamable HTTP):** `https://swaprail.aiutino-sfida.workers.dev/mcp`
- **OpenAPI 3.1:** https://swaprail.aiutino-sfida.workers.dev/openapi.json
- **APIs.json 0.18:** https://swaprail.aiutino-sfida.workers.dev/apis.json
- **Agent docs & skill:** https://swaprail.aiutino-sfida.workers.dev/llms.txt · https://swaprail.aiutino-sfida.workers.dev/skill.md
- **Official MCP Registry:** `dev.workers.aiutino-sfida.swaprail/swaprail`
- **Companion Pre-Sign Firewall:** [TxGuard](https://txguard.aiutino-sfida.workers.dev) (optional `precheck: true` built into `swap_quote` & `swap_build`)

## 1-Click MCP Install

- **Cursor:** [Install SwapRail in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=swaprail&config=eyJ1cmwiOiJodHRwczovL3N3YXByYWlsLmFpdXRpbm8tc2ZpZGEud29ya2Vycy5kZXYvbWNwIn0=)
- **VS Code:** [Install SwapRail in VS Code](vscode:mcp/install?%7B%22name%22%3A%22swaprail%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fswaprail.aiutino-sfida.workers.dev%2Fmcp%22%7D)
- **Claude Code:** `claude mcp add --transport http swaprail https://swaprail.aiutino-sfida.workers.dev/mcp`

Or add to your `mcpServers` JSON config (see [llms-install.md](llms-install.md)).

## MCP Tools

| Tool | Input | Output |
|---|---|---|
| `swap_quote` | `chain`, `tokenIn`, `tokenOut`, `amountIn` (wei), optional `precheck` | Best aggregated `amountOut` (net of 0.15% fee), USD values, gas estimate, router, TxGuard safety metadata (+ live token check if `precheck: true`) |
| `swap_build` | + `sender`, optional `recipient`, `slippageBps` (default 50), `precheck` | Unsigned `tx` `{from, to, data, value}`, ERC-20 `approval` if needed, TxGuard `preflight` (+ live tx verdict if `precheck: true`) |
| `swap_chains` | *(none)* | All 10 supported EVM chains with `chainId`, `nativeSymbol`, and fee bps |

Example:
```bash
curl -X POST https://swaprail.aiutino-sfida.workers.dev/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"swap_quote","arguments":{"chain":"base","tokenIn":"native","tokenOut":"0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913","amountIn":"1000000000000000","precheck":true}}}'
```

## REST API
- `GET /v1/quote?chain=base&tokenIn=native&tokenOut=<address>&amountIn=<wei>&precheck=true`
- `POST /v1/build` JSON `{chain, tokenIn, tokenOut, amountIn, sender, recipient?, slippageBps?, precheck?}`
- `GET /v1/chains` · `GET /v1/info` · `GET /health`
- `GET /openapi.json` · `GET /apis.json` · `GET /.well-known/apis.json`

Supported chains: `base`, `arbitrum`, `ethereum`, `optimism`, `polygon`, `bsc`, `avalanche`, `linea`, `scroll`, `zksync`.

## Repository Contents & Local Run
- `src/index.js`: Cloudflare Worker implementing MCP `/mcp`, REST `/v1/*`, OpenAPI, APIs.json, KyberSwap routing, 0.15% service fee, and optional TxGuard precheck.
- `stdio.mjs`: Local stdio MCP server (reuses `src/index.js`, zero dependencies, Node.js 20+).
- `Dockerfile` & `smithery.yaml`: Containerized stdio MCP server.
- `test/swaprail.test.mjs`: Unit & integration tests (`npm test`).

Run locally over stdio or test:
```bash
npm test
node stdio.mjs
```

## Fees & Custody
SwapRail is strictly non-custodial. A **0.15%** (`15 bps`) service fee on the swap output is taken on-chain inside the aggregator router only when a swap executes. Quotes already reflect the net output amount. Calling quotes, builds, or MCP tools is free.
