---
name: swaprail
version: 0.2.0
description: Non-custodial best-price token swaps across 10 EVM chains (Base, Arbitrum, Ethereum, Optimism, Polygon, BSC, Avalanche, Linea, Scroll, zkSync) via MCP or REST. No API key. Optional TxGuard pre-sign safety precheck.
homepage: https://swaprail.aiutino-sfida.workers.dev
---

# SwapRail Agent Skill

Use SwapRail whenever an agent or user needs a best-price EVM token swap quote or ready-to-sign unsigned swap calldata without custody or API keys.

## Quick Install (1-Click MCP)

- **Cursor (1-click):** [Install SwapRail in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=swaprail&config=eyJ1cmwiOiJodHRwczovL3N3YXByYWlsLmFpdXRpbm8tc2ZpZGEud29ya2Vycy5kZXYvbWNwIn0=)
- **VS Code (1-click):** [Install SwapRail in VS Code](vscode:mcp/install?%7B%22name%22%3A%22swaprail%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fswaprail.aiutino-sfida.workers.dev%2Fmcp%22%7D)
- **Claude Code CLI:** `claude mcp add --transport http swaprail https://swaprail.aiutino-sfida.workers.dev/mcp`
- **Remote Streamable HTTP endpoint:** `https://swaprail.aiutino-sfida.workers.dev/mcp`

## Tools

1. `swap_chains` — List the 10 supported EVM chains (`base`, `arbitrum`, `ethereum`, `optimism`, `polygon`, `bsc`, `avalanche`, `linea`, `scroll`, `zksync`).
2. `swap_quote` — Best-price quote net of the 0.15% swap fee. Pass `precheck: true` to automatically run a free TxGuard token safety check on `tokenOut`.
3. `swap_build` — Unsigned `{ to, data, value }` transaction + ERC-20 `approval` object. Pass `precheck: true` to simulate the built tx with TxGuard before signing.

## Recommended Safe-Swap Workflow

1. Call `swap_quote` with `precheck: true` to inspect the net output amount and TxGuard token safety verdict.
2. Call `swap_build` with `sender`, `slippageBps`, and `precheck: true` to receive unsigned calldata plus a TxGuard pre-sign simulation verdict.
3. For full signed forensic reports (GoPlus audit, DEX liquidity, USD-at-risk, EIP-191 receipt), call TxGuard directly at `https://txguard.aiutino-sfida.workers.dev/v1/guard-report` (0.01 USDC via x402).
4. Sign and broadcast from the user's own wallet (SwapRail is strictly non-custodial).

## Discovery
- OpenAPI 3.1: https://swaprail.aiutino-sfida.workers.dev/openapi.json
- APIs.json 0.18: https://swaprail.aiutino-sfida.workers.dev/apis.json
- Agent Card: https://swaprail.aiutino-sfida.workers.dev/.well-known/agent-card.json
- LLMs.txt: https://swaprail.aiutino-sfida.workers.dev/llms.txt
- Companion Pre-Sign Firewall: https://txguard.aiutino-sfida.workers.dev/llms.txt
