// SwapRail: best-price token swaps for AI agents and people, via KyberSwap aggregator.
// Non-custodial: returns calldata, the user signs. Fee: FEE_BPS of output, paid on-chain to FEE_RECEIVER inside the swap tx.
export const VERSION = "0.2.0";
export const TXGUARD_BASE = "https://txguard.aiutino-sfida.workers.dev";
export const CHAINS = {
  base: 8453, arbitrum: 42161, ethereum: 1, optimism: 10, polygon: 137,
  bsc: 56, avalanche: 43114, linea: 59144, scroll: 534352, zksync: 324
};
export const CHAIN_META = {
  base: { chainId: 8453, nativeSymbol: "ETH" },
  arbitrum: { chainId: 42161, nativeSymbol: "ETH" },
  ethereum: { chainId: 1, nativeSymbol: "ETH" },
  optimism: { chainId: 10, nativeSymbol: "ETH" },
  polygon: { chainId: 137, nativeSymbol: "POL" },
  bsc: { chainId: 56, nativeSymbol: "BNB" },
  avalanche: { chainId: 43114, nativeSymbol: "AVAX" },
  linea: { chainId: 59144, nativeSymbol: "ETH" },
  scroll: { chainId: 534352, nativeSymbol: "ETH" },
  zksync: { chainId: 324, nativeSymbol: "ETH" }
};
export const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const KS = "https://aggregator-api.kyberswap.com";

async function kfetch(url, init) {
  let r;
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, init);
    if (r.status !== 429 && r.status < 500) return r;
    await new Promise((ok) => setTimeout(ok, 1200 * (i + 1)));
  }
  return r;
}

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS"
};

const J = (o, s = 200, extra = {}) => new Response(JSON.stringify(o, null, 1), {
  status: s,
  headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extra }
});

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
const wantPrecheck = (v) => v === true || v === "true" || v === "1" || v === 1;

export function norm(p) {
  const chain = String(p.chain || "base").toLowerCase();
  if (!CHAINS[chain]) throw new Error("unsupported chain; use one of " + Object.keys(CHAINS).join(","));
  let tokenIn = p.tokenIn, tokenOut = p.tokenOut;
  if (String(tokenIn).toUpperCase() === "ETH" || String(tokenIn).toLowerCase() === "native") tokenIn = NATIVE;
  if (String(tokenOut).toUpperCase() === "ETH" || String(tokenOut).toLowerCase() === "native") tokenOut = NATIVE;
  if (!isAddr(tokenIn) || !isAddr(tokenOut)) throw new Error("tokenIn/tokenOut must be 0x addresses (or 'native')");
  const amountIn = String(p.amountIn || "");
  if (!/^[0-9]+$/.test(amountIn) || amountIn === "0") throw new Error("amountIn must be a positive integer in base units (wei)");
  return { chain, tokenIn, tokenOut, amountIn };
}

async function route(env, q) {
  const u = new URL(KS + "/" + q.chain + "/api/v1/routes");
  u.search = new URLSearchParams({
    tokenIn: q.tokenIn, tokenOut: q.tokenOut, amountIn: q.amountIn,
    feeAmount: env.FEE_BPS, chargeFeeBy: "currency_out", isInBps: "true",
    feeReceiver: env.FEE_RECEIVER, gasInclude: "true"
  }).toString();
  const r = await kfetch(u, { headers: { "x-client-id": env.CLIENT_ID, "user-agent": "swaprail/" + VERSION, "accept": "application/json" } });
  const j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("no route: " + (j.message || r.status));
  return j.data;
}

async function runTxGuard(env, path, body, timeoutMs = 6000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const fetcher = env && env.TXGUARD && typeof env.TXGUARD.fetch === "function" ? env.TXGUARD.fetch.bind(env.TXGUARD) : fetch;
    const r = await fetcher(TXGUARD_BASE + path, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "swaprail/" + VERSION },
      body: JSON.stringify(body),
      signal: ac.signal
    });
    const data = await r.json().catch(() => null);
    if (!r.ok || !data) return { provider: "TxGuard", ok: false, status: r.status, url: TXGUARD_BASE + path };
    return { provider: "TxGuard", ok: true, url: TXGUARD_BASE + path, result: data };
  } catch (e) {
    return { provider: "TxGuard", ok: false, error: String(e?.message || e), url: TXGUARD_BASE + path };
  } finally {
    clearTimeout(timer);
  }
}

