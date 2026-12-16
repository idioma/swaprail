# SwapRail

Non-custodial best-price token swaps on 10 EVM chains, for people and AI agents. **Remote MCP server, REST API and web app. No account, no API key.**

- Web app (Base): https://swaprail.aiutino-sfida.workers.dev
- **MCP endpoint (Streamable HTTP):** `https://swaprail.aiutino-sfida.workers.dev/mcp`
- Docs for agents: https://swaprail.aiutino-sfida.workers.dev/llms.txt
- Official MCP Registry: `dev.workers.aiutino-sfida.swaprail/swaprail`

## Repository contents (source code)
This repository contains the **server implementation**, not only documentation of the hosted service:
- `src/index.js`: the server source. It is the Cloudflare Worker behind the hosted endpoint (MCP `/mcp`, REST `/v1/quote` and `/v1/build`, web app assets). It implements the MCP methods, the KyberSwap aggregator routing and the 0.15% service fee.
- `stdio.mjs`: the same server running locally as an MCP server over **stdio** (reuses `src/index.js`, no dependencies, Node.js 20+).
- `Dockerfile`: builds an image that starts the stdio MCP server (`node stdio.mjs`).
- `wrangler.toml`: deployment config of the hosted Worker. `examples/swap-agent.mjs` is a sample client.

Run locally over stdio:
~~~
node stdio.mjs
~~~
Or with Docker:
~~~
docker build -t swaprail .
docker run -i --rm swaprail
~~~
Then send an MCP `initialize` JSON-RPC request on stdin. Optional env vars: `FEE_BPS`, `FEE_RECEIVER`, `CLIENT_ID` (defaults match the hosted service).

## Install in an MCP client
Add the remote server URL `https://swaprail.aiutino-sfida.workers.dev/mcp` (Streamable HTTP) to your client. See [llms-install.md](llms-install.md) for a config example.

## MCP tools

| Tool | Input | Output |
|---|---|---|
| `swap_quote` | `chain`, `tokenIn`, `tokenOut`, `amountIn` (base units) | best aggregated amountOut (net of fee), USD values, gas estimate, router |
| `swap_build` | + `sender`, optional `recipient`, `slippageBps` (default 50) | unsigned `tx` {to, data, value} and the ERC-20 `approval` needed, if any |

Example:
```
curl -X POST https://swaprail.aiutino-sfida.workers.dev/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"swap_quote","arguments":{"chain":"base","tokenIn":"native","tokenOut":"0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913","amountIn":"1000000000000000"}}}'
```

Claude Desktop / MCP clients that support remote servers can add the URL above directly.

## REST
- `GET /v1/quote?chain=base&tokenIn=native&tokenOut=<address>&amountIn=<base units>`
- `POST /v1/build` JSON `{chain, tokenIn, tokenOut, amountIn, sender, recipient?, slippageBps?}`
- `GET /v1/info`

Chains: base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll, zksync. Use token addresses or `native` for the gas token.

## Fees
A 0.15% service fee on the output of each executed swap is taken inside the swap transaction by the aggregator router and paid to the operator's address. Quotes already show the net amount. No fee is charged for quotes or when a swap is not executed. Routing engine: KyberSwap Aggregator (0% protocol fee).

## Safety
SwapRail never holds funds or keys. It returns unsigned calldata; the user or agent wallet signs and sends it. Always check token addresses, amounts and slippage before signing. Not financial advice.

License: MIT
