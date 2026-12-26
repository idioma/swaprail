// SwapRail Interactive Human & Agent Documentation (GET /docs)
import { VERSION, USDC_BASE, FACILITATOR, TXGUARD_BASE } from "./index.js";

export function buildDocsHtml(env, origin, allX402, payTo) {
  const rows = allX402.map((R) =>
    "<tr><td><code>POST " + R.path + "</code></td><td><strong>$" + R.priceUsd + "</strong> USDC</td><td>" + R.descr + "</td></tr>"
  ).join("");

  return "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>" +
    "<title>SwapRail v" + VERSION + " — Interactive API, x402, MCP &amp; A2A Docs</title>" +
    "<style>" +
    ":root{--bg:#0b0f17;--card:#121926;--b:#233046;--fg:#e8eef7;--mut:#94a3b8;--acc:#38bdf8;--ok:#34d399;--warn:#fbbf24}" +
    "*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
    "main{max-width:980px;margin:0 auto;padding:28px 20px 64px}" +
    "h1,h2,h3{line-height:1.25;margin-top:28px}h1{margin-top:0;font-size:2rem}a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}" +
    ".hero{background:linear-gradient(135deg,#111b2e,#0f172a);border:1px solid var(--b);border-radius:14px;padding:24px;margin-bottom:22px}" +
    ".badges{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.badge{background:#182438;border:1px solid var(--b);padding:4px 10px;border-radius:999px;font-size:12px;color:#cbd5e1}" +
    ".card{background:var(--card);border:1px solid var(--b);border-radius:12px;padding:18px 20px;margin:16px 0}" +
    "table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border-bottom:1px solid var(--b);padding:10px 8px;text-align:left;vertical-align:top}th{color:var(--mut);font-size:12px;text-transform:uppercase;letter-spacing:.04em}" +
    "pre{background:#090d14;border:1px solid #1e293b;border-radius:8px;padding:14px;overflow:auto;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;position:relative}" +
    "code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:0.92em}" +
    ".tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.tab{background:#182438;color:var(--fg);border:1px solid var(--b);border-radius:8px;padding:6px 12px;cursor:pointer;font-size:13px}" +
    ".tab.active{background:var(--acc);color:#06111c;border-color:var(--acc);font-weight:600}" +
    ".panel{display:none}.panel.active{display:block}" +
    ".btn{background:var(--acc);color:#06111c;border:none;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer;font-size:13px}" +
    ".btn.sec{background:#1e293b;color:var(--fg);border:1px solid var(--b)}" +
    ".row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}" +
    "select,input{background:#090d14;color:var(--fg);border:1px solid var(--b);border-radius:8px;padding:8px 10px;font-size:13px}" +
    ".mut{color:var(--mut);font-size:13px}" +
    "</style></head><body><main>" +
    "<div class='hero'>" +
    "<h1>SwapRail API &amp; x402 Docs <span style='font-size:1rem;color:var(--acc)'>v" + VERSION + "</span></h1>" +
    "<p>Non-custodial best-price EVM token swaps across 10 chains, ultra-fast deterministic ABI calldata encoding, batch token pricing, and live <a href='" + TXGUARD_BASE + "'>TxGuard</a> pre-sign safety — via <strong>REST</strong>, <strong>x402 v2</strong> (Base USDC), <strong>MCP</strong>, and <strong>A2A v0.1</strong>. Zero API keys, zero sign-up.</p>" +
    "<div class='badges'>" +
    "<span class='badge'>Network: Base (eip155:8453)</span>" +
    "<span class='badge'>Asset: USDC</span>" +
    "<span class='badge'>Pay-after-success</span>" +
    "<span class='badge'><a href='" + origin + "/openapi.json'>OpenAPI 3.1</a></span>" +
    "<span class='badge'><a href='" + origin + "/.well-known/x402'>.well-known/x402</a></span>" +
    "<span class='badge'><a href='" + origin + "/.well-known/agent-card.json'>A2A Agent Card</a></span>" +
    "<span class='badge'><a href='" + origin + "/x402'>x402 Guide</a></span>" +
    "<span class='badge'><a href='https://github.com/idioma/swaprail'>GitHub</a></span>" +
    "</div></div>" +

    "<div class='card'><h2>Paid x402 v2 Endpoints (Base USDC)</h2>" +
    "<table><thead><tr><th>Endpoint</th><th>Price</th><th>Description</th></tr></thead><tbody>" + rows + "</tbody></table>" +
    "<p class='mut'>PayTo: <code>" + payTo + "</code> &middot; Asset: <code>" + USDC_BASE + "</code> &middot; Facilitator: <code>" + FACILITATOR + "</code></p></div>" +

    "<div class='card'><h2>Free Endpoints (No API Key)</h2>" +
    "<table><thead><tr><th>Endpoint</th><th>Description</th></tr></thead><tbody>" +
    "<tr><td><code>GET/POST /v1/quote</code></td><td>Best-price swap quote across 100+ DEXs (optional <code>precheck=true</code>)</td></tr>" +
    "<tr><td><code>POST /v1/build</code></td><td>Unsigned swap transaction calldata (0.15% on-chain fee, non-custodial)</td></tr>" +
    "<tr><td><code>GET /v1/chains</code></td><td>List all 10 supported EVM chains, chain IDs, and canonical USDC addresses</td></tr>" +
    "<tr><td><code>POST /mcp</code></td><td>Streamable HTTP MCP server (8 tools: 3 free + 5 x402)</td></tr>" +
    "<tr><td><code>POST /a2a</code></td><td>A2A JSON-RPC 2.0 + Google A2A x402 Extension v0.1 (8 skills)</td></tr>" +
    "</tbody></table></div>" +

    "<div class='card'><h2>Quickstart Snippets</h2>" +
    "<div class='tabs'>" +
    "<button class='tab active' onclick='showTab(\"js\",this)'>@x402/fetch (JS/TS)</button>" +
    "<button class='tab' onclick='showTab(\"py\",this)'>Python (x402)</button>" +
    "<button class='tab' onclick='showTab(\"curl\",this)'>curl</button>" +
    "<button class='tab' onclick='showTab(\"mcp\",this)'>MCP</button>" +
    "<button class='tab' onclick='showTab(\"a2a\",this)'>A2A v0.1</button>" +
    "</div>" +

    "<div id='tab-js' class='panel active'><pre><code>import { wrapFetchWithPayment } from \"@x402/fetch\";\n" +
    "import { x402Client } from \"@x402/core/client\";\n" +
    "import { registerExactEvmScheme } from \"@x402/evm/exact/client\";\n" +
    "import { privateKeyToAccount } from \"viem/accounts\";\n\n" +
    "const signer = privateKeyToAccount(process.env.EVM_PRIVATE_KEY);\n" +
    "const client = new x402Client();\n" +
    "registerExactEvmScheme(client, { signer });\n" +
    "const fetchWithPay = wrapFetchWithPayment(fetch, client);\n\n" +
    "// 1. Ultra-fast EVM calldata encoder ($0.001 USDC on Base)\n" +
    "const enc = await fetchWithPay(\"" + origin + "/v1/encode-call\", {\n" +
    "  method: \"POST\", headers: { \"content-type\": \"application/json\" },\n" +
    "  body: JSON.stringify({ chain: \"base\", op: \"erc20_revoke\", token: \"" + USDC_BASE + "\", spender: \"0x6131B5fae19EA4f9D964eAc0408E4408b66337b5\" })\n" +
    "}).then(r =&gt; r.json());\n\n" +
    "// 2. Batch live token prices ($0.005 USDC on Base)\n" +
    "const prices = await fetchWithPay(\"" + origin + "/v1/token-prices\", {\n" +
    "  method: \"POST\", headers: { \"content-type\": \"application/json\" },\n" +
    "  body: JSON.stringify({ chain: \"base\", tokens: [\"native\", \"" + USDC_BASE + "\"] })\n" +
    "}).then(r =&gt; r.json());</code></pre></div>" +

    "<div id='tab-py' class='panel'><pre><code># pip install x402 httpx eth-account\n" +
    "import os, asyncio\n" +
    "from eth_account import Account\n" +
    "from x402 import x402Client\n" +
    "from x402.http.clients import x402HttpxClient\n" +
    "from x402.mechanisms.evm import EthAccountSigner\n" +
    "from x402.mechanisms.evm.exact.register import register_exact_evm_client\n\n" +
    "async def main():\n" +
    "    client = x402Client()\n" +
    "    register_exact_evm_client(client, EthAccountSigner(Account.from_key(os.environ[\"EVM_PRIVATE_KEY\"])))\n" +
    "    async with x402HttpxClient(client) as http:\n" +
    "        r = await http.post(\"" + origin + "/v1/encode-call\", json={\n" +
    "            \"chain\": \"base\", \"op\": \"erc20_revoke\",\n" +
    "            \"token\": \"" + USDC_BASE + "\", \"spender\": \"0x6131B5fae19EA4f9D964eAc0408E4408b66337b5\"\n" +
    "        })\n" +
    "        print(r.json())\n\n" +
    "asyncio.run(main())</code></pre></div>" +

    "<div id='tab-curl' class='panel'><pre><code># Free: list supported chains\n" +
    "curl -s " + origin + "/v1/chains | jq .\n\n" +
    "# Paid x402 challenge (returns HTTP 402 + PAYMENT-REQUIRED header)\n" +
    "curl -i -s -X POST " + origin + "/v1/encode-call \\\n" +
    "  -H 'content-type: application/json' \\\n" +
    "  -d '{\"chain\":\"base\",\"op\":\"erc20_revoke\",\"token\":\"" + USDC_BASE + "\",\"spender\":\"0x6131B5fae19EA4f9D964eAc0408E4408b66337b5\"}'</code></pre></div>" +

    "<div id='tab-mcp' class='panel'><pre><code>{\n" +
    "  \"mcpServers\": {\n" +
    "    \"swaprail\": {\n" +
    "      \"type\": \"streamable-http\",\n" +
    "      \"url\": \"" + origin + "/mcp\"\n" +
    "    }\n" +
    "  }\n" +
    "}</code></pre></div>" +

    "<div id='tab-a2a' class='panel'><pre><code>curl -s -X POST " + origin + "/a2a -H 'content-type: application/json' -d '{\n" +
    "  \"jsonrpc\": \"2.0\", \"id\": 1, \"method\": \"message/send\",\n" +
    "  \"params\": {\n" +
    "    \"message\": {\n" +
    "      \"kind\": \"message\", \"role\": \"user\", \"messageId\": \"m1\",\n" +
    "      \"parts\": [{\"kind\": \"data\", \"data\": {\"skill\": \"swap_encode_call\", \"chain\": \"base\", \"op\": \"weth_wrap\", \"amount\": \"1000000000000000\"}}]\n" +
    "    }\n" +
    "  }\n" +
    "}' | jq .</code></pre></div>" +
    "</div>" +

    "<div class='card'><h2>Live Endpoint Explorer</h2>" +
    "<p class='mut'>Test free endpoints or inspect live x402 v2 HTTP 402 payment challenges right in your browser.</p>" +
    "<div class='row'>" +
    "<select id='ep'>" +
    "<option value='GET|/v1/chains'>GET /v1/chains (free)</option>" +
    "<option value='GET|/v1/pricing'>GET /v1/pricing (free)</option>" +
    "<option value='POST|/v1/encode-call'>POST /v1/encode-call (402 $0.001)</option>" +
    "<option value='POST|/v1/token-prices'>POST /v1/token-prices (402 $0.005)</option>" +
    "<option value='POST|/v1/token-price'>POST /v1/token-price (402 $0.002)</option>" +
    "<option value='POST|/v1/pro-quote'>POST /v1/pro-quote (402 $0.002)</option>" +
    "<option value='POST|/v1/safe-build'>POST /v1/safe-build (402 $0.005)</option>" +
    "<option value='POST|/a2a'>POST /a2a (swap_chains free)</option>" +
    "</select>" +
    "<button class='btn' onclick='runExplorer()'>Send Request</button>" +
    "</div><pre id='out'>Click \"Send Request\" to inspect live response...</pre></div>" +

    "<script>" +
    "function showTab(id,el){document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));el.classList.add('active');document.getElementById('tab-'+id).classList.add('active');}" +
    "async function runExplorer(){const v=document.getElementById('ep').value.split('|');const m=v[0],p=v[1];const out=document.getElementById('out');out.textContent='Loading...';try{const init={method:m,headers:{'content-type':'application/json'}};if(m==='POST'&&p==='/a2a')init.body=JSON.stringify({jsonrpc:'2.0',id:1,method:'message/send',params:{message:{kind:'message',role:'user',messageId:'demo',parts:[{kind:'data',data:{skill:'swap_chains'}}]}}});else if(m==='POST')init.body='{}';const r=await fetch(p,init);const pr=r.headers.get('payment-required');const txt=await r.text();out.textContent='HTTP '+r.status+(pr?' (PAYMENT-REQUIRED: '+pr.length+' bytes)':'')+'\\n\\n'+txt;}catch(e){out.textContent='Error: '+e;}}" +
    "<\/script></main></body></html>";
}