export async function quote(env, p) {
  const q = norm(p);
  const d = await route(env, q);
  const s = d.routeSummary;
  const out = {
    chain: q.chain,
    chainId: CHAINS[q.chain],
    tokenIn: s.tokenIn,
    tokenOut: s.tokenOut,
    amountIn: s.amountIn,
    amountOut: s.amountOut,
    amountInUsd: s.amountInUsd,
    amountOutUsd: s.amountOutUsd,
    gasUsd: s.gasUsd,
    feeBps: Number(env.FEE_BPS),
    feeNote: "amountOut is net of the " + env.FEE_BPS + " bps service fee",
    router: d.routerAddress,
    safety: {
      provider: "TxGuard",
      tokenCheck: "POST " + TXGUARD_BASE + "/v1/token-check",
      verdict: "POST " + TXGUARD_BASE + "/v1/verdict",
      fullReport: "POST " + TXGUARD_BASE + "/v1/guard-report (0.01 USDC via x402)",
      docs: TXGUARD_BASE + "/llms.txt",
      tip: "Pass precheck: true to automatically run a free TxGuard token safety check on tokenOut."
    }
  };
  if (wantPrecheck(p.precheck)) {
    const targetToken = q.tokenOut.toLowerCase() !== NATIVE.toLowerCase() ? q.tokenOut : (q.tokenIn.toLowerCase() !== NATIVE.toLowerCase() ? q.tokenIn : null);
    if (targetToken) {
      const check = await runTxGuard(env, "/v1/token-check", { chain: q.chain, token: targetToken });
      out.precheck = { checkedToken: targetToken, ...check };
    } else {
      out.precheck = { provider: "TxGuard", ok: true, skipped: "both tokens are native" };
    }
  }
  return out;
}

export async function build(env, p) {
  const q = norm(p);
  if (!isAddr(p.sender)) throw new Error("sender (the wallet that will sign) is required");
  const recipient = isAddr(p.recipient) ? p.recipient : p.sender;
  const slip = Math.min(Math.max(parseInt(p.slippageBps ?? 50, 10) || 50, 1), 2000);
  const d = await route(env, q);
  const r = await kfetch(KS + "/" + q.chain + "/api/v1/route/build", {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": env.CLIENT_ID, "user-agent": "swaprail/" + VERSION, "accept": "application/json" },
    body: JSON.stringify({ routeSummary: d.routeSummary, sender: p.sender, recipient, slippageTolerance: slip, source: env.CLIENT_ID, enableGasEstimation: false })
  });
  const j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("build failed: " + (j.message || r.status));
  const native = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  const tx = { from: p.sender, to: j.data.routerAddress, data: j.data.data, value: native ? q.amountIn : "0" };
  const out = {
    chain: q.chain,
    chainId: CHAINS[q.chain],
    tx,
    approval: native ? null : { token: q.tokenIn, spender: j.data.routerAddress, amount: q.amountIn, note: "ERC-20 approve(spender, amount) must be confirmed before sending tx" },
    amountIn: j.data.amountIn,
    amountOut: j.data.amountOut,
    amountOutUsd: j.data.amountOutUsd,
    slippageBps: slip,
    feeBps: Number(env.FEE_BPS),
    note: "Unsigned transaction. SwapRail never holds funds. Sign and send it from 'sender'. Quote valid for ~1 minute.",
    preflight: {
      provider: "TxGuard",
      free_verdict: "POST " + TXGUARD_BASE + "/v1/verdict",
      full_report: "POST " + TXGUARD_BASE + "/v1/guard-report (0.01 USDC via x402)",
      docs: TXGUARD_BASE + "/llms.txt",
      body: { chain: q.chain, from: tx.from, to: tx.to, data: tx.data, value: tx.value },
      note: "Optional: simulate this exact tx before signing (TxGuard, free verdict; full signed report 0.01 USDC via x402). Pass precheck: true to run it automatically."
    }
  };
  if (wantPrecheck(p.precheck)) {
    out.precheck = await runTxGuard(env, "/v1/verdict", { chain: q.chain, from: tx.from, to: tx.to, data: tx.data, value: tx.value });
  }
  return out;
}

export function listChains(env) {
  return {
    chains: Object.entries(CHAIN_META).map(([name, meta]) => ({ name, ...meta })),
    feeBps: Number(env.FEE_BPS),
    custody: "none",
    engine: "KyberSwap aggregator"
  };
}

