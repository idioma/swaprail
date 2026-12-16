// SwapRail: best-price token swaps for AI agents and people, via KyberSwap aggregator.
// Non-custodial: returns calldata, the user signs. Fee: FEE_BPS of output, paid on-chain to FEE_RECEIVER inside the swap tx.
const CHAINS = { base: 8453, arbitrum: 42161, ethereum: 1, optimism: 10, polygon: 137, bsc: 56, avalanche: 43114, linea: 59144, scroll: 534352, zksync: 324 };
const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const KS = "https://aggregator-api.kyberswap.com";
async function kfetch(url, init) { let r; for (let i = 0; i < 4; i++) { r = await fetch(url, init); if (r.status !== 429 && r.status < 500) return r; await new Promise((ok) => setTimeout(ok, 1200 * (i + 1))); } return r; }
const J = (o, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "content-type": "application/json", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,OPTIONS" } });
const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

function norm(p) {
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
  u.search = new URLSearchParams({ tokenIn: q.tokenIn, tokenOut: q.tokenOut, amountIn: q.amountIn, feeAmount: env.FEE_BPS, chargeFeeBy: "currency_out", isInBps: "true", feeReceiver: env.FEE_RECEIVER, gasInclude: "true" }).toString();
  const r = await kfetch(u, { headers: { "x-client-id": env.CLIENT_ID, "user-agent": "swaprail/0.1", "accept": "application/json" } });
  const j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("no route: " + (j.message || r.status));
  return j.data;
}

async function quote(env, p) {
  const q = norm(p); const d = await route(env, q); const s = d.routeSummary;
  return { chain: q.chain, chainId: CHAINS[q.chain], tokenIn: s.tokenIn, tokenOut: s.tokenOut, amountIn: s.amountIn, amountOut: s.amountOut, amountInUsd: s.amountInUsd, amountOutUsd: s.amountOutUsd, gasUsd: s.gasUsd, feeBps: Number(env.FEE_BPS), feeNote: "amountOut is net of the " + env.FEE_BPS + " bps service fee", router: d.routerAddress };
}

async function build(env, p) {
  const q = norm(p);
  if (!isAddr(p.sender)) throw new Error("sender (the wallet that will sign) is required");
  const recipient = isAddr(p.recipient) ? p.recipient : p.sender;
  const slip = Math.min(Math.max(parseInt(p.slippageBps ?? 50, 10) || 50, 1), 2000);
  const d = await route(env, q);
  const r = await kfetch(KS + "/" + q.chain + "/api/v1/route/build", { method: "POST", headers: { "content-type": "application/json", "x-client-id": env.CLIENT_ID, "user-agent": "swaprail/0.1", "accept": "application/json" }, body: JSON.stringify({ routeSummary: d.routeSummary, sender: p.sender, recipient, slippageTolerance: slip, source: env.CLIENT_ID, enableGasEstimation: false }) });
  const j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("build failed: " + (j.message || r.status));
  const native = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  return {
    chain: q.chain, chainId: CHAINS[q.chain],
    tx: { from: p.sender, to: j.data.routerAddress, data: j.data.data, value: native ? q.amountIn : "0" },
    approval: native ? null : { token: q.tokenIn, spender: j.data.routerAddress, amount: q.amountIn, note: "ERC-20 approve(spender, amount) must be confirmed before sending tx" },
    amountIn: j.data.amountIn, amountOut: j.data.amountOut, amountOutUsd: j.data.amountOutUsd, slippageBps: slip, feeBps: Number(env.FEE_BPS),
    note: "Unsigned transaction. SwapRail never holds funds. Sign and send it from 'sender'. Quote valid for ~1 minute.",
    preflight: { free_verdict: "POST https://txguard.aiutino-sfida.workers.dev/v1/verdict", body: { chain: q.chain, from: p.sender, to: j.data.routerAddress, data: j.data.data, value: native ? q.amountIn : "0" }, note: "Optional: simulate this exact tx before signing (TxGuard, free verdict; full report 0.01 USDC via x402)." }
  };
}

const TOOLS = [
  { name: "swap_quote", description: "Best-price quote for swapping tokens on an EVM chain (base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll, zksync) aggregated over 100+ DEXs. Free, no API key.", inputSchema: { type: "object", properties: { chain: { type: "string", default: "base" }, tokenIn: { type: "string", description: "token address or 'native'" }, tokenOut: { type: "string" }, amountIn: { type: "string", description: "amount in base units (wei)" } }, required: ["tokenIn", "tokenOut", "amountIn"] } },
  { name: "swap_build", description: "Build a ready-to-sign, non-custodial swap transaction (to, data, value) at the best aggregated price, plus the ERC-20 approval needed. Free, no API key; a small fee is included in the route.", inputSchema: { type: "object", properties: { chain: { type: "string", default: "base" }, tokenIn: { type: "string" }, tokenOut: { type: "string" }, amountIn: { type: "string" }, sender: { type: "string" }, recipient: { type: "string" }, slippageBps: { type: "number", default: 50 } }, required: ["tokenIn", "tokenOut", "amountIn", "sender"] } }
];

async function mcp(env, req) {
  const m = await req.json().catch(() => null);
  if (!m) return J({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, 400);
  const ok = (result) => J({ jsonrpc: "2.0", id: m.id, result });
  if (m.method === "initialize") return ok({ protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "swaprail", version: "0.1.0" } });
  if (m.method && m.method.startsWith("notifications/")) return new Response(null, { status: 202 });
  if (m.method === "ping") return ok({});
  if (m.method === "tools/list") return ok({ tools: TOOLS });
  if (m.method === "tools/call") {
    try { const a = m.params?.arguments || {}; const out = m.params?.name === "swap_quote" ? await quote(env, a) : m.params?.name === "swap_build" ? await build(env, a) : null;
      if (!out) return J({ jsonrpc: "2.0", id: m.id, error: { code: -32602, message: "unknown tool" } });
      return ok({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out });
    } catch (e) { return ok({ content: [{ type: "text", text: String(e.message || e) }], isError: true }); }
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
      if (url.pathname === "/health") return J({ ok: true });
      if (url.pathname === "/v1/info") return J({ name: "SwapRail", chains: Object.keys(CHAINS), feeBps: Number(env.FEE_BPS), feeReceiver: env.FEE_RECEIVER, engine: "KyberSwap aggregator", custody: "none", mcp: url.origin + "/mcp" });
    } catch (e) { return J({ error: String(e.message || e) }, 400); }
    return env.ASSETS.fetch(req);
  }
};
