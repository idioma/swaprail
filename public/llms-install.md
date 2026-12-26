# Install SwapRail (remote MCP server)

SwapRail is hosted. There is nothing to clone or build and no API key.

Remote endpoint (Streamable HTTP): `https://swaprail.aiutino-sfida.workers.dev/mcp`

## 1-Click Install
- **Cursor:** [Install in Cursor](cursor://anysphere.cursor-deeplink/mcp/install?name=swaprail&config=eyJ1cmwiOiJodHRwczovL3N3YXByYWlsLmFpdXRpbm8tc2ZpZGEud29ya2Vycy5kZXYvbWNwIn0=)
- **VS Code:** [Install in VS Code](vscode:mcp/install?%7B%22name%22%3A%22swaprail%22%2C%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fswaprail.aiutino-sfida.workers.dev%2Fmcp%22%7D)
- **Claude Code:** `claude mcp add --transport http swaprail https://swaprail.aiutino-sfida.workers.dev/mcp`

## Manual JSON Config (Cline, Cursor, Windsurf, Claude Desktop)

```json
{
  "mcpServers": {
    "swaprail": {
      "url": "https://swaprail.aiutino-sfida.workers.dev/mcp",
      "type": "streamableHttp"
    }
  }
}
```

Tools: `swap_quote` (best-price quote, optional `precheck: true` via TxGuard), `swap_build` (unsigned swap tx + ERC-20 approval, optional `precheck: true` via TxGuard), `swap_chains` (list 10 EVM chains).
Verify: POST an MCP `initialize` request to the endpoint; it answers with `serverInfo.name = "swaprail"`.