export function buildOpenApi(origin) {
  return {
    openapi: "3.1.0",
    info: {
      title: "SwapRail API",
      version: VERSION,
      description: "Non-custodial best-price token swaps across 10 EVM chains for AI agents and people. Powered by KyberSwap aggregator. No account or API key required; 0.15% fee included in executed swaps. Optional TxGuard pre-sign safety precheck.",
      license: { name: "MIT", url: "https://github.com/idioma/swaprail/blob/main/LICENSE" }
    },
    servers: [{ url: origin, description: "Production Cloudflare Worker" }],
    paths: {
      "/health": { get: { operationId: "health", summary: "Service health check", responses: { "200": { description: "OK" } } } },
      "/v1/info": { get: { operationId: "info", summary: "Service metadata, supported chains, fee, and discovery links", responses: { "200": { description: "Service info" } } } },
      "/v1/chains": { get: { operationId: "chains", summary: "List supported EVM chains with chain IDs and native symbols", responses: { "200": { description: "Chain list" } } } },
      "/v1/quote": {
        get: {
          operationId: "quoteGet",
          summary: "Get best-price swap quote (query params)",
          parameters: [
            { name: "chain", in: "query", schema: { type: "string", default: "base", enum: Object.keys(CHAINS) } },
            { name: "tokenIn", in: "query", required: true, schema: { type: "string" }, description: "Token 0x address or 'native'" },
            { name: "tokenOut", in: "query", required: true, schema: { type: "string" }, description: "Token 0x address or 'native'" },
            { name: "amountIn", in: "query", required: true, schema: { type: "string" }, description: "Amount in base units (wei)" },
            { name: "precheck", in: "query", schema: { type: "boolean", default: false }, description: "Run free TxGuard token safety check on tokenOut" }
          ],
          responses: { "200": { description: "Swap quote with router, USD estimates, fee, and TxGuard safety metadata" }, "400": { description: "Validation or routing error" } }
        },
        post: {
          operationId: "quotePost",
          summary: "Get best-price swap quote (JSON body)",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["tokenIn", "tokenOut", "amountIn"], properties: { chain: { type: "string", default: "base" }, tokenIn: { type: "string" }, tokenOut: { type: "string" }, amountIn: { type: "string" }, precheck: { type: "boolean", default: false } } } } } },
          responses: { "200": { description: "Swap quote" }, "400": { description: "Validation or routing error" } }
        }
      },
      "/v1/build": {
        post: {
          operationId: "buildSwap",
          summary: "Build ready-to-sign unsigned swap transaction and ERC-20 approval",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["tokenIn", "tokenOut", "amountIn", "sender"], properties: { chain: { type: "string", default: "base" }, tokenIn: { type: "string" }, tokenOut: { type: "string" }, amountIn: { type: "string" }, sender: { type: "string" }, recipient: { type: "string" }, slippageBps: { type: "integer", default: 50, minimum: 1, maximum: 2000 }, precheck: { type: "boolean", default: false } } } } } },
          responses: { "200": { description: "Unsigned tx, approval info, and TxGuard preflight payload" }, "400": { description: "Validation or build error" } }
        }
      },
      "/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "MCP Streamable HTTP JSON-RPC 2.0 endpoint (tools: swap_quote, swap_build, swap_chains)",
          responses: { "200": { description: "JSON-RPC 2.0 response" }, "202": { description: "Notification accepted" } }
        }
      }
    }
  };
}

export function buildApisJson(origin) {
  return {
    name: "SwapRail",
    description: "Non-custodial best-price DEX swap aggregator across 10 EVM chains for AI agents and developers (MCP + REST). No API key required.",
    url: origin + "/apis.json",
    created: "2026-12-16",
    modified: "2026-12-26",
    specificationVersion: "0.18",
    tags: ["defi", "dex", "swap", "evm", "base", "mcp", "ai-agents", "non-custodial", "kyberswap"],
    apis: [
      {
        name: "SwapRail DEX Aggregator API",
        description: "Quote and build unsigned best-price EVM token swap transactions across 10 chains with optional TxGuard pre-sign safety checks.",
        humanURL: origin,
        baseURL: origin,
        version: VERSION,
        tags: ["defi", "swap", "mcp", "evm"],
        properties: [
          { type: "OpenAPI", url: origin + "/openapi.json" },
          { type: "MCP", url: origin + "/mcp" },
          { type: "MCPServerCard", url: origin + "/.well-known/mcp/server-card.json" },
          { type: "A2AAgentCard", url: origin + "/.well-known/agent-card.json" },
          { type: "LLMsTxt", url: origin + "/llms.txt" },
          { type: "Skill", url: origin + "/skill.md" },
          { type: "X-Repository", url: "https://github.com/idioma/swaprail" },
          { type: "X-CompanionSecurityAPI", url: TXGUARD_BASE + "/apis.json" }
        ]
      }
    ],
    maintainers: [{ FN: "SwapRail Maintainers", url: "https://github.com/idioma/swaprail" }]
  };
}

