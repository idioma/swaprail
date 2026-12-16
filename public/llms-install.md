# Install SwapRail (remote MCP server)

SwapRail is hosted. There is nothing to clone or build and no API key.

Remote endpoint (Streamable HTTP): `https://swaprail.aiutino-sfida.workers.dev/mcp`

Example for clients that use an `mcpServers` config with remote URLs (Cline, Cursor):

    {
      "mcpServers": {
        "swaprail": {
          "url": "https://swaprail.aiutino-sfida.workers.dev/mcp",
          "type": "streamableHttp"
        }
      }
    }

Tools: `swap_quote` (best-price quote) and `swap_build` (unsigned swap transaction plus the ERC-20 approval needed). Chains: base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll, zksync.
Verify: POST an MCP `initialize` request to the endpoint; it answers with serverInfo name "swaprail".
