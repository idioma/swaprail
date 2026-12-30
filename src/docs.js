// SwapRail Interactive Human & Agent Documentation (GET /docs)
import { VERSION, USDC_BASE, FACILITATOR, TXGUARD_BASE } from "./index.js";

export function buildDocsHtml(env, origin, allX402, payTo) {
  const rows = allX402.map((R) =>
    "<tr><td><code>POST " + R.path + "</code></td><td><strong>$" + R.priceUsd + "</strong> USDC" + (R.credits ? " <span class='mut'>(" + R.credits + " cr)</span>" : "") + "</td><td>" + R.descr + "</td></tr>"
  ).join("");

  const jsSnippet = [
    "import { wrapFetchWithPayment, x402Client } from '@x402/fetch';",
    "import { ExactEvmScheme } from '@x402/evm/exact/client';",
    "import { privateKeyToAccount } from 'viem/accounts';",
    "",
    "// npm install @x402/fetch @x402/evm @x402/core viem",
    "const wallet = privateKeyToAccount(process.env.EVM_PRIVATE_KEY);",
    "const client = new x402Client().register('eip155:8453', new ExactEvmScheme(wallet));",
    "const fetchPay = wrapFetchWithPayment(fetch, client);",
    "",
    "const res = await fetchPay('" + origin + "/v1/safe-build', {",
    "  method: 'POST',",
    "  headers: { 'content-type': 'application/json' },",
    "  body: JSON.stringify({",
    "    chain: 'base', tokenIn: 'native', tokenOut: '" + USDC_BASE + "',",
    "    amountIn: '10000000000000000', sender: wallet.address",
    "  })",
    "});",
    "console.log(await res.json());"
  ].join("\n");

  const creditSnippet = [
    "# 1. Buy 600 credits ($1.00 USDC via x402) -> returns { apiKey: \"srk_...\" }",
    "# 2. Call any micro-endpoint with X-SwapRail-Key (no per-call wallet signing):",
    "curl -s -X POST " + origin + "/v1/encode-call \\",
    "  -H 'content-type: application/json' \\",
    "  -H 'X-SwapRail-Key: srk_your_key' \\",
    "  -d '{\"chain\":\"base\",\"op\":\"erc20_revoke\",\"token\":\"" + USDC_BASE + "\",\"spender\":\"0x6131B5fae19EA4f9D964eAc0408E4408b66337b5\"}' | jq .",
    "",
    "# 3. Check remaining balance:",
    "curl -s " + origin + "/v1/credit-balance -H 'X-SwapRail-Key: srk_your_key' | jq ."
  ].join("\n");

  const skillsSnippet = [
    "# Install SwapRail agent skills via skills.sh:",
    "npx skills add idioma/swaprail",
    "",
    "# Drop-in TypeScript adapters (supports both x402 & X-SwapRail-Key):",
    "# - adapters/agentkit-swaprail-provider.ts (Coinbase AgentKit)",
    "# - adapters/vercel-ai-swaprail.ts (Vercel AI SDK)"
  ].join("\n");

  const pySnippet = [
    "import os, asyncio",
    "from eth_account import Account",
    "from x402 import x402Client",
    "from x402.http.clients import x402HttpxClient",
    "from x402.mechanisms.evm import EthAccountSigner",
    "from x402.mechanisms.evm.exact.register import register_exact_evm_client",
    "",
    "async def main():",
    "    client = x402Client()",
    "    register_exact_evm_client(client, EthAccountSigner(Account.from_key(os.environ[\"EVM_PRIVATE_KEY\"])))",
    "    async with x402HttpxClient(client) as http:",
    "        r = await http.post(\"" + origin + "/v1/encode-call\", json={",
    "            \"chain\": \"base\", \"op\": \"erc20_revoke\",",
    "            \"token\": \"" + USDC_BASE + "\", \"spender\": \"0x6131B5fae19EA4f9D964eAc0408E4408b66337b5\"",
    "        })",
    "        print(r.json())",
    "",
    "asyncio.run(main())"
  ].join("\n");

  const curlSnippet = [
    "# Free: list supported chains",
    "curl -s " + origin + "/v1/chains | jq .",
    "",
    "# Paid x402 challenge (returns HTTP 402 + PAYMENT-REQUIRED header)",
    "curl -i -s -X POST " + origin + "/v1/credit-pass -H 'content-type: application/json' -d '{}'"
  ].join("\n");

  const mcpSnippet = JSON.stringify({ mcpServers: { swaprail: { type: "streamable-http", url: origin + "/mcp" } } }, null, 2);

  const a2aSnippet = [
    "curl -s -X POST " + origin + "/a2a -H 'content-type: application/json' -d '" + JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "message/send",
      params: { message: { kind: "message", role: "user", messageId: "m1", parts: [{ kind: "data", data: { skill: "swap_encode_call", chain: "base", op: "weth_wrap", amount: "1000000000000000" } }] } }
    }) + "' | jq ."
  ].join("\n");

  const html = [
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
    "<title>SwapRail v" + VERSION + " — Interactive API, x402, Credit Pass, MCP &amp; A2A Docs</title>",
    "<style>:root{--bg:#0b0f17;--card:#121926;--b:#233046;--fg:#e8eef7;--mut:#94a3b8;--acc:#38bdf8}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}main{max-width:980px;margin:0 auto;padding:28px 20px 64px}h1,h2,h3{line-height:1.25;margin-top:28px}h1{margin-top:0;font-size:2rem}a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}.hero{background:linear-gradient(135deg,#111b2e,#0f172a);border:1px solid var(--b);border-radius:14px;padding:24px;margin-bottom:22px}.badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.badge{background:#182438;border:1px solid var(--b);padding:4px 10px;border-radius:999px;font-size:12px;color:#cbd5e1}.card{background:var(--card);border:1px solid var(--b);border-radius:12px;padding:18px 20px;margin:16px 0}table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border-bottom:1px solid var(--b);padding:10px 8px;text-align:left;vertical-align:top}th{color:var(--mut);font-size:12px;text-transform:uppercase;letter-spacing:.04em}pre{background:#090d14;border:1px solid #1e293b;border-radius:8px;padding:14px;overflow:auto;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.92em}.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.tab{background:#182438;color:var(--fg);border:1px solid var(--b);border-radius:8px;padding:6px 12px;cursor:pointer;font-size:13px}.tab.active{background:var(--acc);color:#06111c;border-color:var(--acc);font-weight:600}.panel{display:none}.panel.active{display:block}.btn{background:var(--acc);color:#06111c;border:none;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer;font-size:13px}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}select,input{background:#090d14;color:var(--fg);border:1px solid var(--b);border-radius:8px;padding:8px 10px;font-size:13px}.mut{color:var(--mut);font-size:13px}</style>",
    "</head><body><main>",
    "<div class='hero'><h1>SwapRail API &amp; x402 Docs <span style='font-size:1rem;color:var(--acc)'>v" + VERSION + "</span></h1>",
    "<p>The canonical public URL is https://swaprail.txguard.app. The previous URL https://swaprail.aiutino-sfida.workers.dev still works with the same service, prices, and credits.</p>",
    "<p>Non-custodial best-price EVM token swaps across 10 chains, ultra-fast deterministic ABI calldata encoding, batch token pricing, prepaid <strong>Credit Pass</strong> (<code>X-SwapRail-Key</code>), and live <a href='" + TXGUARD_BASE + "'>TxGuard</a> pre-sign safety — via <strong>REST</strong>, <strong>x402 v2</strong> (Base USDC), <strong>MCP</strong>, <strong>A2A v0.1</strong>, and <code>npx skills add idioma/swaprail</code>.</p>",
    "<div class='badges'><span class='badge'>Network: Base (eip155:8453)</span><span class='badge'>Asset: USDC</span><span class='badge'>Credit Pass: $1 = 600 cr</span><span class='badge'>Pay-after-success</span><span class='badge'><a href='" + origin + "/openapi.json'>OpenAPI 3.1</a></span><span class='badge'><a href='" + origin + "/.well-known/x402'>.well-known/x402</a></span><span class='badge'><a href='" + origin + "/.well-known/agent-card.json'>A2A Agent Card</a></span><span class='badge'><a href='" + origin + "/x402'>x402 Guide</a></span><span class='badge'><a href='https://github.com/idioma/swaprail'>GitHub</a></span></div></div>",
    "<div class='card'><h2>Paid x402 v2 Endpoints (Base USDC or Credit Pass)</h2><table><thead><tr><th>Endpoint</th><th>Price / Credits</th><th>Description</th></tr></thead><tbody>" + rows + "</tbody></table><p class='mut'>PayTo: <code>" + payTo + "</code> &middot; Asset: <code>" + USDC_BASE + "</code> &middot; Facilitator: <code>" + FACILITATOR + "</code></p></div>",
    "<div class='card'><h2>Prepaid Credit Pass (Zero Per-Call Signing)</h2><p>Buy a <strong>Starter Pass: 50 credits for $0.10 USDC</strong> via <code>POST /v1/starter-pass</code> (works with legacy <code>x402-fetch</code> v1 default <code>maxValue</code>) or <strong>600 credits for $1.00 USDC</strong> via <code>POST /v1/credit-pass</code> (90-day TTL). Pass <code>X-SwapRail-Key: srk_...</code> or <code>Authorization: Bearer srk_...</code> on all 5 micro-endpoints (<code>encode-call</code>: 1 cr, <code>token-price</code>: 2 cr, <code>pro-quote</code>: 2 cr, <code>token-prices</code>: 5 cr, <code>safe-build</code>: 5 cr). Check balance anytime with <code>GET /v1/credit-balance</code>.</p></div>",
    "<div class='card'><h2>Free Endpoints (No API Key)</h2><table><thead><tr><th>Endpoint</th><th>Description</th></tr></thead><tbody><tr><td><code>GET/POST /v1/quote</code></td><td>Best-price swap quote across 100+ DEXs</td></tr><tr><td><code>POST /v1/build</code></td><td>Unsigned swap transaction calldata (0.15% on-chain fee)</td></tr><tr><td><code>GET /v1/chains</code></td><td>List all 10 supported EVM chains</td></tr><tr><td><code>GET /v1/credit-balance</code></td><td>Check remaining credits &amp; expiry for <code>X-SwapRail-Key</code></td></tr><tr><td><code>POST /mcp</code></td><td>Streamable HTTP MCP server (10 tools)</td></tr><tr><td><code>POST /a2a</code> (or <code>/a2a/</code>)</td><td>A2A JSON-RPC 2.0 + x402 v0.1 (10 skills + ListTasks)</td></tr></tbody></table></div>",
    "<div class='card'><h2>Quickstart Snippets &amp; Framework Adapters</h2><div class='tabs'>",
    "<button class='tab active' onclick=\"showTab('js',this)\">@x402/fetch (JS/TS)</button>",
    "<button class='tab' onclick=\"showTab('credit',this)\">Credit Pass</button>",
    "<button class='tab' onclick=\"showTab('skills',this)\">skills.sh &amp; Adapters</button>",
    "<button class='tab' onclick=\"showTab('py',this)\">x402 Python</button>",
    "<button class='tab' onclick=\"showTab('curl',this)\">curl</button>",
    "<button class='tab' onclick=\"showTab('mcp',this)\">MCP Config</button>",
    "<button class='tab' onclick=\"showTab('a2a',this)\">A2A JSON-RPC</button></div>",
    "<div id='tab-js' class='panel active'><pre><code>" + jsSnippet + "</code></pre></div>",
    "<div id='tab-credit' class='panel'><pre><code>" + creditSnippet + "</code></pre></div>",
    "<div id='tab-skills' class='panel'><pre><code>" + skillsSnippet + "</code></pre></div>",
    "<div id='tab-py' class='panel'><pre><code>" + pySnippet + "</code></pre></div>",
    "<div id='tab-curl' class='panel'><pre><code>" + curlSnippet + "</code></pre></div>",
    "<div id='tab-mcp' class='panel'><pre><code>" + mcpSnippet + "</code></pre></div>",
    "<div id='tab-a2a' class='panel'><pre><code>" + a2aSnippet + "</code></pre></div></div>",
    "<div class='card'><h2>Verified Starter Kits</h2><p>Copy-paste starter kits combining SwapRail routing with <a href='" + TXGUARD_BASE + "'>TxGuard</a> pre-sign safety, verified in dry-run mode (0 USDC):</p><ul><li><a href='https://github.com/idioma/swaprail/tree/main/examples/starters/base-safe-swap-bot-ts'>base-safe-swap-bot-ts</a> &mdash; TypeScript bot (<code>npm install &amp;&amp; npm run dry-run</code>)</li><li><a href='https://github.com/idioma/swaprail/tree/main/examples/starters/base-safe-swap-bot-py'>base-safe-swap-bot-py</a> &mdash; Python bot, standard library only (<code>python3 bot.py --dry-run</code>)</li><li><a href='https://github.com/idioma/swaprail/tree/main/examples/starters/mcp-agent-configs'>mcp-agent-configs</a> &mdash; MCP configs for Claude Desktop, Cursor, Windsurf, Cline, OpenClaw, LangGraph &amp; CrewAI</li></ul><p class='mut'>Discovery: <a href='" + origin + "/a2a'>GET /a2a</a> &middot; Real usage counters: <a href='" + origin + "/stats'>GET /stats</a> &middot; <a href='https://x402-trust.com/provider/swaprail.aiutino-sfida.workers.dev'>Verified Provider on x402-trust.com</a></p></div>",
    "<div class='card'><h2>Live Endpoint Explorer</h2><div class='row'><select id='ep'><option value='GET|/v1/chains'>GET /v1/chains (free)</option><option value='GET|/v1/pricing'>GET /v1/pricing (free)</option><option value='POST|/v1/starter-pass'>POST /v1/starter-pass (402 $0.10 = 50 cr)</option><option value='POST|/v1/credit-pass'>POST /v1/credit-pass (402 $1.00 = 600 cr)</option><option value='POST|/v1/encode-call'>POST /v1/encode-call (402 $0.001 / 1 cr)</option><option value='POST|/v1/token-prices'>POST /v1/token-prices (402 $0.005 / 5 cr)</option><option value='POST|/v1/token-price'>POST /v1/token-price (402 $0.002 / 2 cr)</option><option value='POST|/v1/pro-quote'>POST /v1/pro-quote (402 $0.002 / 2 cr)</option><option value='POST|/v1/safe-build'>POST /v1/safe-build (402 $0.005 / 5 cr)</option><option value='POST|/a2a'>POST /a2a (swap_chains free)</option></select><button class='btn' onclick='runExplorer()'>Send Request</button></div><pre id='out'>Click Send Request to inspect live response...</pre></div>",
    "<script>function showTab(id,el){document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));el.classList.add('active');document.getElementById('tab-'+id).classList.add('active');}async function runExplorer(){const v=document.getElementById('ep').value.split('|');const m=v[0],p=v[1];const out=document.getElementById('out');out.textContent='Loading...';try{const init={method:m,headers:{'content-type':'application/json'}};if(m==='POST'&&p==='/a2a')init.body=JSON.stringify({jsonrpc:'2.0',id:1,method:'message/send',params:{message:{kind:'message',role:'user',messageId:'demo',parts:[{kind:'data',data:{skill:'swap_chains'}}]}}});else if(m==='POST')init.body='{}';const r=await fetch(p,init);const pr=r.headers.get('payment-required');const txt=await r.text();out.textContent='HTTP '+r.status+(pr?' (PAYMENT-REQUIRED: '+pr.length+' bytes)':'')+'\n\n'+txt;}catch(e){out.textContent='Error: '+e;}}<\/script>",
    "</main></body></html>"
  ].join("");
  return html;
}