export const TOOLS = [
  {
    name: "swap_quote",
    description: "Best-price quote for swapping tokens on an EVM chain (base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll, zksync) aggregated over 100+ DEXs. Free, no API key. Optional precheck: true runs a free TxGuard token safety check.",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        tokenIn: { type: "string", description: "token 0x address or 'native'" },
        tokenOut: { type: "string", description: "token 0x address or 'native'" },
        amountIn: { type: "string", description: "amount in base units (wei)" },
        precheck: { type: "boolean", default: false, description: "run optional free TxGuard token safety check on tokenOut" }
      },
      required: ["tokenIn", "tokenOut", "amountIn"]
    }
  },
  {
    name: "swap_build",
    description: "Build a ready-to-sign, non-custodial swap transaction (to, data, value) at the best aggregated price, plus the ERC-20 approval needed. Free, no API key; a 0.15% fee is included in the route. Optional precheck: true simulates the built tx via TxGuard.",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        tokenIn: { type: "string" },
        tokenOut: { type: "string" },
        amountIn: { type: "string" },
        sender: { type: "string", description: "wallet 0x address that will sign" },
        recipient: { type: "string", description: "optional recipient 0x address (defaults to sender)" },
        slippageBps: { type: "number", default: 50, description: "slippage tolerance in bps (1-2000)" },
        precheck: { type: "boolean", default: false, description: "run optional free TxGuard pre-sign tx verdict" }
      },
      required: ["tokenIn", "tokenOut", "amountIn", "sender"]
    }
  },
  {
    name: "swap_chains",
    description: "List all 10 supported EVM chains (chainId, native symbol), service fee bps, and custody model.",
    inputSchema: { type: "object", properties: {} }
  }
];

async function mcp(env, req) {
  const m = await req.json().catch(() => null);
  if (!m) return J({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, 400);
  const ok = (result) => J({ jsonrpc: "2.0", id: m.id, result });
  if (m.method === "initialize") return ok({ protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "swaprail", title: "SwapRail", version: VERSION } });
  if (m.method && m.method.startsWith("notifications/")) return new Response(null, { status: 202, headers: CORS_HEADERS });
  if (m.method === "ping") return ok({});
  if (m.method === "tools/list") return ok({ tools: TOOLS });
  if (m.method === "tools/call") {
    try {
      const a = m.params?.arguments || {};
      let out = null;
      if (m.params?.name === "swap_quote") out = await quote(env, a);
      else if (m.params?.name === "swap_build") out = await build(env, a);
      else if (m.params?.name === "swap_chains") out = listChains(env);
      if (!out) return J({ jsonrpc: "2.0", id: m.id, error: { code: -32602, message: "unknown tool" } });
      return ok({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out });
    } catch (e) {
      return ok({ content: [{ type: "text", text: String(e.message || e) }], isError: true });
    }
  }
  return J({ jsonrpc: "2.0", id: m.id ?? null, error: { code: -32601, message: "method not found" } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return J({});
    try {
      if (url.pathname === "/mcp" && req.method === "POST") return await mcp(env, req);
      if (url.pathname === "/v1/quote") return J(await quote(env, req.method === "POST" ? await req.json() : Object.fromEntries(url.searchParams)));
      if (url.pathname === "/v1/build") return J(await build(env, req.method === "POST" ? await req.json() : Object.fromEntries(url.searchParams)));
      if (url.pathname === "/v1/chains") return J(listChains(env));
      if (url.pathname === "/health") return J({ ok: true, version: VERSION });
      if (url.pathname === "/v1/info") return J({
        name: "SwapRail", version: VERSION, chains: Object.keys(CHAINS),
        feeBps: Number(env.FEE_BPS), feeReceiver: env.FEE_RECEIVER,
        engine: "KyberSwap aggregator", custody: "none",
        mcp: url.origin + "/mcp",
        openapi: url.origin + "/openapi.json",
        apisJson: url.origin + "/apis.json",
        llmsTxt: url.origin + "/llms.txt",
        skillMd: url.origin + "/skill.md",
        agentCard: url.origin + "/.well-known/agent-card.json",
        mcpServerCard: url.origin + "/.well-known/mcp/server-card.json",
        txguard: { url: TXGUARD_BASE, verdict: TXGUARD_BASE + "/v1/verdict", tokenCheck: TXGUARD_BASE + "/v1/token-check", docs: TXGUARD_BASE + "/llms.txt" }
      });
      if (url.pathname === "/openapi.json") return J(buildOpenApi(url.origin));
      if (url.pathname === "/apis.json" || url.pathname === "/.well-known/apis.json") return J(buildApisJson(url.origin));
      if (url.pathname === "/.well-known/agent.json") {
        return env.ASSETS.fetch(new Request(url.origin + "/.well-known/agent-card.json", req));
      }
    } catch (e) {
      return J({ error: String(e.message || e) }, 400);
    }
    return env.ASSETS.fetch(req);
  }
};
