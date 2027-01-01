import { crawlerDocument } from "./crawler.js";
import { ENCODE_CALLS_SCHEMA, ENCODE_BATCH_EXAMPLE_NOTE } from "./encode-schema.js";
import { domainVerification } from "./domain-verification.js";
// SwapRail: best-price token swaps & x402 DeFi endpoints for AI agents and people, via KyberSwap aggregator.
// Non-custodial: returns calldata, the user signs. Fee: FEE_BPS of output, paid on-chain to FEE_RECEIVER inside the swap tx.
import { encodeCall, validateEncodeCallInput, ENCODE_OPS } from "./abi.js";
import { validateEncoding, encodeRequest, encodingPrice, validateEncodingPreview } from "./encode-bundle.js";
import { handleA2a, buildAgentCard, buildA2aDiscovery } from "./a2a.js";
import { buildDocsHtml } from "./docs.js";

import { recordPaymentFailure, paymentFailureStats, payerOf } from "./payment-failures.js";
import { callFacilitator as routeFacilitator, activeFacilitators, facilitatorInfo, facilitatorName, withBazaarEcho, decodePayment, paymentVersion, normalizePayment } from "./cdp-facilitator.js";
import { discoveryDescription, discoveryInputExample, fullDiscovery, pickDiscovery, withCanonicalDiscovery, enrichCompactDiscovery } from "./discovery-metadata.js";
export const VERSION = "0.6.6";
// Same text as the live 402 `resource.description` of each paid endpoint, so a bazaar listing registered with it is attested.
const UV_DESCR = {
  "/v1/encode-call": "Deterministic <50ms EVM ABI calldata encoder for DeFi ops (ERC-20 approve/revoke/transfer, WETH wrap/unwrap, Permit2, ERC-721, custom).",
  "/v1/token-price": "Multi-chain live DEX spot price, USD value (KyberSwap + DeFiLlama), and liquidity/price-impact check across 10 EVM chains.",
  "/v1/token-prices": "Batch live USD + DEX spot prices, 24h change & liquidity status for up to 20 ERC-20 tokens across 10 EVM chains in one fast parallel call.",
  "/v1/pro-quote": "Best-route EVM swap quote + automatic live TxGuard token safety verdict + gas USD estimate & slippage guidance in one call.",
  "/v1/safe-build": "Non-custodial unsigned swap calldata (0.15% fee) + live TxGuard pre-sign tx simulation & honeypot verdict; omits unsignedTx if BLOCK.",
  "/v1/credit-pass": "Prepaid x402 Credit Pass: $1.00 USDC = 600 credits (90-day TTL) usable across all 5 SwapRail micro-endpoints via X-SwapRail-Key.",
  "/v1/starter-pass": "Starter x402 Credit Pass: $0.10 USDC = 50 credits (90-day TTL) usable across all 5 SwapRail micro-endpoints via X-SwapRail-Key.",
};
const UV_TAGS = {
  "/v1/encode-call": ["defi", "evm", "abi", "calldata", "encode"],
  "/v1/token-price": ["defi", "price", "dex", "evm", "swap"],
  "/v1/token-prices": ["defi", "prices", "batch", "dex", "evm"],
  "/v1/pro-quote": ["defi", "swap", "quote", "security", "evm"],
  "/v1/safe-build": ["defi", "swap", "calldata", "security", "evm"],
  "/v1/credit-pass": ["defi", "credits", "prepaid", "api-key", "x402"],
  "/v1/starter-pass": ["defi", "credits", "prepaid", "api-key", "x402"],
};
export const TXGUARD_BASE = "https://txguard.app";
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
// v0.6.4: public metadata names the primary facilitator (Coinbase CDP); PayAI remains the fallback (see FACILITATORS).
export const FACILITATOR = "https://facilitator.payai.network";
// Public metadata names the primary facilitator (Coinbase CDP); PayAI remains the fallback.
export const FACILITATOR_PRIMARY = "https://api.cdp.coinbase.com/platform/v2/x402";
export const DEFAULT_PAY_TO = "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60";

export const CHAINS = {
  base: 8453, arbitrum: 42161, ethereum: 1, optimism: 10, polygon: 137,
  bsc: 56, avalanche: 43114, linea: 59144, scroll: 534352, zksync: 324
};
export const CHAIN_META = {
  base: { chainId: 8453, nativeSymbol: "ETH", llama: "base", usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", usdcDecimals: 6, wrappedNative: "0x4200000000000000000000000000000000000006" },
  arbitrum: { chainId: 42161, nativeSymbol: "ETH", llama: "arbitrum", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", usdcDecimals: 6, wrappedNative: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1" },
  ethereum: { chainId: 1, nativeSymbol: "ETH", llama: "ethereum", usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", usdcDecimals: 6, wrappedNative: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" },
  optimism: { chainId: 10, nativeSymbol: "ETH", llama: "optimism", usdc: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", usdcDecimals: 6, wrappedNative: "0x4200000000000000000000000000000000000006" },
  polygon: { chainId: 137, nativeSymbol: "POL", llama: "polygon", usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", usdcDecimals: 6, wrappedNative: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270" },
  bsc: { chainId: 56, nativeSymbol: "BNB", llama: "bsc", usdc: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", usdcDecimals: 18, wrappedNative: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c" },
  avalanche: { chainId: 43114, nativeSymbol: "AVAX", llama: "avax", usdc: "0xB97EF9Ef8734C71904D8002F8b6bc66Dd9c48a6E", usdcDecimals: 6, wrappedNative: "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7" },
  linea: { chainId: 59144, nativeSymbol: "ETH", llama: "linea", usdc: "0x176211869cA2b568f2A7D4EE941E073a821EE1ff", usdcDecimals: 6, wrappedNative: "0xe5D7C2a44FfDDf6b295A15c148167daaAf5Cf34f" },
  scroll: { chainId: 534352, nativeSymbol: "ETH", llama: "scroll", usdc: "0x06eFdBFf2a14a7c8E15944D1F4A48F9F95F663A4", usdcDecimals: 6, wrappedNative: "0x5300000000000000000000000000000000000004" },
  zksync: { chainId: 324, nativeSymbol: "ETH", llama: "era", usdc: "0x1d17CBcF0D6D143135aE902365D2E5e2A16538D4", usdcDecimals: 6, wrappedNative: "0x5AEa5775959fBC2557Cc8789bC1bf90A239D9a91" }
};
export const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const KS = "https://aggregator-api.kyberswap.com";

class BadInput extends Error {}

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
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-expose-headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, Link"
};

const J = (o, s = 200, extra = {}) => new Response(JSON.stringify(o, null, 1), {
  status: s,
  headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS, ...extra }
});

const H = (html, s = 200, extra = {}) => new Response(html, {
  status: s,
  headers: { "content-type": "text/html; charset=utf-8", ...CORS_HEADERS, ...extra }
});

function b64(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function unb64(str) {
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
const wantPrecheck = (v) => v === true || v === "true" || v === "1" || v === 1;
const payToOf = (env) => (env && (env.PAY_TO || env.FEE_RECEIVER)) || DEFAULT_PAY_TO;
const roundNum = (n, d = 6) => (Number.isFinite(n) ? Number(n.toFixed(d)) : null);

export function norm(p) {
  const chain = String(p?.chain || "base").toLowerCase();
  if (!CHAINS[chain]) throw new BadInput("unsupported chain; use one of " + Object.keys(CHAINS).join(","));
  let tokenIn = p?.tokenIn, tokenOut = p?.tokenOut;
  if (String(tokenIn).toUpperCase() === "ETH" || String(tokenIn).toLowerCase() === "native") tokenIn = NATIVE;
  if (String(tokenOut).toUpperCase() === "ETH" || String(tokenOut).toLowerCase() === "native") tokenOut = NATIVE;
  if (!isAddr(tokenIn) || !isAddr(tokenOut)) throw new BadInput("tokenIn/tokenOut must be 0x addresses (or 'native')");
  const amountIn = String(p?.amountIn || "");
  if (!/^[0-9]+$/.test(amountIn) || amountIn === "0") throw new BadInput("amountIn must be a positive integer in base units (wei)");
  return { chain, tokenIn, tokenOut, amountIn };
}

function normTokenPriceInput(p) {
  const chain = String(p?.chain || "base").toLowerCase();
  if (!CHAINS[chain]) throw new BadInput("unsupported chain; use one of " + Object.keys(CHAINS).join(","));
  let token = p?.token || p?.tokenIn || p?.address;
  if (String(token).toUpperCase() === "ETH" || String(token).toLowerCase() === "native") token = NATIVE;
  if (!isAddr(token)) throw new BadInput("token must be a 0x address (or 'native')");
  const meta = CHAIN_META[chain];
  const isUsdc = token.toLowerCase() === meta.usdc.toLowerCase();
  let quoteToken = p?.quoteToken;
  if (quoteToken) {
    if (String(quoteToken).toUpperCase() === "ETH" || String(quoteToken).toLowerCase() === "native") quoteToken = NATIVE;
    if (!isAddr(quoteToken)) throw new BadInput("quoteToken must be a 0x address (or 'native')");
  } else {
    quoteToken = isUsdc ? meta.wrappedNative : meta.usdc;
  }
  const defaultAmount = isUsdc ? (meta.usdcDecimals === 18 ? "1000000000000000000" : "1000000") : "1000000000000000000";
  const amount = String(p?.amount || defaultAmount);
  if (!/^[0-9]+$/.test(amount) || amount === "0") throw new BadInput("amount must be a positive integer in base units");
  return { chain, token, quoteToken, amount, isUsdc };
}

// KyberSwap's aggregator API has no Scroll / zkSync Era deployment (every slug returns HTTP 404).
// Those two chains are routed through the public LI.FI quote API instead (unsigned tx from the LI.FI diamond).
export const LIFI_CHAINS = new Set(["scroll", "zksync"]);
const LIFI = "https://li.quest/v1/quote";
const ZERO = "0x0000000000000000000000000000000000000000";
const QUOTE_PLACEHOLDER_SENDER = "0x000000000000000000000000000000000000dEaD";

function hexToDec(v) {
  if (v === undefined || v === null || v === "") return "0";
  try { return BigInt(v).toString(); } catch { return String(v); }
}

// Primary fallback for scroll / zksync: SushiSwap's public aggregator API (no key). LI.FI is kept as a
// secondary fallback because its anonymous quota is small and shared Cloudflare egress IPs can exhaust it.
const SUSHI = "https://api.sushi.com";

async function sushiRoute(q, { sender, slippageBps } = {}) {
  const chainId = CHAINS[q.chain];
  const slip = Number.isFinite(slippageBps) && slippageBps > 0 ? slippageBps : 50;
  const u = new URL(SUSHI + "/swap/v7/" + chainId);
  u.searchParams.set("tokenIn", q.tokenIn);
  u.searchParams.set("tokenOut", q.tokenOut);
  u.searchParams.set("amount", q.amountIn);
  u.searchParams.set("maxSlippage", String(slip / 10000));
  u.searchParams.set("sender", isAddr(sender) ? sender : QUOTE_PLACEHOLDER_SENDER);
  const r = await kfetch(u.toString(), { headers: { accept: "application/json", "user-agent": "swaprail/" + VERSION } });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.status !== "Success" || !j.tx || !j.tx.to || !j.tx.data || !j.assumedAmountOut) {
    throw new Error("no route: sushi " + ((j && (j.status || j.message)) || r.status));
  }
  const meta = CHAIN_META[q.chain];
  const [inLlama, outLlama] = await Promise.all([
    fetchDefiLlamaPrice(q.chain, q.tokenIn),
    fetchDefiLlamaPrice(q.chain, q.tokenOut)
  ]);
  const inDec = q.tokenIn.toLowerCase() === NATIVE.toLowerCase() ? 18 : (inLlama?.decimals ?? (q.tokenIn.toLowerCase() === meta.usdc.toLowerCase() ? meta.usdcDecimals : 18));
  const outDec = q.tokenOut.toLowerCase() === NATIVE.toLowerCase() ? 18 : (outLlama?.decimals ?? (q.tokenOut.toLowerCase() === meta.usdc.toLowerCase() ? meta.usdcDecimals : 18));
  const inUsd = inLlama ? roundNum((Number(q.amountIn) / 10 ** inDec) * inLlama.priceUsd, 6) : undefined;
  const outUsd = outLlama ? roundNum((Number(j.assumedAmountOut) / 10 ** outDec) * outLlama.priceUsd, 6) : undefined;
  const native = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  return {
    engine: "sushi",
    routerAddress: j.tx.to,
    approvalAddress: j.tx.to,
    priceImpactPct: Number.isFinite(Number(j.priceImpact)) ? roundNum(Number(j.priceImpact) * 100, 3) : null,
    tx: { to: j.tx.to, data: j.tx.data, value: j.tx.value !== undefined ? String(j.tx.value) : (native ? String(q.amountIn) : "0") },
    routeSummary: {
      tokenIn: q.tokenIn,
      tokenOut: q.tokenOut,
      amountIn: String(j.amountIn || q.amountIn),
      amountOut: String(j.assumedAmountOut),
      amountInUsd: inUsd === undefined ? undefined : String(inUsd),
      amountOutUsd: outUsd === undefined ? undefined : String(outUsd),
      gasUsd: undefined
    }
  };
}

async function fallbackRoute(q, opts = {}) {
  try {
    return await sushiRoute(q, opts);
  } catch (e1) {
    try {
      return await lifiRoute(q, opts);
    } catch (e2) {
      throw new Error("no route on " + q.chain + " (KyberSwap unsupported; sushi: " + e1.message.replace(/^no route: /, "") + "; lifi: " + e2.message.replace(/^no route: /, "") + ")");
    }
  }
}

async function lifiRoute(q, { sender, slippageBps } = {}) {
  const chainId = CHAINS[q.chain];
  const lifiTok = (t) => (t.toLowerCase() === NATIVE.toLowerCase() ? ZERO : t);
  const u = new URL(LIFI);
  u.searchParams.set("fromChain", String(chainId));
  u.searchParams.set("toChain", String(chainId));
  u.searchParams.set("fromToken", lifiTok(q.tokenIn));
  u.searchParams.set("toToken", lifiTok(q.tokenOut));
  u.searchParams.set("fromAmount", q.amountIn);
  u.searchParams.set("fromAddress", isAddr(sender) ? sender : QUOTE_PLACEHOLDER_SENDER);
  if (Number.isFinite(slippageBps) && slippageBps > 0) u.searchParams.set("slippage", String(slippageBps / 10000));
  const r = await kfetch(u.toString(), { headers: { accept: "application/json", "user-agent": "swaprail/" + VERSION } });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.estimate || !j.transactionRequest) {
    throw new Error("no route: " + ((j && (j.message || j.code)) || r.status));
  }
  const e = j.estimate;
  const tx = j.transactionRequest;
  const gasUsd = Array.isArray(e.gasCosts) ? e.gasCosts.reduce((a, g) => a + (Number(g.amountUSD) || 0), 0) : null;
  const lifiFeeUsd = Array.isArray(e.feeCosts) ? e.feeCosts.reduce((a, f) => a + (Number(f.amountUSD) || 0), 0) : null;
  return {
    engine: "lifi",
    lifiTool: j.tool || null,
    routerAddress: tx.to,
    approvalAddress: e.approvalAddress || tx.to,
    lifiFeeUsd: lifiFeeUsd === null ? null : roundNum(lifiFeeUsd, 6),
    tx: { to: tx.to, data: tx.data, value: hexToDec(tx.value) },
    routeSummary: {
      tokenIn: q.tokenIn,
      tokenOut: q.tokenOut,
      amountIn: String(e.fromAmount || q.amountIn),
      amountOut: String(e.toAmount),
      amountInUsd: e.fromAmountUSD,
      amountOutUsd: e.toAmountUSD,
      gasUsd: gasUsd === null ? undefined : String(roundNum(gasUsd, 6))
    }
  };
}

// Engine / fee disclosure. KyberSwap routes carry the SwapRail FEE_BPS fee on-chain; LI.FI fallback routes
// (scroll, zksync) carry LI.FI's own fixed fee instead and no SwapRail fee.
function engineInfo(d, env) {
  if (d && d.engine === "lifi") {
    return {
      engine: "LI.FI" + (d.lifiTool ? " (" + d.lifiTool + ")" : ""),
      feeBps: 0,
      feeNote: "Scroll and zkSync Era are routed via LI.FI because KyberSwap does not support them. No SwapRail fee is charged on these chains; LI.FI applies its own fixed fee (about 0.25%)" + (d.lifiFeeUsd !== null && d.lifiFeeUsd !== undefined ? ", ~$" + d.lifiFeeUsd + " on this route" : "") + ". amountOut is net of LI.FI fees."
    };
  }
  if (d && d.engine === "sushi") {
    return {
      engine: "SushiSwap aggregator",
      feeBps: 0,
      feeNote: "Scroll and zkSync Era are routed via the SushiSwap aggregator because KyberSwap does not support them. No SwapRail fee is charged on these chains. USD values are DeFiLlama estimates."
    };
  }
  return { engine: "KyberSwap aggregator" };
}

async function route(env, q, { includeFee = true, sender, slippageBps } = {}) {
  if (LIFI_CHAINS.has(q.chain)) return fallbackRoute(q, { sender, slippageBps });
  const u = new URL(KS + "/" + q.chain + "/api/v1/routes");
  const params = { tokenIn: q.tokenIn, tokenOut: q.tokenOut, amountIn: q.amountIn, gasInclude: "true" };
  if (includeFee) {
    params.feeAmount = env.FEE_BPS;
    params.chargeFeeBy = "currency_out";
    params.isInBps = "true";
    params.feeReceiver = env.FEE_RECEIVER;
  }
  u.search = new URLSearchParams(params).toString();
  const r = await kfetch(u, { headers: { "x-client-id": env.CLIENT_ID || "swaprail", "user-agent": "swaprail/" + VERSION, "accept": "application/json" } });
  const j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("no route: " + (j.message || r.status));
  return j.data;
}

async function fetchDefiLlamaPrice(chain, token) {
  const meta = CHAIN_META[chain];
  const queryAddr = token.toLowerCase() === NATIVE.toLowerCase() ? meta.wrappedNative : token;
  const key = meta.llama + ":" + queryAddr;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 3500);
  try {
    const r = await fetch("https://coins.llama.fi/prices/current/" + encodeURIComponent(key), {
      headers: { "accept": "application/json", "user-agent": "swaprail/" + VERSION },
      signal: ac.signal
    });
    if (!r.ok) return null;
    const j = await r.json();
    const coin = j?.coins?.[key] || j?.coins?.[key.toLowerCase()];
    if (!coin || typeof coin.price !== "number") return null;
    return { priceUsd: coin.price, symbol: coin.symbol || null, decimals: coin.decimals ?? null, confidence: coin.confidence ?? null, timestamp: coin.timestamp || null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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

function calcImpact(inUsdRaw, outUsdRaw) {
  const inUsd = Number(inUsdRaw);
  const outUsd = Number(outUsdRaw);
  if (!Number.isFinite(inUsd) || !Number.isFinite(outUsd) || inUsd <= 0) return null;
  return roundNum(((inUsd - outUsd) / inUsd) * 100, 3);
}

function slippageGuidance(impactPct) {
  if (impactPct === null) return { recommendedSlippageBps: 50, liquidityStatus: "UNKNOWN", note: "Default 50 bps slippage; USD impact unavailable." };
  const abs = Math.abs(impactPct);
  if (abs < 0.5) return { recommendedSlippageBps: 50, liquidityStatus: "DEEP", note: "Deep liquidity (<0.5% price impact). 50 bps slippage recommended." };
  if (abs < 1.5) return { recommendedSlippageBps: 100, liquidityStatus: "MODERATE", note: "Moderate price impact (0.5%-1.5%). 100 bps slippage recommended." };
  if (abs < 3.0) return { recommendedSlippageBps: 200, liquidityStatus: "THIN", note: "Elevated price impact (1.5%-3%). Consider splitting size or using 200 bps slippage." };
  return { recommendedSlippageBps: 300, liquidityStatus: "THIN", note: "High price impact (>=3%). Thin liquidity; split order size or review carefully." };
}

export async function quote(env, p, origin = "https://swaprail.txguard.app") {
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
    ...engineInfo(d, env),
    safety: {
      provider: "TxGuard",
      tokenCheck: "POST " + TXGUARD_BASE + "/v1/token-check",
      verdict: "POST " + TXGUARD_BASE + "/v1/verdict",
      fullReport: "POST " + TXGUARD_BASE + "/v1/guard-report (0.01 USDC via x402)",
      docs: TXGUARD_BASE + "/llms.txt",
      tip: "Pass precheck: true to automatically run a free TxGuard token safety check on tokenOut."
    },
    upgrade: {
      proQuote: { url: origin + "/v1/pro-quote", method: "POST", network: "eip155:8453", paymentHeader: "PAYMENT-SIGNATURE", creditHeader: "X-SwapRail-Key", amountAtomic: "2000", credits: 2, body: { chain: q.chain, tokenIn: p.tokenIn, tokenOut: p.tokenOut, amountIn: String(p.amountIn) }, endpoint: "POST /v1/pro-quote", price: "$0.002 USDC (x402 Base)", includes: "Best-route quote + automatic live TxGuard safety verdict + gas USD & slippage guidance" },
      tokenPrice: { url: origin + "/v1/token-price", method: "POST", network: "eip155:8453", paymentHeader: "PAYMENT-SIGNATURE", creditHeader: "X-SwapRail-Key", amountAtomic: "2000", credits: 2, body: { chain: q.chain, token: p.tokenOut }, endpoint: "POST /v1/token-price", price: "$0.002 USDC (x402 Base)", includes: "Multi-chain DEX spot price + DeFiLlama USD value + liquidity/impact check" }
    }
  };
  if (q.tokenIn.toLowerCase() !== NATIVE.toLowerCase()) {
    const spender = d.approvalAddress || d.routerAddress;
    if (isAddr(spender)) {
      const approval = { chain: q.chain, op: "erc20_approve", token: q.tokenIn, spender, amount: String(q.amountIn) };
      out.upgrade.encodeApproval = { url: origin + "/v1/encode-call", validationUrl: origin + "/v1/encode-validate", method: "POST", network: "eip155:8453", paymentHeader: "PAYMENT-SIGNATURE", creditHeader: "X-SwapRail-Key", amountAtomic: "1000", credits: 1, body: approval, endpoint: "POST /v1/encode-call", price: "$0.001 USDC (x402 Base)", includes: "Exact ERC-20 approval calldata; up to 10 calls in one batch for $0.003 USDC" };
    }
  }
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

export async function build(env, p, origin = "https://swaprail.txguard.app") {
  const q = norm(p);
  if (!isAddr(p.sender)) throw new BadInput("sender (the wallet that will sign) is required");
  const recipient = isAddr(p.recipient) ? p.recipient : p.sender;
  const slip = Math.min(Math.max(parseInt(p.slippageBps ?? 50, 10) || 50, 1), 2000);
  const d = await route(env, q, { sender: p.sender, slippageBps: slip });
  let j;
  if ((d.engine === "lifi" || d.engine === "sushi")) {
    j = { data: { routerAddress: d.tx.to, data: d.tx.data, amountIn: d.routeSummary.amountIn, amountOut: d.routeSummary.amountOut, amountOutUsd: d.routeSummary.amountOutUsd, spender: d.approvalAddress } };
  } else {
  const r = await kfetch(KS + "/" + q.chain + "/api/v1/route/build", {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": env.CLIENT_ID || "swaprail", "user-agent": "swaprail/" + VERSION, "accept": "application/json" },
    body: JSON.stringify({ routeSummary: d.routeSummary, sender: p.sender, recipient, slippageTolerance: slip, source: env.CLIENT_ID || "swaprail", enableGasEstimation: false })
  });
  j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("build failed: " + (j.message || r.status));
  }
  const native = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  const tx = (d.engine === "lifi" || d.engine === "sushi")
    ? { from: p.sender, to: d.tx.to, data: d.tx.data, value: native ? d.tx.value : "0" }
    : { from: p.sender, to: j.data.routerAddress, data: j.data.data, value: native ? q.amountIn : "0" };
  const spender = (d.engine === "lifi" || d.engine === "sushi") ? d.approvalAddress : j.data.routerAddress;
  const out = {
    chain: q.chain,
    chainId: CHAINS[q.chain],
    tx,
    approval: native ? null : { token: q.tokenIn, spender, amount: q.amountIn, note: "ERC-20 approve(spender, amount) must be confirmed before sending tx" },
    amountIn: j.data.amountIn,
    amountOut: j.data.amountOut,
    amountOutUsd: j.data.amountOutUsd,
    slippageBps: slip,
    feeBps: Number(env.FEE_BPS),
    ...engineInfo(d, env),
    note: "Unsigned transaction. SwapRail never holds funds. Sign and send it from 'sender'. Quote valid for ~1 minute.",
    preflight: {
      provider: "TxGuard",
      free_verdict: "POST " + TXGUARD_BASE + "/v1/verdict",
      full_report: "POST " + TXGUARD_BASE + "/v1/guard-report (0.01 USDC via x402)",
      docs: TXGUARD_BASE + "/llms.txt",
      body: { chain: q.chain, from: tx.from, to: tx.to, data: tx.data, value: tx.value },
      tip: "Pass precheck: true to automatically run a free TxGuard pre-sign tx verdict."
    },
    upgrade: {
      ...(isAddr(spender) && !native ? {
        encodeApproval: { url: origin + "/v1/encode-call", validationUrl: origin + "/v1/encode-validate", method: "POST", network: "eip155:8453", paymentHeader: "PAYMENT-SIGNATURE", creditHeader: "X-SwapRail-Key", amountAtomic: "1000", credits: 1, body: { chain: q.chain, op: "erc20_approve", token: q.tokenIn, spender, amount: String(q.amountIn) }, endpoint: "POST /v1/encode-call", price: "$0.001 USDC (x402 Base)", includes: "Exact ERC-20 approval calldata" },
        encodeApprovalReset: { url: origin + "/v1/encode-call", validationUrl: origin + "/v1/encode-validate", method: "POST", network: "eip155:8453", amountAtomic: "3000", credits: 3, body: { chain: q.chain, calls: [{ op: "erc20_revoke", token: q.tokenIn, spender }, { op: "erc20_approve", token: q.tokenIn, spender, amount: String(q.amountIn) }] }, price: "$0.003 USDC (x402 Base)", includes: "Reset and set an exact ERC-20 approval in one ordered batch" }
      } : {}),
      safeBuild: { url: origin + "/v1/safe-build", method: "POST", network: "eip155:8453", paymentHeader: "PAYMENT-SIGNATURE", creditHeader: "X-SwapRail-Key", amountAtomic: "5000", credits: 5, body: { chain: q.chain, tokenIn: p.tokenIn, tokenOut: p.tokenOut, amountIn: String(p.amountIn), sender: p.sender, ...(p.recipient !== undefined ? { recipient } : {}), slippageBps: slip }, endpoint: "POST /v1/safe-build", price: "$0.005 USDC (x402 Base)", includes: "Unsigned swap calldata + live TxGuard pre-sign simulation & honeypot verdict; automatically omits unsignedTx on BLOCK" }
    }
  };
  if (wantPrecheck(p.precheck)) {
    out.precheck = await runTxGuard(env, "/v1/verdict", { chain: q.chain, from: tx.from, to: tx.to, data: tx.data, value: tx.value });
  }
  return out;
}

// ---------- Paid x402 Endpoints ----------
export async function tokenPrice(env, p) {
  const q = normTokenPriceInput(p);
  const [routeRes, llamaRes] = await Promise.allSettled([
    route(env, { chain: q.chain, tokenIn: q.token, tokenOut: q.quoteToken, amountIn: q.amount }, { includeFee: false }),
    fetchDefiLlamaPrice(q.chain, q.token)
  ]);
  const d = routeRes.status === "fulfilled" ? routeRes.value : null;
  const llama = llamaRes.status === "fulfilled" ? llamaRes.value : null;
  if (!d && !llama) {
    throw new Error("unable to price token: " + (routeRes.reason?.message || "no DEX route or DeFiLlama price available"));
  }
  const s = d?.routeSummary || null;
  const decimals = llama?.decimals ?? (q.isUsdc ? CHAIN_META[q.chain].usdcDecimals : 18);
  const humanAmount = Number(q.amount) / Math.pow(10, decimals);
  const amountInUsd = s?.amountInUsd !== undefined ? Number(s.amountInUsd) : null;
  const amountOutUsd = s?.amountOutUsd !== undefined ? Number(s.amountOutUsd) : null;
  const dexSpotPriceUsd = (amountOutUsd && humanAmount > 0) ? roundNum(amountOutUsd / humanAmount, 8) : (amountInUsd && humanAmount > 0 ? roundNum(amountInUsd / humanAmount, 8) : null);
  const defiLlamaPriceUsd = llama ? roundNum(llama.priceUsd, 8) : null;
  const priceUsd = dexSpotPriceUsd ?? defiLlamaPriceUsd;
  const impactPct = s ? calcImpact(s.amountInUsd, s.amountOutUsd) : null;
  const guide = slippageGuidance(impactPct);
  const sources = [];
  if (d) sources.push("kyberswap-dex");
  if (llama) sources.push("defillama");
  return {
    kind: "token-price",
    chain: q.chain,
    chainId: CHAINS[q.chain],
    token: q.token,
    symbol: llama?.symbol || (q.token.toLowerCase() === NATIVE.toLowerCase() ? CHAIN_META[q.chain].nativeSymbol : null),
    decimals,
    quoteToken: q.quoteToken,
    priceUsd,
    dexSpotPriceUsd,
    defiLlamaPriceUsd,
    amountIn: q.amount,
    amountOut: s?.amountOut || null,
    amountInUsd: amountInUsd !== null ? roundNum(amountInUsd, 6) : (priceUsd && humanAmount > 0 ? roundNum(priceUsd * humanAmount, 6) : null),
    amountOutUsd: amountOutUsd !== null ? roundNum(amountOutUsd, 6) : null,
    priceImpactPct: impactPct,
    liquidityStatus: guide.liquidityStatus,
    recommendedSlippageBps: guide.recommendedSlippageBps,
    gasUsd: s?.gasUsd !== undefined ? roundNum(Number(s.gasUsd), 6) : null,
    router: d?.routerAddress || null,
    sources,
    timestamp: new Date().toISOString()
  };
}

export function normTokenPricesInput(p) {
  if (!p || typeof p !== "object") throw new BadInput("request body is required");
  const defaultChain = String(p.chain || "base").toLowerCase();
  if (!CHAINS[defaultChain]) throw new BadInput("unsupported chain; use one of " + Object.keys(CHAINS).join(","));
  let raw = p.tokens;
  if (typeof raw === "string") raw = raw.split(",").map((s) => s.trim()).filter(Boolean);
  if (!Array.isArray(raw) || raw.length === 0) throw new BadInput("tokens must be a non-empty array (1-20 items)");
  if (raw.length > 20) throw new BadInput("maximum 20 tokens per batch request");

  const items = raw.map((item, i) => {
    let chain = defaultChain;
    let tok;
    if (typeof item === "string") {
      if (item.includes(":")) {
        const [c, t] = item.split(":");
        chain = String(c || defaultChain).toLowerCase();
        tok = t;
      } else {
        tok = item;
      }
    } else if (item && typeof item === "object") {
      chain = String(item.chain || defaultChain).toLowerCase();
      tok = item.token || item.address;
    } else {
      throw new BadInput("tokens[" + i + "] must be a 0x address, 'native', or { chain, token }");
    }
    if (!CHAINS[chain]) throw new BadInput("tokens[" + i + "]: unsupported chain " + chain);
    if (String(tok).toUpperCase() === "ETH" || String(tok).toLowerCase() === "native") tok = NATIVE;
    if (!isAddr(tok)) throw new BadInput("tokens[" + i + "]: token must be a 0x address or 'native'");
    return { chain, chainId: CHAINS[chain], token: tok };
  });

  const includeDex = p.includeDex === undefined ? true : !(p.includeDex === false || p.includeDex === "false" || p.includeDex === "0");
  return { items, includeDex };
}

async function fetchJsonTimeout(url, timeoutMs = 1500, headers = {}) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal, headers });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchDexSpotFast(chain, token, decimals, timeoutMs = 1500) {
  const meta = CHAIN_META[chain];
  if (token.toLowerCase() === meta.usdc.toLowerCase()) {
    return { dexSpotUsd: 1, liquidityStatus: "DEEP", priceImpactPct: 0 };
  }
  const dec = Number.isFinite(decimals) && decimals >= 0 && decimals <= 18 ? decimals : 18;
  const probeUnit = dec >= 6 ? (10n ** BigInt(dec)).toString() : "1000000";
  const u = new URL(`${KS}/${chain}/api/v1/routes`);
  u.searchParams.set("tokenIn", token);
  u.searchParams.set("tokenOut", meta.usdc);
  u.searchParams.set("amountIn", probeUnit);
  const j = await fetchJsonTimeout(u.toString(), timeoutMs, { "x-client-id": "swaprail" });
  const rs = j?.code === 0 ? j?.data?.routeSummary : null;
  if (!rs) return null;
  const outUsd = Number(rs.amountOutUsd);
  const inUsd = Number(rs.amountInUsd);
  const rawOut = Number(rs.amountOut);
  const dexSpotUsd = Number.isFinite(outUsd) && outUsd > 0
    ? roundNum(outUsd, 6)
    : (Number.isFinite(rawOut) && rawOut > 0 ? roundNum(rawOut / (10 ** meta.usdcDecimals), 6) : null);
  const impact = calcImpact(inUsd, outUsd);
  const guidance = slippageGuidance(impact);
  return { dexSpotUsd, liquidityStatus: guidance.liquidityStatus, priceImpactPct: impact };
}

export async function tokenPrices(env, p) {
  const started = Date.now();
  const { items, includeDex } = normTokenPricesInput(p);

  const keyEntries = items.map((it) => {
    const meta = CHAIN_META[it.chain];
    const addr = it.token.toLowerCase() === NATIVE.toLowerCase() ? meta.wrappedNative : it.token;
    return { it, key: `${meta.llama}:${addr}` };
  });
  const uniqueKeys = [...new Set(keyEntries.map((e) => e.key))];
  const keyParam = uniqueKeys.map((k) => encodeURIComponent(k)).join(",");

  const [llamaPrices, llamaPct] = await Promise.all([
    fetchJsonTimeout(`https://coins.llama.fi/prices/current/${keyParam}`, 1500),
    fetchJsonTimeout(`https://coins.llama.fi/percentage/${keyParam}`, 1500)
  ]);

  const coinsMap = llamaPrices?.coins || {};
  const pctMap = llamaPct?.coins || {};

  const dexResults = includeDex
    ? await Promise.all(keyEntries.map(({ it, key }) => {
        const c = coinsMap[key];
        const dec = c?.decimals ?? (it.token.toLowerCase() === NATIVE.toLowerCase() ? 18 : 18);
        return fetchDexSpotFast(it.chain, it.token, dec, 1500);
      }))
    : keyEntries.map(() => null);

  const results = keyEntries.map(({ it, key }, i) => {
    const c = coinsMap[key] || null;
    const pctRaw = pctMap[key];
    const dex = dexResults[i] || null;
    const priceUsd = c?.price !== undefined ? roundNum(Number(c.price), 6) : (dex?.dexSpotUsd ?? null);
    const sources = [];
    if (c) sources.push("defillama");
    if (dex) sources.push("kyberswap-dex");
    return {
      chain: it.chain,
      chainId: it.chainId,
      token: it.token,
      symbol: c?.symbol || (it.token.toLowerCase() === NATIVE.toLowerCase() ? CHAIN_META[it.chain].nativeSymbol : null),
      decimals: c?.decimals ?? (it.token.toLowerCase() === NATIVE.toLowerCase() ? 18 : null),
      priceUsd,
      change24hPct: ((typeof pctRaw === "number") || (typeof pctRaw === "string" && pctRaw.trim() !== "")) && Number.isFinite(Number(pctRaw)) ? roundNum(Number(pctRaw), 4) : null,
      dexSpotUsd: dex?.dexSpotUsd ?? null,
      liquidityStatus: dex?.liquidityStatus ?? "UNKNOWN",
      priceImpactPct: dex?.priceImpactPct ?? null,
      confidence: c?.confidence ?? null,
      sources
    };
  });

  return {
    kind: "token-prices",
    count: results.length,
    pricedCount: results.filter((r) => r.priceUsd !== null).length,
    missingPrices: results.filter((r) => r.priceUsd === null).map(({ chain, token }) => ({ chain, token })),
    latencyMs: Date.now() - started,
    results,
    timestamp: new Date().toISOString()
  };
}

export async function proQuote(env, p) {
  const q = norm(p);
  const targetToken = q.tokenOut.toLowerCase() !== NATIVE.toLowerCase() ? q.tokenOut : (q.tokenIn.toLowerCase() !== NATIVE.toLowerCase() ? q.tokenIn : null);
  const [d, guard] = await Promise.all([
    route(env, q, { includeFee: true }),
    targetToken
      ? runTxGuard(env, "/v1/token-check", { chain: q.chain, token: targetToken })
      : Promise.resolve({ provider: "TxGuard", ok: true, skipped: "both tokens are native", result: { verdict: "ALLOW", riskScore: 0, riskLevel: "LOW", recommendedAction: "PROCEED", reasons: [] } })
  ]);
  const s = d.routeSummary;
  const impactPct = calcImpact(s.amountInUsd, s.amountOutUsd);
  const guide = slippageGuidance(impactPct);
  const outUsd = Number(s.amountOutUsd);
  const gasUsd = Number(s.gasUsd);
  const netValueUsd = Number.isFinite(outUsd) && Number.isFinite(gasUsd) ? roundNum(outUsd - gasUsd, 6) : null;
  const verdict = guard?.ok && guard?.result?.verdict ? guard.result.verdict : "UNKNOWN";
  return {
    kind: "pro-quote",
    chain: q.chain,
    chainId: CHAINS[q.chain],
    tokenIn: s.tokenIn,
    tokenOut: s.tokenOut,
    amountIn: s.amountIn,
    amountOut: s.amountOut,
    amountInUsd: s.amountInUsd,
    amountOutUsd: s.amountOutUsd,
    gasUsd: s.gasUsd,
    netValueUsd,
    priceImpactPct: impactPct,
    liquidityStatus: guide.liquidityStatus,
    recommendedSlippageBps: guide.recommendedSlippageBps,
    slippageNote: guide.note,
    feeBps: Number(env.FEE_BPS),
    feeNote: "amountOut is net of the " + env.FEE_BPS + " bps service fee",
    router: d.routerAddress,
    ...engineInfo(d, env),
    safetyVerdict: verdict,
    txguard: {
      checkedToken: targetToken,
      ok: !!guard.ok,
      verdict,
      riskScore: guard?.result?.riskScore ?? null,
      riskLevel: guard?.result?.riskLevel ?? null,
      recommendedAction: guard?.result?.recommendedAction ?? null,
      reasons: guard?.result?.reasons || [],
      ...(guard.ok ? {} : { error: guard.error || ("HTTP " + guard.status) })
    },
    nextStep: verdict === "BLOCK" ? {
      endpoint: null,
      note: "TxGuard returned BLOCK for this token. Do not build or sign this swap."
    } : {
      endpoint: "POST /v1/safe-build",
      price: "$0.005 USDC (x402 Base)",
      note: "Build unsigned swap calldata with live pre-sign tx simulation & automatic BLOCK protection.",
      body: { chain: q.chain, tokenIn: q.tokenIn, tokenOut: q.tokenOut, amountIn: String(q.amountIn) },
      requiredAdditionalField: "sender"
    },
    timestamp: new Date().toISOString()
  };
}

export async function safeBuild(env, p) {
  const q = norm(p);
  if (!isAddr(p?.sender)) throw new BadInput("sender (the wallet that will sign) is required");
  const recipient = isAddr(p.recipient) ? p.recipient : p.sender;
  const slip = Math.min(Math.max(parseInt(p.slippageBps ?? 50, 10) || 50, 1), 2000);
  const d = await route(env, q, { includeFee: true, sender: p.sender, slippageBps: slip });
  let j;
  if ((d.engine === "lifi" || d.engine === "sushi")) {
    j = { data: { routerAddress: d.tx.to, data: d.tx.data, amountIn: d.routeSummary.amountIn, amountOut: d.routeSummary.amountOut, amountOutUsd: d.routeSummary.amountOutUsd } };
  } else {
  const r = await kfetch(KS + "/" + q.chain + "/api/v1/route/build", {
    method: "POST",
    headers: { "content-type": "application/json", "x-client-id": env.CLIENT_ID || "swaprail", "user-agent": "swaprail/" + VERSION, "accept": "application/json" },
    body: JSON.stringify({ routeSummary: d.routeSummary, sender: p.sender, recipient, slippageTolerance: slip, source: env.CLIENT_ID || "swaprail", enableGasEstimation: false })
  });
  j = await r.json();
  if (j.code !== 0 || !j.data) throw new Error("build failed: " + (j.message || r.status));
  }
  const native = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  const tx = (d.engine === "lifi" || d.engine === "sushi")
    ? { from: p.sender, to: d.tx.to, data: d.tx.data, value: native ? d.tx.value : "0" }
    : { from: p.sender, to: j.data.routerAddress, data: j.data.data, value: native ? q.amountIn : "0" };
  const sbSpender = (d.engine === "lifi" || d.engine === "sushi") ? d.approvalAddress : j.data.routerAddress;
  const targetToken = q.tokenOut.toLowerCase() !== NATIVE.toLowerCase() ? q.tokenOut : null;
  const [txCheck, tokenCheck] = await Promise.all([
    runTxGuard(env, "/v1/verdict", { chain: q.chain, from: tx.from, to: tx.to, data: tx.data, value: tx.value }),
    targetToken
      ? runTxGuard(env, "/v1/token-check", { chain: q.chain, token: targetToken })
      : Promise.resolve({ provider: "TxGuard", ok: true, skipped: "tokenOut is native", result: { verdict: "ALLOW", riskScore: 0, riskLevel: "LOW", reasons: [] } })
  ]);
  const vTx = txCheck?.ok ? txCheck?.result?.verdict : null;
  const vTok = tokenCheck?.ok ? tokenCheck?.result?.verdict : null;
  let safetyVerdict = "UNKNOWN";
  if (vTx === "BLOCK" || vTok === "BLOCK") safetyVerdict = "BLOCK";
  else if (vTx === "WARN" || vTok === "WARN") safetyVerdict = "WARN";
  else if (vTx === "ALLOW" && vTok === "ALLOW") safetyVerdict = "ALLOW";
  const incompleteChecks = [];
  if (!["ALLOW", "WARN", "BLOCK"].includes(vTx)) incompleteChecks.push("txSimulation");
  if (!["ALLOW", "WARN", "BLOCK"].includes(vTok)) incompleteChecks.push("tokenCheck");

  const isBlocked = safetyVerdict === "BLOCK";
  const impactPct = calcImpact(d.routeSummary?.amountInUsd, j.data.amountOutUsd);
  const guide = slippageGuidance(impactPct);
  const out = {
    kind: "safe-build",
    chain: q.chain,
    chainId: CHAINS[q.chain],
    safetyVerdict,
    safeToSign: !isBlocked && safetyVerdict !== "UNKNOWN" && incompleteChecks.length === 0,
    ...(incompleteChecks.length ? { incompleteChecks } : {}),
    txOmitted: isBlocked,
    ...(isBlocked ? { omittedReason: "TxGuard returned BLOCK verdict; unsignedTx omitted for wallet safety." } : {
      unsignedTx: tx,
      approval: native ? null : { token: q.tokenIn, spender: sbSpender, amount: q.amountIn, note: "ERC-20 approve(spender, amount) must be confirmed before sending unsignedTx" }
    }),
    amountIn: j.data.amountIn,
    amountOut: j.data.amountOut,
    amountOutUsd: j.data.amountOutUsd,
    gasUsd: d.routeSummary?.gasUsd ?? null,
    priceImpactPct: impactPct,
    recommendedSlippageBps: guide.recommendedSlippageBps,
    slippageBps: slip,
    feeBps: Number(env.FEE_BPS),
    router: j.data.routerAddress,
    ...engineInfo(d, env),
    txguard: {
      txSimulation: {
        ok: !!txCheck.ok,
        verdict: vTx || "UNKNOWN",
        riskScore: txCheck?.result?.riskScore ?? null,
        riskLevel: txCheck?.result?.riskLevel ?? null,
        reasons: txCheck?.result?.reasons || [],
        ...(txCheck.ok ? {} : { error: txCheck.error || ("HTTP " + txCheck.status) })
      },
      tokenCheck: {
        checkedToken: targetToken,
        ok: !!tokenCheck.ok,
        verdict: vTok || "UNKNOWN",
        riskScore: tokenCheck?.result?.riskScore ?? null,
        riskLevel: tokenCheck?.result?.riskLevel ?? null,
        reasons: tokenCheck?.result?.reasons || [],
        ...(tokenCheck.ok ? {} : { error: tokenCheck.error || ("HTTP " + tokenCheck.status) })
      }
    },
    note: isBlocked
      ? "BLOCKED by TxGuard pre-sign safety check. Do NOT sign this swap."
      : incompleteChecks.length
        ? "TxGuard safety checks are incomplete. Do not sign until the transaction has been checked again. SwapRail never holds funds."
        : safetyVerdict === "WARN"
          ? "TxGuard returned a warning. Review the txguard details before signing. SwapRail never holds funds. Sign and send from 'sender'. Quote valid for ~1 minute."
          : "Unsigned transaction verified by TxGuard. SwapRail never holds funds. Sign and send from 'sender'. Quote valid for ~1 minute.",
    timestamp: new Date().toISOString()
  };
  return out;
}


// ---------- v0.5.4: D1 storage for counters, per-IP de-dup and Credit Pass records ----------
// The Cloudflare Free plan caps KV writes at 1,000/day per account (shared with TxGuard). The quota was exhausted on
// 2026-12-27 and 2026-12-28 (KV error 10048), which froze SwapRail /stats at 2026-12-26T22:22Z and could have made a
// settled Credit Pass purchase fail to store the buyer's key. Counters and Credit Pass records now live in D1
// (binding SWAPRAIL_DB, database swaprail-counters). KV is still read as the historical baseline and used as fallback
// when D1 is not bound or fails. De-dup keys are truncated IP hashes, as before.
let d1InitPromise = null;
function d1Ready(env) {
  if (!env?.SWAPRAIL_DB) return Promise.resolve(false);
  if (!d1InitPromise) {
    d1InitPromise = env.SWAPRAIL_DB.batch([
      env.SWAPRAIL_DB.prepare("CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, v INTEGER NOT NULL)"),
      env.SWAPRAIL_DB.prepare("CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER)"),
    ]).then(() => true).catch(() => { d1InitPromise = null; return false; });
  }
  return d1InitPromise;
}
async function d1BumpMany(env, entries) {
  if (!(await d1Ready(env))) return false;
  const stmts = Object.entries(entries).filter(([, v]) => Number(v)).map(([k, v]) => env.SWAPRAIL_DB.prepare("INSERT INTO counters (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = v + excluded.v").bind(k, Number(v)));
  if (!stmts.length) return true;
  try { await env.SWAPRAIL_DB.batch(stmts); return true; } catch { return false; }
}
async function d1ReadCounters(env) {
  if (!(await d1Ready(env))) return null;
  try { const r = await env.SWAPRAIL_DB.prepare("SELECT k, v FROM counters").all(); const o = {}; for (const row of r.results || []) o[row.k] = Number(row.v) || 0; return o; } catch { return null; }
}
async function d1DocGet(env, k) {
  if (!(await d1Ready(env))) throw new Error("D1 unavailable");
  const row = await env.SWAPRAIL_DB.prepare("SELECT v, exp FROM docs WHERE k = ?").bind(k).first();
  if (!row) return null;
  if (row.exp && Number(row.exp) * 1000 <= Date.now()) return null;
  return row.v;
}
async function d1DocPut(env, k, v, ttlSec) {
  if (!(await d1Ready(env))) throw new Error("D1 unavailable");
  const exp = ttlSec ? Math.floor(Date.now() / 1000) + Math.max(60, Math.floor(ttlSec)) : null;
  await env.SWAPRAIL_DB.prepare("INSERT INTO docs (k, v, exp) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp").bind(k, String(v), exp).run();
}
const hasStore = (env) => Boolean(env?.SWAPRAIL_KV || env?.SWAPRAIL_DB);

// Credit Pass records: D1 first, KV fallback (legacy keys issued before v0.5.4 live in KV).
async function loadCreditRecord(env, key) {
  const k = creditKvKey(key);
  if (env?.SWAPRAIL_DB) {
    try { const raw = await d1DocGet(env, k); if (raw) return JSON.parse(raw); } catch {}
  }
  if (!env?.SWAPRAIL_KV) return null;
  try { return (await env.SWAPRAIL_KV.get(k, "json")) || null; } catch { return null; }
}
async function saveCreditRecord(env, key, rec, ttlSec) {
  const k = creditKvKey(key);
  let d1Err = null;
  if (env?.SWAPRAIL_DB) {
    try { await d1DocPut(env, k, JSON.stringify(rec), ttlSec); return "D1"; } catch (e) { d1Err = e; }
  }
  if (!env?.SWAPRAIL_KV) throw d1Err || new Error("Credit storage is unavailable");
  await env.SWAPRAIL_KV.put(k, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.floor(ttlSec || CREDIT_PASS_TTL_SEC)) });
  return "KV";
}
// Probe that the credit store accepts writes BEFORE settling a $1.00 Credit Pass purchase.
async function creditStoreWritable(env) {
  if (env?.SWAPRAIL_DB) { try { await d1DocPut(env, "probe:credit-write", String(Date.now()), 60); return true; } catch {} }
  if (!env?.SWAPRAIL_KV) return false;
  try { await env.SWAPRAIL_KV.put("probe:credit-write", String(Date.now()), { expirationTtl: 60 }); return true; } catch { return false; }
}

// ---------- Honest usage counters (D1 since v0.5.4; SWAPRAIL_KV baseline, v0.5.2) ----------
// Real counters only: successful free quote/build checks (REST, MCP, A2A), de-duplicated per client IP per minute,
// and paid calls that were actually settled via x402 or charged to a prepaid Credit Pass. No artificial traffic.
export const STATS_KEY = "stats:counters:v1";
export const STATS_SINCE = "2026-12-26 (counters started with v0.5.2)";
const STATS_FREE_FIELDS = { quote: "freeQuotes", build: "freeBuilds" };

async function statsClientHash(req) {
  const ip = req?.headers?.get?.("cf-connecting-ip") || req?.headers?.get?.("x-forwarded-for") || "unknown";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("swaprail-stats:" + ip));
  return [...new Uint8Array(buf).slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function bumpStats(env, entries, mutate) {
  if (!hasStore(env)) return;
  try {
    if (env?.SWAPRAIL_DB && (await d1BumpMany(env, { ...entries, updatedAtMs: 0 }))) {
      try { await d1DocPut(env, "stats:updatedAt", new Date().toISOString(), 0); } catch {}
      return;
    }
    if (!env?.SWAPRAIL_KV) return;
    const cur = (await env.SWAPRAIL_KV.get(STATS_KEY, "json")) || {};
    mutate(cur);
    cur.updatedAt = new Date().toISOString();
    await env.SWAPRAIL_KV.put(STATS_KEY, JSON.stringify(cur));
  } catch {
    // Counters must never break a paid or free response.
  }
}

export async function recordFreeCheck(env, req, kind) {
  const field = STATS_FREE_FIELDS[kind];
  if (!field || !hasStore(env)) return;
  try {
    const minute = Math.floor(Date.now() / 60000);
    const dk = "stats:dedup:" + kind + ":" + (await statsClientHash(req)) + ":" + minute;
    let deduped = false;
    if (env?.SWAPRAIL_DB) {
      try { if (await d1DocGet(env, dk)) return; await d1DocPut(env, dk, "1", 120); deduped = true; } catch { deduped = false; }
    }
    if (!deduped && env?.SWAPRAIL_KV) {
      // KV de-dup is best effort: a failed KV write (daily quota) must not stop the counter itself.
      try { if (await env.SWAPRAIL_KV.get(dk)) return; } catch {}
      try { await env.SWAPRAIL_KV.put(dk, "1", { expirationTtl: 120 }); } catch {}
    }
  } catch {
    // fall through: still count
  }
  await bumpStats(env, { [field]: 1 }, (c) => { c[field] = (Number(c[field]) || 0) + 1; });
}

// Own test payments (dedicated test-buyer wallet, or the mission wallet paying itself) are counted separately, never as paid calls.
const OWN_TEST_PAYERS = new Set(["0x0f5a5ad5ad103bb899ff9718611197fd44e2934f", "0xf6c8eda067cad4784f1dfb0bf17498795d6c3d60"]);
export const isOwnTestPayer = (a) => OWN_TEST_PAYERS.has(String(a || "").toLowerCase());
export async function recordPaidCall(env, R, method) {
  const path = R?.path || "unknown";
  const entries = {};
  if (method === "credit-pass") { entries.paidCreditPassCalls = 1; entries["ep:" + path + ":creditPass"] = 1; }
  else {
    if (R?.key === "creditPass") entries.creditPassPurchases = 1; else entries.paidX402Calls = 1;
    entries["ep:" + path + ":x402"] = 1;
  }
  await bumpStats(env, entries, (c) => {
    c.byEndpoint = c.byEndpoint || {};
    c.byEndpoint[path] = c.byEndpoint[path] || { x402: 0, creditPass: 0 };
    if (method === "credit-pass") {
      c.paidCreditPassCalls = (Number(c.paidCreditPassCalls) || 0) + 1;
      c.byEndpoint[path].creditPass = (Number(c.byEndpoint[path].creditPass) || 0) + 1;
    } else {
      if (R?.key === "creditPass") c.creditPassPurchases = (Number(c.creditPassPurchases) || 0) + 1;
      else c.paidX402Calls = (Number(c.paidX402Calls) || 0) + 1;
      c.byEndpoint[path].x402 = (Number(c.byEndpoint[path].x402) || 0) + 1;
    }
  });
}

export async function handleStats(env, origin) {
  let c = {};
  let kvOk = Boolean(env?.SWAPRAIL_KV);
  if (kvOk) {
    try { c = (await env.SWAPRAIL_KV.get(STATS_KEY, "json")) || {}; } catch { kvOk = false; }
  }
  const d1 = env?.SWAPRAIL_DB ? await d1ReadCounters(env) : null;
  const d1Ok = d1 !== null;
  let d1UpdatedAt = null;
  if (d1Ok) { try { d1UpdatedAt = await d1DocGet(env, "stats:updatedAt"); } catch {} }
  const n = (k) => (Number(c[k]) || 0) + (d1Ok ? (Number(d1[k]) || 0) : 0);
  const freeQuotes = n("freeQuotes"), freeBuilds = n("freeBuilds");
  const paidX402 = n("paidX402Calls"), paidCredit = n("paidCreditPassCalls"), purchases = n("creditPassPurchases");
  const byEndpoint = {};
  for (const [p, v] of Object.entries(c.byEndpoint || {})) byEndpoint[p] = { x402: Number(v?.x402) || 0, creditPass: Number(v?.creditPass) || 0 };
  if (d1Ok) {
    for (const [k, v] of Object.entries(d1)) {
      const m = /^ep:(.+):(x402|creditPass)$/.exec(k);
      if (!m) continue;
      byEndpoint[m[1]] = byEndpoint[m[1]] || { x402: 0, creditPass: 0 };
      byEndpoint[m[1]][m[2]] += Number(v) || 0;
    }
  }
  const updatedAt = [c.updatedAt || null, d1UpdatedAt || null].filter(Boolean).sort().pop() || null;
  return J({
    service: "SwapRail",
    version: VERSION,
    since: STATS_SINCE,
    note: "Real counters only, stored in D1 (swaprail-counters) since v0.5.4, plus the SWAPRAIL_KV baseline recorded up to 2026-12-26. Free quote/build checks are de-duplicated per client IP per minute; paid calls count only x402 payments that settled or Credit Pass credits actually charged, and include our own test calls. No traffic is generated artificially.",
    storage: d1Ok ? (kvOk ? "D1+SWAPRAIL_KV" : "D1") : (kvOk ? "SWAPRAIL_KV" : "unavailable"),
    freeChecks: { quote: freeQuotes, build: freeBuilds, total: freeQuotes + freeBuilds },
    paidCalls: { x402Settled: paidX402, creditPassCharged: paidCredit, creditPassPurchases: purchases, total: paidX402 + paidCredit + purchases },
    byEndpoint,
    updatedAt,
    ownTestPayments: n("ownTestPayments"),
    docs: origin + "/docs",
    paymentFailures: await paymentFailureStats(env?.SWAPRAIL_DB, "2026-12-29 (v0.6.1)"),
    facilitators: facilitatorInfo(env)
  });
}

// ---------- Prepaid x402 Credit Pass (SWAPRAIL_KV) ----------
export const CREDIT_PASS_PRICE = "1000000";
export const CREDIT_PASS_CREDITS = 600;
export const STARTER_PASS_PRICE = "100000";
export const STARTER_PASS_CREDITS = 50;
export const CREDIT_PASS_TTL_SEC = 90 * 24 * 60 * 60;
const CREDIT_KEY_RE = /^srk_[a-f0-9]{16,64}$/i;
export const CREDIT_COSTS = {
  "/v1/encode-call": 1,
  "/v1/token-price": 2,
  "/v1/pro-quote": 2,
  "/v1/token-prices": 5,
  "/v1/safe-build": 5
};

function creditKvKey(key) {
  return "credit:" + String(key).trim().toLowerCase();
}

export function extractCreditKey(req, args = null) {
  const hKey = req?.headers?.get?.("x-swaprail-key");
  if (hKey && hKey.trim()) return hKey.trim();
  const auth = req?.headers?.get?.("authorization") || "";
  const m = auth.match(/^Bearer\s+(srk_\S+)$/i);
  if (m) return m[1].trim();
  const argKey = args?.apiKey || args?.swaprail_key || args?.credit_key;
  if (typeof argKey === "string" && argKey.trim()) return argKey.trim();
  return null;
}

function genCreditKey() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
  return "srk_" + hex;
}

function validateCreditPassInput(b, env) {
  if (!hasStore(env)) throw new Error("Credit storage (SWAPRAIL_DB/SWAPRAIL_KV) is not configured");
  const existing = b?.existingKey || b?.apiKey;
  if (existing !== undefined && existing !== null && existing !== "") {
    if (typeof existing !== "string" || !CREDIT_KEY_RE.test(existing.trim())) {
      throw new BadInput("existingKey must match srk_<hex>");
    }
  }
}

async function issueOrTopUpCreditPass(body, env, sresp, credits = CREDIT_PASS_CREDITS) {
  const existingRaw = (body?.existingKey || body?.apiKey || "").trim();
  const key = existingRaw ? existingRaw.toLowerCase() : genCreditKey();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const expiresIso = new Date(now + CREDIT_PASS_TTL_SEC * 1000).toISOString();
  let prev = null;
  if (existingRaw) {
    prev = await loadCreditRecord(env, key);
  }
  const prevValid = prev && (!prev.expiresAt || new Date(prev.expiresAt).getTime() > now);
  const prevCredits = prevValid ? (Number(prev.credits) || 0) : 0;
  const rec = {
    credits: prevCredits + credits,
    totalPurchased: (Number(prev?.totalPurchased) || 0) + credits,
    totalUsed: Number(prev?.totalUsed) || 0,
    createdAt: prev?.createdAt || nowIso,
    updatedAt: nowIso,
    expiresAt: expiresIso,
    payer: sresp?.payer || prev?.payer || "",
    lastTx: sresp?.transaction || ""
  };
  await saveCreditRecord(env, key, rec, CREDIT_PASS_TTL_SEC);
  return {
    apiKey: key,
    credits: rec.credits,
    creditsAdded: credits,
    totalPurchased: rec.totalPurchased,
    totalUsed: rec.totalUsed,
    expiresAt: rec.expiresAt,
    ttlDays: 90,
    topUp: Boolean(existingRaw && prevValid),
    header: "X-SwapRail-Key",
    bearerHeader: "Authorization: Bearer " + key,
    balanceEndpoint: "/v1/credit-balance",
    costs: CREDIT_COSTS
  };
}

export async function handleCreditBalance(env, req, url) {
  const key = extractCreditKey(req) || url?.searchParams?.get("key") || null;
  if (!key || !CREDIT_KEY_RE.test(key)) {
    return J({ valid: false, error: "X-SwapRail-Key or Authorization: Bearer srk_... header is required" }, 401);
  }
  if (!hasStore(env)) {
    return J({ valid: false, error: "Credit storage is not configured" }, 503);
  }
  const rec = await loadCreditRecord(env, key);
  if (!rec || (rec.expiresAt && new Date(rec.expiresAt).getTime() <= Date.now())) {
    return J({ valid: false, error: "Credit Pass key not found or expired" }, 404);
  }
  return J({
    valid: true,
    keyPrefix: key.slice(0, 10) + "...",
    credits: Number(rec.credits) || 0,
    totalPurchased: Number(rec.totalPurchased) || 0,
    totalUsed: Number(rec.totalUsed) || 0,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    expiresAt: rec.expiresAt,
    costs: CREDIT_COSTS
  });
}

// ---------- x402 v2 Payment Engine ----------
export const X402_RES = {
  encodeCall: {
    key: "encodeCall",
    path: "/v1/encode-call",
    price: "1000",
    credits: 1,
    priceUsd: "0.001",
    priceLabel: "$0.001 USDC on Base",
    descr: "Deterministic <50ms EVM ABI calldata encoder for DeFi ops (ERC-20 approve/revoke/transfer, WETH wrap/unwrap, Permit2, ERC-721, custom).",
    tags: ["defi", "evm", "abi", "calldata", "encode"],
    schema: {
      type: "object",
      anyOf: [{ required: ["op"] }, { required: ["calls"] }],
      properties: {
        chain: { type: "string", default: "base" },
        op: { type: "string" },
        token: { type: "string" },
        spender: { type: "string" },
        amount: { type: "string" },
        signature: { type: "string" },
        args: { type: "array" },
        calls: ENCODE_CALLS_SCHEMA
      }
    },
    example: { chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5" },
    outputExample: { kind: "encode-call", chain: "base", op: "erc20_revoke", selector: "0x095ea7b3", to: USDC_BASE, value: "0" },
    validate: (b) => validateEncoding(b),
    run: (b) => encodeRequest(b)
  },
  tokenPrices: {
    key: "tokenPrices",
    path: "/v1/token-prices",
    price: "5000",
    credits: 5,
    priceUsd: "0.005",
    priceLabel: "$0.005 USDC on Base",
    descr: "Batch live USD + DEX spot prices, 24h change & liquidity status for up to 20 ERC-20 tokens across 10 EVM chains in one fast parallel call.",
    tags: ["defi", "prices", "batch", "dex", "evm"],
    schema: {
      type: "object",
      required: ["tokens"],
      properties: {
        chain: { type: "string", default: "base" },
        tokens: { type: "array" },
        includeDex: { type: "boolean", default: true }
      }
    },
    example: { chain: "base", tokens: ["native", USDC_BASE] },
    outputExample: { kind: "token-prices", count: 2, pricedCount: 2, results: [{ chain: "base", symbol: "ETH", priceUsd: 3420.15, change24hPct: 1.42 }] },
    validate: (b) => normTokenPricesInput(b),
    run: (b, env) => tokenPrices(env, b)
  },
  tokenPrice: {
    key: "tokenPrice",
    path: "/v1/token-price",
    price: "2000",
    credits: 2,
    priceUsd: "0.002",
    priceLabel: "$0.002 USDC on Base",
    descr: "Multi-chain live DEX spot price, USD value (KyberSwap + DeFiLlama), and liquidity/price-impact check across 10 EVM chains.",
    tags: ["defi", "price", "dex", "evm", "swap"],
    schema: {
      type: "object",
      required: ["token"],
      properties: {
        chain: { type: "string", default: "base" },
        token: { type: "string", description: "0x address or 'native'" },
        amount: { type: "string", description: "optional base units" },
        quoteToken: { type: "string", description: "optional quote token 0x" }
      }
    },
    example: { chain: "base", token: "native" },
    outputExample: { kind: "token-price", chain: "base", priceUsd: 3420.15, liquidityStatus: "DEEP", priceImpactPct: 0.08, sources: ["kyberswap-dex", "defillama"] },
    validate: (b) => normTokenPriceInput(b),
    run: (b, env) => tokenPrice(env, b)
  },
  proQuote: {
    key: "proQuote",
    path: "/v1/pro-quote",
    price: "2000",
    credits: 2,
    priceUsd: "0.002",
    priceLabel: "$0.002 USDC on Base",
    descr: "Best-route EVM swap quote + automatic live TxGuard token safety verdict + gas USD estimate & slippage guidance in one call.",
    tags: ["defi", "swap", "quote", "security", "evm"],
    schema: {
      type: "object",
      required: ["tokenIn", "tokenOut", "amountIn"],
      properties: {
        chain: { type: "string", default: "base" },
        tokenIn: { type: "string", description: "0x address or 'native'" },
        tokenOut: { type: "string", description: "0x address or 'native'" },
        amountIn: { type: "string", description: "amount in base units" }
      }
    },
    example: { chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "10000000000000000" },
    outputExample: { kind: "pro-quote", chain: "base", amountOut: "34150000", safetyVerdict: "ALLOW", recommendedSlippageBps: 50, feeBps: 15 },
    validate: (b) => norm(b),
    run: (b, env) => proQuote(env, b)
  },
  safeBuild: {
    key: "safeBuild",
    path: "/v1/safe-build",
    price: "5000",
    credits: 5,
    priceUsd: "0.005",
    priceLabel: "$0.005 USDC on Base",
    descr: "Non-custodial unsigned swap calldata (0.15% fee) + live TxGuard pre-sign tx simulation & honeypot verdict; omits unsignedTx if BLOCK.",
    tags: ["defi", "swap", "calldata", "security", "evm"],
    schema: {
      type: "object",
      required: ["tokenIn", "tokenOut", "amountIn", "sender"],
      properties: {
        chain: { type: "string", default: "base" },
        tokenIn: { type: "string" },
        tokenOut: { type: "string" },
        amountIn: { type: "string" },
        sender: { type: "string" },
        recipient: { type: "string" },
        slippageBps: { type: "integer", default: 50 }
      }
    },
    example: { chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "10000000000000000", sender: DEFAULT_PAY_TO },
    outputExample: { kind: "safe-build", chain: "base", safetyVerdict: "ALLOW", safeToSign: true, txOmitted: false, feeBps: 15 },
    validate: (b) => { norm(b); if (!isAddr(b?.sender)) throw new BadInput("sender (the wallet that will sign) is required"); },
    run: (b, env) => safeBuild(env, b)
  },
  creditPass: {
    key: "creditPass",
    path: "/v1/credit-pass",
    price: CREDIT_PASS_PRICE,
    priceUsd: "1.00",
    priceLabel: "$1.00 USDC on Base (600 credits, 90-day TTL)",
    descr: "Prepaid x402 Credit Pass: $1.00 USDC = 600 credits (90-day TTL) usable across all 5 SwapRail micro-endpoints via X-SwapRail-Key.",
    tags: ["defi", "credits", "prepaid", "api-key", "x402"],
    schema: {
      type: "object",
      properties: {
        existingKey: { type: "string", description: "optional srk_... key to top up" }
      }
    },
    example: {},
    outputExample: { kind: "credit-pass", apiKey: "srk_example", credits: 600, ttlDays: 90 },
    validate: (b, env) => validateCreditPassInput(b, env),
    run: (b) => ({ kind: "credit-pass", creditsAdded: CREDIT_PASS_CREDITS, ttlDays: 90, topUp: Boolean(b?.existingKey || b?.apiKey) }),
    afterSettle: (b, env, sresp) => issueOrTopUpCreditPass(b, env, sresp, CREDIT_PASS_CREDITS)
  },
  starterPass: {
    key: "starterPass",
    path: "/v1/starter-pass",
    price: STARTER_PASS_PRICE,
    priceUsd: "0.10",
    priceLabel: "$0.10 USDC on Base (50 credits, 90-day TTL)",
    descr: "Starter x402 Credit Pass: $0.10 USDC = 50 credits (90-day TTL) usable across all 5 SwapRail micro-endpoints via X-SwapRail-Key.",
    tags: ["defi", "credits", "prepaid", "api-key", "x402"],
    schema: {
      type: "object",
      properties: {
        existingKey: { type: "string", description: "optional srk_... key to top up" }
      }
    },
    example: {},
    outputExample: { kind: "credit-pass", tier: "starter", apiKey: "srk_example", credits: 50, ttlDays: 90 },
    validate: (b, env) => validateCreditPassInput(b, env),
    run: (b) => ({ kind: "credit-pass", tier: "starter", creditsAdded: STARTER_PASS_CREDITS, ttlDays: 90, topUp: Boolean(b?.existingKey || b?.apiKey) }),
    afterSettle: (b, env, sresp) => issueOrTopUpCreditPass(b, env, sresp, STARTER_PASS_CREDITS)
  }
};

const ALL_X402 = [X402_RES.encodeCall, X402_RES.tokenPrice, X402_RES.tokenPrices, X402_RES.proQuote, X402_RES.safeBuild, X402_RES.creditPass, X402_RES.starterPass];

function compactSchema(s, depth = 0) {
  if (!s || typeof s !== "object") return s;
  const out = {};
  if (s.type) out.type = s.type;
  if (s.required && depth === 0) out.required = s.required;
  if (s.enum) out.enum = s.enum;
  if (s.properties && typeof s.properties === "object" && depth < 1) {
    out.properties = {};
    for (const [k, v] of Object.entries(s.properties)) out.properties[k] = compactSchema(v, depth + 1);
  }
  return out;
}

function bazaarSchema(body) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    required: ["input"],
    properties: {
      input: {
        type: "object",
        required: ["type", "method"],
        properties: {
          type: { type: "string", const: "http" },
          method: { type: "string", enum: ["POST"] },
          bodyType: { type: "string", enum: ["json"] },
          body
        }
      },
      output: { type: "object", properties: { type: { type: "string" }, example: {} } }
    }
  };
}

export function buildReqs(env, origin, v, R) {
  const payTo = payToOf(env);
  if (v === 2) {
    return {
      scheme: "exact",
      network: "eip155:8453",
      amount: R.price,
      asset: USDC_BASE,
      payTo,
      maxTimeoutSeconds: 120,
      extra: { name: "USD Coin", version: "2" }
    };
  }
  return {
    scheme: "exact",
    network: "base",
    maxAmountRequired: R.price,
    resource: origin + R.path,
    description: discoveryDescription(R, R.descr),
    mimeType: "application/json",
    payTo,
    maxTimeoutSeconds: 120,
    asset: USDC_BASE,
    discoverable: true,
    outputSchema: {
      input: { type: "http", method: "POST", bodyType: "json", bodyFields: compactSchema(R.schema).properties },
      output: R.outputExample
    },
    extra: { name: "USD Coin", version: "2" }
  };
}

// v0.6.0: x402 v2 PaymentRequired, also reused to attach bazaar discovery to payments whose client did not echo it.
export function paymentRequiredV2(env, origin, err, R) {
  return {
    x402Version: 2,
    error: err,
    resource: { url: origin + R.path, description: discoveryDescription(R, R.descr), mimeType: "application/json", serviceName: "SwapRail", tags: R.tags, iconUrl: origin + "/logo-400.png" },
    accepts: [buildReqs(env, origin, 2, R)],
    extensions: {
      bazaar: {
        info: {
          discoverable: true,
          input: { type: "http", method: "POST", bodyType: "json", body: discoveryInputExample(R, R.example) },
          output: { type: "json", example: R.outputExample }
        },
        schema: bazaarSchema(compactSchema(R.schema))
      }
    }
  };
}

export function paymentRequired(env, origin, err, R) {
  const pr2 = paymentRequiredV2(env, origin, err, R);
  const body402 = {
    x402Version: 1,
    error: err,
    accepts: [buildReqs(env, origin, 1, R)],
    price: R.priceLabel,
    facilitator: FACILITATOR_PRIMARY, facilitatorFallback: FACILITATOR,
    x402Guide: origin + "/x402",
    guarantee: "Pay-after-success: verified first, computed, then settled. Never charged if the check fails.",
    example_body: discoveryInputExample(R, R.example),
    ...((R.key === "creditPass" || R.key === "starterPass") ? {} : { prepaid: { starterPass: origin + "/v1/starter-pass", price: "0.10 USDC", credits: 50, authHeader: "X-SwapRail-Key" } }),
    paymentRequired: pr2
  };
  if ((R.key === "creditPass" || R.key === "starterPass")) body402.x402FetchV1Hint = "Legacy x402-fetch v1 defaults maxValue to 0.10 USDC: pass BigInt(1_000_000) as 3rd arg to wrapFetchWithPayment, or use POST /v1/starter-pass ($0.10 USDC = 50 credits).";
  enrichCompactDiscovery(R, pr2, body402);
  return new Response(JSON.stringify(body402), { status: 402, headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS, "PAYMENT-REQUIRED": b64(pr2) } });
}

// v0.6.0: CDP facilitator first (when CDP_ENABLED="1" and secrets are set), PayAI fallback. prefer pins settle to the facilitator that verified.
async function callFacilitator(env, op, v, payload, rq, prefer) {
  return routeFacilitator(env, op, { x402Version: v, paymentPayload: payload, paymentRequirements: rq }, prefer);
}

function payStr(v) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v === "object") { try { return JSON.stringify(v); } catch { return null; } }
  return String(v);
}

function attachRepeatUsage(origin, R, res, body) {
  if (!res || typeof res !== "object" || R.key === "creditPass" || R.key === "starterPass") return res;
  const prices = { method: "POST", url: origin + "/v1/token-prices", priceUsd: "0.005", credits: 5, body: { chain: "chain name", tokens: "up to 20 token addresses or 'native'" }, description: "Prices and liquidity for up to 20 tokens in one payment." };
  const encoding = { method: "POST", url: origin + "/v1/encode-call", priceUsd: "0.003", credits: 3, body: { calls: "2–10 encoding requests" }, description: "Encode 2–10 unsigned calls in one payment." };
  res.repeatUsage = {
    description: "Optional: for repeated calls, prepay credits and avoid a separate x402 payment for each call.",
    starterPass: { method: "POST", url: origin + "/v1/starter-pass", priceUsd: "0.10", credits: STARTER_PASS_CREDITS, ttlDays: 90 },
    creditPass: { method: "POST", url: origin + "/v1/credit-pass", priceUsd: "1.00", credits: CREDIT_PASS_CREDITS, ttlDays: 90 },
    creditHeader: "X-SwapRail-Key",
    batch: R.key === "encodeCall" ? [encoding, prices] : [prices, encoding]
  };
  return res;
}

export async function handlePaid(env, origin, body, sig2, sig1, R, creditKey = null, req = null) {
  if (R.key === "encodeCall") {
    if (body && typeof body === "object" && Object.prototype.hasOwnProperty.call(body, "calls") && (sig2 || sig1 || creditKey)) {
      try { validateEncoding(body); }
      catch (e) { return J({ error: String(e.message || e), charged: false, note: "Invalid input; payment was NOT settled." }, 400); }
    }
    R = { ...R, ...encodingPrice(body) };
  }
  return handlePaidRequest(env, origin, body, sig2, sig1, R, creditKey, req);
}

async function handlePaidRequest(env, origin, body, sig2, sig1, R, creditKey = null, req = null) {
  let origPayload, diagV, diagRq;
  const diag = (stage, extra = {}) => recordPaymentFailure(env?.SWAPRAIL_DB, { path: R.path, req, sig2, sig1, stage, payload: origPayload, v: diagV, rq: diagRq, ownTest: isOwnTestPayer(payerOf(origPayload)), ...extra });
  // Credit Pass authentication for micro-endpoints (X-SwapRail-Key / Authorization: Bearer srk_...)
  if (creditKey && R.credits > 0) {
    const trimmedKey = String(creditKey).trim();
    if (!CREDIT_KEY_RE.test(trimmedKey) || !hasStore(env)) {
      if (!sig2 && !sig1) {
        await diag("credit", { reason: "invalid_credit_key" });
        return paymentRequired(env, origin, "Credit Pass key invalid; pay via x402 or buy a Credit Pass at POST /v1/credit-pass", R);
      }
    } else {
      const rec = await loadCreditRecord(env, trimmedKey);
      const now = Date.now();
      const expiresMs = rec?.expiresAt ? new Date(rec.expiresAt).getTime() : 0;
      const notExpired = Boolean(rec && (!rec.expiresAt || expiresMs > now));
      const balance = Number(rec?.credits) || 0;
      if (!notExpired || balance < R.credits) {
        if (!sig2 && !sig1) {
          const reason = !rec
            ? "Credit Pass key not found; pay via x402 or buy a Credit Pass at POST /v1/credit-pass"
            : !notExpired
              ? "Credit Pass expired; pay via x402 or renew at POST /v1/credit-pass"
              : "Insufficient credits (need " + R.credits + ", have " + balance + "); pay via x402 or top up at POST /v1/credit-pass";
          await diag("credit", { reason: !rec || !notExpired ? "invalid_credit_key" : "insufficient_credits" });
          return paymentRequired(env, origin, reason, R);
        }
      } else {
        try {
          R.validate(body, env);
        } catch (e) {
          return J({ error: String(e.message || e), charged: false, creditsDeducted: 0, note: "Invalid input; credits were NOT deducted." }, 400);
        }
        let res;
        try {
          res = await R.run(body, env);
        } catch (e) {
          return J({ error: String(e.message || e), charged: false, creditsDeducted: 0, note: "Computation failed; credits were NOT deducted." }, e instanceof BadInput ? 400 : 500);
        }
        const remaining = balance - R.credits;
        const updated = {
          ...rec,
          credits: remaining,
          totalUsed: (Number(rec.totalUsed) || 0) + R.credits,
          updatedAt: new Date(now).toISOString()
        };
        const remTtl = expiresMs > now ? Math.max(60, Math.floor((expiresMs - now) / 1000)) : CREDIT_PASS_TTL_SEC;
        try {
          await saveCreditRecord(env, trimmedKey, updated, remTtl);
        } catch {
          // Debit could not be persisted: do not return the paid result and do not claim a deduction.
          return J({ error: "Credit Pass debit could not be persisted; please retry or pay via x402", charged: false, creditsDeducted: 0 }, 503, { "Retry-After": "5" });
        }
        await recordPaidCall(env, R, "credit-pass");
        attachRepeatUsage(origin, R, res, body);
        res.billing = {
          paid: true,
          method: "credit-pass",
          creditsCharged: R.credits,
          creditsRemaining: remaining,
          expiresAt: updated.expiresAt
        };
        return J(res, 200, {
          "X-SwapRail-Credits-Charged": String(R.credits),
          "X-SwapRail-Credits-Remaining": String(remaining)
        });
      }
    }
  }

  if (!sig2 && !sig1) return paymentRequired(env, origin, "PAYMENT-SIGNATURE header is required", R);
  let payload;
  try {
    payload = decodePayment(sig2 || sig1);
  } catch {
    await diag("decode", { reason: "malformed_payment_header", raw: sig2 || sig1 });
    return paymentRequired(env, origin, "malformed payment header", R);
  }
  const v = paymentVersion(payload, !!sig2);
  const rq = buildReqs(env, origin, v, R);
  origPayload = payload; diagV = v; diagRq = rq;
  payload = normalizePayment(payload, v, rq);
  if (v === 2) payload = withCanonicalDiscovery(payload, R, () => paymentRequiredV2(env, origin, "", R), withBazaarEcho);
  const ver = await callFacilitator(env, "verify", v, payload, rq);
  const verifiedBy = ver?._facilitator || activeFacilitators(env)[0];
  if (!ver?.isValid) {
    await diag("verify", { fac: ver });
    return paymentRequired(env, origin, "payment invalid: " + (ver?.invalidReason || ver?.error || ver?.errorType || "verification failed"), R);
  }
  try {
    R.validate(body, env);
  } catch (e) {
    await diag("input", { reason: "invalid_input_after_verify", detail: String(e?.message || e) });
    return J({ error: String(e.message || e), charged: false, note: "Invalid input; payment was NOT settled." }, 400);
  }
  let res;
  try {
    res = await R.run(body, env);
  } catch (e) {
    await diag("compute", { reason: e instanceof BadInput ? "invalid_input_after_verify" : "compute_failed", detail: String(e?.message || e) });
    return J({ error: String(e.message || e), charged: false, note: "Computation failed; payment was NOT settled." }, e instanceof BadInput ? 400 : 500);
  }
  if ((R.key === "creditPass" || R.key === "starterPass") && !(await creditStoreWritable(env))) {
    return J({ error: "Credit Pass storage is temporarily unavailable; payment was NOT settled", charged: false }, 503, { "Retry-After": "60" });
  }
  const st = await callFacilitator(env, "settle", v, payload, rq, verifiedBy);
  if (st?._extResponses || st?._tried) console.log(JSON.stringify({ evt: "x402_settle", path: R.path, facilitator: facilitatorName(st._facilitator), success: !!st.success, bazaar: st._extResponses?.bazaar || null, tried: st._tried || null }));
  const sresp = { success: !!st?.success, transaction: st?.transaction || "", network: st?.network || rq.network, payer: st?.payer || ver.payer || "" };
  if (!st?.success) {
    await diag("settle", { fac: st });
    return paymentRequired(env, origin, "settlement failed: " + (st?.errorReason || st?.error || "unknown"), R);
  }
  if (typeof R.afterSettle === "function") {
    let extra;
    try {
      extra = await R.afterSettle(body, env, sresp, res);
    } catch (e) {
      if ((R.key === "creditPass" || R.key === "starterPass")) {
        await recordPaidCall(env, R, "x402");
        const enc0 = b64(sresp);
        return J({ ...res, error: "Payment settled but the Credit Pass key could not be stored: " + String(e.message || e), keyStored: false, billing: { paid: true, method: "x402", priceUsd: R.priceUsd, settlement: sresp }, support: "Keep this settlement transaction hash as proof of purchase." }, 500, { "PAYMENT-RESPONSE": enc0, "X-PAYMENT-RESPONSE": enc0 });
      }
      throw e;
    }
    if (extra && typeof extra === "object") Object.assign(res, extra);
  }
  if (isOwnTestPayer(sresp.payer)) { await bumpStats(env, { ownTestPayments: 1 }, (c) => { c.ownTestPayments = (Number(c.ownTestPayments) || 0) + 1; }); res.ownTest = true; }
  else await recordPaidCall(env, R, "x402");
  attachRepeatUsage(origin, R, res, body);
  res.billing = { paid: true, method: "x402", priceUsd: R.priceUsd, settlement: sresp };
  const enc = b64(sresp);
  return J(res, 200, { "PAYMENT-RESPONSE": enc, "X-PAYMENT-RESPONSE": enc });
}

export function buildWellKnownX402(env, origin) {
  const acceptsV2 = ALL_X402.map((R) => ({ ...buildReqs(env, origin, 2, R), resource: origin + R.path, description: R.descr, mimeType: "application/json" }));
  return {
    version: 1,
    x402Version: 2,
    serviceName: "SwapRail",
    description: "Non-custodial best-price EVM token swaps & x402 DeFi intelligence across 10 chains with live TxGuard pre-sign safety.",
    accepts: acceptsV2,
    payTo: payToOf(env),
    asset: USDC_BASE,
    network: "base",
    networkId: "eip155:8453",
    facilitator: FACILITATOR_PRIMARY, facilitatorFallback: FACILITATOR,
    x402Guide: origin + "/x402",
    pricingCatalog: origin + "/v1/pricing",
    skill: origin + "/skill.md",
    openapi: origin + "/openapi.json",
    mcpServerCard: origin + "/.well-known/mcp/server-card.json",
    canonicalUrl: "https://swaprail.txguard.app",
    agentCard: origin + "/.well-known/agent-card.json",
    securityTxt: "https://swaprail.txguard.app/.well-known/security.txt",
    // v0.5.5: URL strings first (existing clients), then origin-attestation objects (url, accepts, description, metadata)
    // that bazaars such as Ultravioleta DAO read from `resources` to mark self-registered listings origin-attested.
    resources: [...ALL_X402.map((R) => origin + R.path), ...ALL_X402.map((R) => ({ url: origin + R.path, type: "http", description: UV_DESCR[R.path] || R.descr, accepts: [{ scheme: "exact", network: "eip155:8453", asset: USDC_BASE, amount: String(buildReqs(env, origin, 2, R).amount), payTo: payToOf(env), maxTimeoutSeconds: 120, extra: { name: "USD Coin", version: "2" } }], metadata: { category: "defi", provider: "SwapRail", tags: UV_TAGS[R.path] || [] } }))],
    resourceUrls: ALL_X402.map((R) => origin + R.path),
    endpoints: ALL_X402.map((R, i) => ({
      resource: origin + R.path,
      url: origin + R.path,
      method: "POST",
      description: R.descr,
      discovery: pickDiscovery(fullDiscovery(R, paymentRequiredV2(env, origin, "", R))),
      mimeType: "application/json",
      price: R.priceLabel,
      priceUsd: R.priceUsd,
      maxAmountRequired: R.price,
      network: "base",
      accepts: [acceptsV2[i]],
      outputSchema: {
        input: { type: "http", method: "POST", bodyType: "json", bodyFields: compactSchema(R.schema).properties },
        output: R.outputExample
      }
    })),
    instructions: "7 x402 v2 endpoints on Base USDC (verify -> compute -> settle): POST /v1/encode-call ($0.001 / 1 cr), POST /v1/token-price ($0.002 / 2 cr), POST /v1/pro-quote ($0.002 / 2 cr), POST /v1/token-prices ($0.005 / 5 cr), POST /v1/safe-build ($0.005 / 5 cr), POST /v1/starter-pass ($0.10 = 50 credits, x402-fetch v1 compatible), POST /v1/credit-pass ($1.00 = 600 credits, 90-day TTL via X-SwapRail-Key). Free: /v1/quote, /v1/build, /v1/chains, /v1/credit-balance, /mcp, /a2a."
  };
}

export function buildPricingCatalog(env, origin) {
  return {
    service: "SwapRail",
    version: VERSION,
    protocol: "x402",
    x402Version: 2,
    network: "eip155:8453",
    asset: USDC_BASE,
    currency: "USDC",
    payTo: payToOf(env),
    facilitator: FACILITATOR_PRIMARY, facilitatorFallback: FACILITATOR,
    guarantee: "Pay-after-success: payment is verified first, computation runs, and settlement happens only on success.",
    freeEndpoints: [
      { method: "GET/POST", path: "/v1/quote", description: "Best-price swap quote across 10 EVM chains (0.15% on-chain swap fee when executed)" },
      { method: "POST", path: "/v1/build", description: "Unsigned swap calldata + ERC-20 approval (0.15% on-chain swap fee when executed)" },
      { method: "POST", path: "/v1/encode-validate", description: "Validate a single or batch calldata request before paying; returns validity and the exact price, not calldata" },
      { method: "GET", path: "/v1/chains", description: "List all 10 supported EVM chains" },
      { method: "GET", path: "/v1/credit-balance", description: "Check remaining credits & expiry for an X-SwapRail-Key Credit Pass" },
      { method: "POST", path: "/mcp", description: "Streamable HTTP MCP server (11 tools)" },
      { method: "POST", path: "/a2a", description: "A2A JSON-RPC 2.0 + x402 v0.1 endpoint (9 skills)" }
    ],
    paidEndpoints: ALL_X402.map((R) => ({
      method: "POST",
      path: R.path,
      url: origin + R.path,
      priceUsd: R.priceUsd,
      amountAtomic: R.price,
      priceLabel: R.priceLabel,
      ...(R.credits ? { credits: R.credits } : {}),
      ...(R.key === "encodeCall" ? { pricingTiers: [
        { name: "single", minCalls: 1, maxCalls: 1, priceUsd: "0.001", credits: 1 },
        { name: "batch", minCalls: 2, maxCalls: 10, priceUsd: "0.003", credits: 3, exampleBody: { chain: "base", calls: [{ op: "erc20_revoke", token: USDC_BASE, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5" }, { op: "erc20_approve", token: USDC_BASE, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", amount: "1000000" }] } }
      ] } : {}),
      description: R.descr,
      exampleBody: R.example,
      outputExample: R.outputExample
    }))
  };
}

function buildX402Html(env, origin) {
  const rows = ALL_X402.map((R) =>
    "<tr><td><code>POST " + R.path + "</code></td><td><strong>$" + R.priceUsd + " USDC</strong></td><td>" + R.descr + "</td></tr>"
  ).join("");
  const curlEx = [
    "curl -i -X POST " + origin + "/v1/token-price \\",
    "  -H 'content-type: application/json' \\",
    "  -d '{\"chain\":\"base\",\"token\":\"native\"}'"
  ].join("\n");
  const jsEx = [
    "import { wrapFetchWithPayment, x402Client } from '@x402/fetch';",
    "import { ExactEvmScheme } from '@x402/evm/exact/client';",
    "import { privateKeyToAccount } from 'viem/accounts';",
    "",
    "// npm install @x402/fetch @x402/evm @x402/core viem",
    "const wallet = privateKeyToAccount(process.env.EVM_PRIVATE_KEY);",
    "const client = new x402Client().register('eip155:8453', new ExactEvmScheme(wallet));",
    "const fetchPay = wrapFetchWithPayment(fetch, client);",
    "const res = await fetchPay('" + origin + "/v1/safe-build', {",
    "  method: 'POST',",
    "  headers: { 'content-type': 'application/json' },",
    "  body: JSON.stringify({ chain: 'base', tokenIn: 'native', tokenOut: '" + USDC_BASE + "', amountIn: '10000000000000000', sender: wallet.address })",
    "});",
    "console.log(await res.json());"
  ].join("\n");
  return [
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
    "<title>SwapRail x402 API — Micro-Priced Multi-Chain DEX &amp; Safe Swap Endpoints</title>",
    "<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;line-height:1.6;color:#111}code,pre{background:#f4f4f6;padding:.15rem .35rem;border-radius:4px}pre{padding:1rem;overflow-x:auto}table{width:100%;border-collapse:collapse;margin:1rem 0}th,td{border:1px solid #ddd;padding:.6rem;text-align:left}th{background:#fafafa}</style>",
    "</head><body><h1>SwapRail x402 v2 API (v" + VERSION + ")</h1>",
    "<p>Micro-priced Base USDC x402 endpoints for AI agents: multi-chain DEX spot prices, TxGuard-verified swap quotes, and safe unsigned swap calldata across 10 EVM chains. Pay-after-success via the Coinbase CDP facilitator (PayAI fallback).</p>",
    "<table><thead><tr><th>Endpoint</th><th>Price (Base USDC)</th><th>What you get</th></tr></thead><tbody>" + rows + "</tbody></table>",
    "<h2>Payment Details</h2><ul>",
    "<li><strong>Protocol:</strong> x402 v2 (<code>PAYMENT-REQUIRED</code> / <code>PAYMENT-SIGNATURE</code>) &amp; v1 (<code>X-PAYMENT</code>)</li>",
    "<li><strong>Network:</strong> Base (<code>eip155:8453</code>) — USDC <code>" + USDC_BASE + "</code></li>",
    "<li><strong>PayTo:</strong> <code>" + payToOf(env) + "</code></li>",
    "<li><strong>Facilitator:</strong> <code>" + FACILITATOR_PRIMARY + "</code> (Coinbase CDP, primary; PayAI <code>" + FACILITATOR + "</code> fallback)</li>",
    "<li><strong>Discovery:</strong> <a href='/.well-known/x402'>/.well-known/x402</a> | <a href='/v1/pricing'>/v1/pricing</a> | <a href='/openapi.json'>/openapi.json</a> | <a href='/x402?format=json'>JSON catalog</a></li>",
    "</ul><h2>Quickstart (curl)</h2><pre>" + curlEx + "</pre>",
    "<h2>Prepaid Credit Passes ($0.10 = 50 cr Starter / $1.00 = 600 cr, 90-day TTL)</h2><p>Call <code>POST /v1/starter-pass</code> ($0.10 USDC = 50 credits, <code>x402-fetch</code> v1 compatible) or <code>POST /v1/credit-pass</code> ($1.00 USDC = 600 credits) via x402 to receive a <code>srk_...</code> key, then send <code>X-SwapRail-Key: srk_...</code> or <code>Authorization: Bearer srk_...</code> on all 5 micro-endpoints (1-5 credits/call). Check balance via <code>GET /v1/credit-balance</code>.</p>",
    "<h2>Agent Skills &amp; Framework Adapters</h2><p>Install via <code>npx skills add idioma/swaprail</code> or drop in <code>adapters/agentkit-swaprail-provider.ts</code> (Coinbase AgentKit) and <code>adapters/vercel-ai-swaprail.ts</code> (Vercel AI SDK).</p>",
    "<h2>Quickstart (JavaScript / @x402/fetch)</h2><pre>" + jsEx + "</pre>",
    "</body></html>"
  ].join("");
}

export function listChains(env) {
  return {
    chains: Object.entries(CHAIN_META).map(([name, meta]) => ({ name, chainId: meta.chainId, nativeSymbol: meta.nativeSymbol, usdc: meta.usdc })),
    feeBps: Number(env.FEE_BPS),
    custody: "none",
    engine: "KyberSwap aggregator",
    engines: { kyberswap: Object.keys(CHAINS).filter((c) => !LIFI_CHAINS.has(c)), fallback: [...LIFI_CHAINS] },
    engineNote: "scroll and zksync are routed via the SushiSwap aggregator, with LI.FI as secondary fallback (KyberSwap has no deployment there); no SwapRail fee on those two chains.",
    x402: { enabled: true, version: 2, network: "eip155:8453", asset: USDC_BASE, discovery: "/.well-known/x402" }
  };
}

export function buildOpenApi(origin) {
  const xpay = (amount) => ({ protocols: [{ x402: {} }], price: { mode: "fixed", currency: "USD", amount }, network: "eip155:8453", asset: USDC_BASE });
  return {
    openapi: "3.1.0",
    info: {
      title: "SwapRail API",
      version: VERSION,
      description: "Non-custodial best-price token swaps and x402 v2 DeFi intelligence across 10 EVM chains for AI agents and people. Powered by KyberSwap aggregator + live TxGuard pre-sign safety.",
      contact: { name: "SwapRail", email: "9yzaksc2@mail.grokbot.com", url: "https://swaprail.txguard.app" },
      license: { name: "MIT", url: "https://github.com/idioma/swaprail/blob/main/LICENSE" }
    },
    servers: [{ url: origin, description: "Production Cloudflare Worker" }],
    paths: {
      "/health": { get: { operationId: "health", summary: "Service health check", responses: { "200": { description: "OK" } } } },
      "/v1/info": { get: { operationId: "info", summary: "Service metadata, supported chains, fee, x402, and discovery links", responses: { "200": { description: "Service info" } } } },
      "/v1/encode-validate": { post: { operationId: "validateEncoding", summary: "Free validation of a single or batch calldata request before payment", requestBody: { required: true, content: { "application/json": { schema: X402_RES.encodeCall.schema, example: X402_RES.encodeCall.example } } }, responses: { "200": { description: "Valid input and exact price; no calldata returned" }, "400": { description: "Invalid input" } } } },
      "/v1/chains": { get: { operationId: "chains", summary: "List supported EVM chains with chain IDs and native symbols", responses: { "200": { description: "Chain list" } } } },
      "/v1/pricing": { get: { operationId: "pricing", summary: "Free & x402 paid endpoint pricing catalog", responses: { "200": { description: "Pricing catalog" } } } },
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
      "/v1/encode-call": {
        post: {
          operationId: "encodeCall",
          summary: "Deterministic <50ms EVM ABI calldata encoder for DeFi operations ($0.001 USDC via x402)",
          description: ENCODE_BATCH_EXAMPLE_NOTE,
          "x-payment-info": xpay("0.001000"),
          requestBody: { required: true, content: { "application/json": { schema: X402_RES.encodeCall.schema, example: X402_RES.encodeCall.example } } },
          responses: { "200": { description: "Encoded unsigned calldata + selector + safety hint" }, "402": { description: "x402 Payment Required ($0.001 USDC on Base)" } }
        }
      },
      "/v1/token-prices": {
        post: {
          operationId: "tokenPrices",
          summary: "Batch live USD + DEX spot prices & 24h change for up to 20 ERC-20 tokens ($0.005 USDC via x402)",
          "x-payment-info": xpay("0.005000"),
          requestBody: { required: true, content: { "application/json": { schema: X402_RES.tokenPrices.schema, example: X402_RES.tokenPrices.example } } },
          responses: { "200": { description: "Batch token prices and liquidity status" }, "402": { description: "x402 Payment Required ($0.005 USDC on Base)" } }
        }
      },
      "/a2a": {
        post: {
          operationId: "a2aJsonRpc",
          summary: "A2A JSON-RPC 2.0 + Google A2A x402 Extension v0.1 endpoint (8 skills)",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["jsonrpc", "method"], properties: { jsonrpc: { type: "string", const: "2.0" }, id: {}, method: { type: "string" }, params: { type: "object" } } } } } },
          responses: { "200": { description: "A2A Task JSON-RPC response" } }
        }
      },
      "/docs": { get: { operationId: "docs", summary: "Interactive HTML API, x402, MCP & A2A documentation", responses: { "200": { description: "HTML docs" } } } },
      "/v1/token-price": {
        post: {
          operationId: "tokenPrice",
          summary: "Multi-chain live DEX spot price, DeFiLlama USD value, and liquidity/impact check ($0.002 USDC via x402)",
          "x-payment-info": xpay("0.002000"),
          requestBody: { required: true, content: { "application/json": { schema: X402_RES.tokenPrice.schema, example: X402_RES.tokenPrice.example } } },
          responses: { "200": { description: "Live token price and liquidity/impact report" }, "402": { description: "x402 Payment Required ($0.002 USDC on Base)" } }
        }
      },
      "/v1/pro-quote": {
        post: {
          operationId: "proQuote",
          summary: "Best-route swap quote + automatic live TxGuard safety verdict + gas & slippage guidance ($0.002 USDC via x402)",
          "x-payment-info": xpay("0.002000"),
          requestBody: { required: true, content: { "application/json": { schema: X402_RES.proQuote.schema, example: X402_RES.proQuote.example } } },
          responses: { "200": { description: "Pro swap quote with live TxGuard verdict and slippage guidance" }, "402": { description: "x402 Payment Required ($0.002 USDC on Base)" } }
        }
      },
      "/v1/starter-pass": {
        post: {
          operationId: "starterPass",
          summary: "Purchase or top up a Starter Credit Pass ($0.10 USDC = 50 credits, 90-day TTL; x402-fetch v1 compatible)",
          "x-payment-info": xpay("0.100000"),
          requestBody: { required: false, content: { "application/json": { schema: X402_RES.starterPass.schema, example: X402_RES.starterPass.example } } },
          responses: { "200": { description: "Issued or topped-up srk_... Starter Credit Pass key and balance" }, "402": { description: "x402 Payment Required ($0.10 USDC on Base)" } }
        }
      },
      "/v1/credit-pass": {
        post: {
          operationId: "creditPass",
          summary: "Purchase or top up a prepaid Credit Pass ($1.00 USDC = 600 credits, 90-day TTL)",
          "x-payment-info": xpay("1.000000"),
          requestBody: { required: false, content: { "application/json": { schema: X402_RES.creditPass.schema, example: X402_RES.creditPass.example } } },
          responses: { "200": { description: "Issued or topped-up srk_... Credit Pass key and balance" }, "402": { description: "x402 Payment Required ($1.00 USDC on Base)" } }
        }
      },
      "/v1/credit-balance": {
        get: {
          operationId: "creditBalance",
          summary: "Check remaining credits and expiry for an X-SwapRail-Key Credit Pass",
          parameters: [{ name: "X-SwapRail-Key", in: "header", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Credit Pass balance and per-endpoint credit costs" }, "401": { description: "Missing or malformed key" }, "404": { description: "Key not found or expired" } }
        }
      },
      "/v1/safe-build": {
        post: {
          operationId: "safeBuild",
          summary: "Unsigned swap calldata + live TxGuard pre-sign simulation & honeypot check; omits unsignedTx on BLOCK ($0.005 USDC via x402)",
          "x-payment-info": xpay("0.005000"),
          requestBody: { required: true, content: { "application/json": { schema: X402_RES.safeBuild.schema, example: X402_RES.safeBuild.example } } },
          responses: { "200": { description: "Verified unsigned swap transaction (or safe omission if BLOCK)" }, "402": { description: "x402 Payment Required ($0.005 USDC on Base)" } }
        }
      },
      "/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "Streamable HTTP MCP endpoint (JSON-RPC 2.0)",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["jsonrpc", "method"], properties: { jsonrpc: { type: "string", const: "2.0" }, id: {}, method: { type: "string" }, params: { type: "object" } } } } } },
          responses: { "200": { description: "JSON-RPC response" }, "202": { description: "Notification accepted" } }
        }
      }
    }
  };
}

export function buildApisJson(origin) {
  return {
    name: "SwapRail",
    description: "Non-custodial best-price EVM token swaps and micro-priced x402 v2 DeFi endpoints across 10 chains for AI agents. MCP + REST + x402, no API key.",
    image: origin + "/logo-400.png",
    url: origin + "/apis.json",
    created: "2026-12-16",
    modified: "2026-12-26",
    specificationVersion: "0.18",
    tags: ["defi", "dex", "swap", "evm", "base", "x402", "mcp", "ai-agents", "non-custodial", "kyberswap"],
    apis: [
      {
        name: "SwapRail DEX Aggregator & x402 API",
        description: "Quote and build unsigned best-price EVM token swap transactions across 10 chains, plus 7 x402 v2 endpoints (/v1/encode-call, /v1/token-price, /v1/token-prices, /v1/pro-quote, /v1/safe-build, /v1/starter-pass $0.10 50-credit pass, /v1/credit-pass $1.00 600-credit pass) and A2A v0.1 with live TxGuard safety checks.",
        humanURL: origin,
        baseURL: origin,
        version: VERSION,
        tags: ["defi", "swap", "x402", "mcp", "evm"],
        properties: [
          { type: "Documentation", url: origin + "/docs" },
          { type: "OpenAPI", url: origin + "/openapi.json" },
          { type: "A2AEndpoint", url: origin + "/a2a" },
          { type: "Pricing", url: origin + "/.well-known/x402.json" },
          { type: "MCP", url: origin + "/mcp" },
          { type: "MCPServerCard", url: origin + "/.well-known/mcp/server-card.json" },
          { type: "A2AAgentCard", url: origin + "/.well-known/agent-card.json" },
          { type: "LLMsTxt", url: origin + "/llms.txt" },
          { type: "Skill", url: origin + "/skill.md" },
          { type: "X-x402Guide", url: origin + "/x402" },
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
    description: "List all 10 supported EVM chains (chainId, native symbol, canonical USDC), service fee bps, and x402 discovery.",
    inputSchema: { type: "object", properties: {} }
  },
  {
    name: "swap_encode_validate",
    description: "Free: validate a single encoding request or a batch of up to 10 calls before paying. Returns validity, exact price and a ready-to-use paid request; does not return calldata.",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        op: { type: "string", enum: ENCODE_CALLS_SCHEMA.items.properties.op.enum },
        token: { type: "string" },
        spender: { type: "string" },
        recipient: { type: "string" },
        operator: { type: "string" },
        amount: { type: "string" },
        expiration: { type: "string" },
        approved: { type: "boolean" },
        signature: { type: "string" },
        args: { type: "array" },
        to: { type: "string" },
        value: { type: "string" },
        calls: ENCODE_CALLS_SCHEMA
      },
      anyOf: [{ required: ["op"] }, { required: ["calls"] }]
    }
  },
  {
    name: "swap_encode_call",
    description: "Paid x402 ($0.001 USDC on Base): Deterministic <50ms EVM ABI calldata encoder for erc20_approve, erc20_revoke, erc20_transfer, weth_wrap, weth_unwrap, permit2_approve, erc721_setApprovalForAll, or custom signature + args. Or pass calls to encode 2-10 operations in one payment for $0.003 USDC. Validate for free first with swap_encode_validate. Pass x402_payment (or omit for x402 requirements).",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        op: { type: "string", enum: ENCODE_CALLS_SCHEMA.items.properties.op.enum },
        token: { type: "string", description: "target token/contract 0x address" },
        spender: { type: "string", description: "spender/operator 0x address" },
        recipient: { type: "string", description: "recipient 0x address (for erc20_transfer)" },
        amount: { type: "string", description: "amount in base units or 'max'" },
        expiration: { type: "string", description: "unix timestamp or 'max' (for permit2_approve)" },
        approved: { type: "boolean", description: "true/false (for erc721_setApprovalForAll)" },
        signature: { type: "string", description: "custom Solidity function signature e.g. transfer(address,uint256)" },
        args: { type: "array", description: "typed arguments for custom signature" },
        to: { type: "string", description: "target contract 0x address for custom call" },
        value: { type: "string", description: "optional native wei value for custom call" },
        calls: ENCODE_CALLS_SCHEMA,
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($0.001 USDC on Base)" }
      },
      anyOf: [{ required: ["op"] }, { required: ["calls"] }]
    }
  },
  {
    name: "swap_token_prices",
    description: "Paid x402 ($0.005 USDC on Base): Batch live USD + DEX spot prices & 24h change for up to 20 ERC-20 tokens across 10 EVM chains in one fast parallel call. Pass x402_payment (or omit for x402 requirements).",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        tokens: { type: "array", description: "1-20 tokens: 0x addresses, 'native', 'chain:0x...', or { chain, token }" },
        includeDex: { type: "boolean", default: true, description: "include parallel KyberSwap DEX spot price & liquidity" },
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($0.005 USDC on Base)" }
      },
      required: ["tokens"]
    }
  },
  {
    name: "swap_token_price",
    description: "Paid x402 ($0.002 USDC on Base): Multi-chain live DEX spot price, DeFiLlama USD value, and liquidity/price-impact check across 10 EVM chains. Pass x402_payment (or omit to receive x402 payment requirements).",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        token: { type: "string", description: "token 0x address or 'native'" },
        amount: { type: "string", description: "optional amount in base units" },
        quoteToken: { type: "string", description: "optional quote token 0x address" },
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($0.002 USDC on Base)" }
      },
      required: ["token"]
    }
  },
  {
    name: "swap_pro_quote",
    description: "Paid x402 ($0.002 USDC on Base): Best-route swap quote + automatic live TxGuard token safety verdict + gas USD estimate & slippage guidance in one call. Pass x402_payment (or omit to receive x402 payment requirements).",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        tokenIn: { type: "string", description: "token 0x address or 'native'" },
        tokenOut: { type: "string", description: "token 0x address or 'native'" },
        amountIn: { type: "string", description: "amount in base units (wei)" },
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($0.002 USDC on Base)" }
      },
      required: ["tokenIn", "tokenOut", "amountIn"]
    }
  },
  {
    name: "swap_safe_build",
    description: "Paid x402 ($0.005 USDC on Base): Build unsigned swap calldata (0.15% fee) + live TxGuard pre-sign tx simulation & honeypot check; automatically omits unsignedTx if BLOCK. Pass x402_payment (or omit to receive x402 payment requirements).",
    inputSchema: {
      type: "object",
      properties: {
        chain: { type: "string", default: "base", enum: Object.keys(CHAINS) },
        tokenIn: { type: "string" },
        tokenOut: { type: "string" },
        amountIn: { type: "string" },
        sender: { type: "string", description: "wallet 0x address that will sign" },
        recipient: { type: "string", description: "optional recipient 0x address" },
        slippageBps: { type: "number", default: 50, description: "slippage tolerance in bps (1-2000)" },
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($0.005 USDC on Base)" }
      },
      required: ["tokenIn", "tokenOut", "amountIn", "sender"]
    }
  },
  {
    name: "swap_credit_pass",
    description: "Paid x402 ($1.00 USDC on Base): Purchase or top up a SwapRail Credit Pass (600 credits, 90-day TTL) returning an X-SwapRail-Key (srk_...) usable across all 5 micro-endpoints without per-call signing.",
    inputSchema: {
      type: "object",
      properties: {
        existingKey: { type: "string", description: "optional srk_... key to top up" },
        x402_payment: { description: "Base64/JSON string or PaymentPayload object for x402 ($1.00 USDC on Base)" }
      }
    }
  },
  {
    name: "swap_credit_balance",
    description: "Check remaining credits and expiration for a SwapRail Credit Pass key (srk_...).",
    inputSchema: {
      type: "object",
      properties: {
        apiKey: { type: "string", description: "Your srk_... Credit Pass key" }
      },
      required: ["apiKey"]
    }
  }
];

async function mcpPaidCall(env, origin, args, R, ok, req, meta = null) {
  const sig = payStr(args?.x402_payment ?? meta?.["x402/payment"]);
  const creditKey = extractCreditKey(req, args);
  const resp = await handlePaid(env, origin, args || {}, sig, null, R, creditKey, req);
  const data = await resp.json();
  const settlement = resp.headers.get("payment-response");
  const metadata = resp.status === 402 && data.paymentRequired
    ? { "x402/payment-required": data.paymentRequired }
    : settlement ? { "x402/payment-response": JSON.parse(Buffer.from(settlement, "base64").toString("utf8")) } : null;
  return ok({
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
    isError: resp.status !== 200,
    ...(metadata ? { _meta: metadata } : {})
  });
}

async function mcp(env, req, origin) {
  const m = await req.json().catch(() => null);
  if (!m) return J({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }, 400);
  const ok = (result) => J({ jsonrpc: "2.0", id: m.id, result });
  if (m.method === "initialize") return ok({ protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "swaprail", title: "SwapRail", version: VERSION } });
  if (m.method && m.method.startsWith("notifications/")) return new Response(null, { status: 202, headers: CORS_HEADERS });
  if (m.method === "ping") return ok({});
  if (m.method === "tools/list") return ok({ tools: TOOLS });
  if (m.method === "tools/call") {
    try {
      const name = m.params?.name;
      const args = m.params?.arguments || {};
      if (name === "swap_encode_validate") {
        const data = validateEncodingPreview(args, origin);
        return ok({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data, isError: !data.valid });
      }
      if (name === "swap_encode_call") return await mcpPaidCall(env, origin, args, X402_RES.encodeCall, ok, req, m.params?._meta);
      if (name === "swap_token_prices") return await mcpPaidCall(env, origin, args, X402_RES.tokenPrices, ok, req, m.params?._meta);
      if (name === "swap_token_price") return await mcpPaidCall(env, origin, args, X402_RES.tokenPrice, ok, req, m.params?._meta);
      if (name === "swap_pro_quote") return await mcpPaidCall(env, origin, args, X402_RES.proQuote, ok, req, m.params?._meta);
      if (name === "swap_safe_build") return await mcpPaidCall(env, origin, args, X402_RES.safeBuild, ok, req, m.params?._meta);
      if (name === "swap_credit_pass") return await mcpPaidCall(env, origin, args, X402_RES.creditPass, ok, req, m.params?._meta);
      if (name === "swap_credit_balance") {
        const key = extractCreditKey(req, args);
        const r = await handleCreditBalance(env, new Request(origin + "/v1/credit-balance", { headers: key ? { "x-swaprail-key": key } : {} }), new URL(origin + "/v1/credit-balance"));
        const data = await r.json();
        return ok({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data, isError: r.status !== 200 });
      }
      let res;
      if (name === "swap_quote") res = await quote(env, args, origin);
      else if (name === "swap_build") res = await build(env, args, origin);
      else if (name === "swap_chains") res = listChains(env);
      else return J({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "unknown tool: " + name } });
      if (name === "swap_quote" || name === "swap_build") await recordFreeCheck(env, req, name === "swap_quote" ? "quote" : "build");
      return ok({ content: [{ type: "text", text: JSON.stringify(res, null, 2) }], structuredContent: res });
    } catch (e) {
      return ok({ content: [{ type: "text", text: "Error: " + (e.message || e) }], isError: true });
    }
  }
  return J({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "method not found" } });
}

async function readBodyOrQuery(req, url) {
  if (req.method === "POST") {
    const text = await req.text();
    if (!text.trim()) return {};
    try { return JSON.parse(text); } catch { throw new BadInput("invalid JSON body"); }
  }
  return Object.fromEntries(url.searchParams);
}

// ---------- MCP discovery over GET (v0.5.3): link checkers and registries that probe GET /mcp get 200 JSON ----------
export function buildMcpDiscovery(origin) {
  return {
    service: "SwapRail",
    version: VERSION,
    transport: "streamable-http",
    endpoint: origin + "/mcp",
    protocol: "MCP JSON-RPC 2.0 (Streamable HTTP)",
    usage: "POST JSON-RPC 2.0 requests (initialize, tools/list, tools/call) to this endpoint with Content-Type: application/json",
    toolsCount: TOOLS.length,
    tools: TOOLS.map((t) => t.name),
    serverCard: origin + "/.well-known/mcp/server-card.json",
    x402: {
      version: 2,
      network: "eip155:8453",
      discovery: origin + "/.well-known/x402",
      pricing: origin + "/v1/pricing",
      guide: origin + "/x402",
      starterPass: { endpoint: origin + "/v1/starter-pass", header: "X-SwapRail-Key", credits: 50, priceUsd: "0.10" },
      creditPass: { endpoint: origin + "/v1/credit-pass", header: "X-SwapRail-Key", credits: 600, priceUsd: "1.00" }
    },
    a2a: origin + "/a2a",
    docs: origin + "/docs",
    repository: "https://github.com/idioma/swaprail"
  };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = url.origin;
    const verification = domainVerification(req); if (verification) return verification;
    if (req.method === "OPTIONS") return J({});
    const crawler = crawlerDocument(req, CORS_HEADERS); if (crawler) return crawler;
    try {
      if (url.pathname === "/mcp" && req.method === "POST") return await mcp(env, req, origin);
      if ((url.pathname === "/mcp" || url.pathname === "/mcp/") && (req.method === "GET" || req.method === "HEAD")) {
        return J(buildMcpDiscovery(origin));
      }
      if (url.pathname === "/v1/quote") {
        const out = await quote(env, await readBodyOrQuery(req, url), origin);
        await recordFreeCheck(env, req, "quote");
        return J(out);
      }
      if (url.pathname === "/v1/build") {
        const out = await build(env, await readBodyOrQuery(req, url), origin);
        await recordFreeCheck(env, req, "build");
        return J(out);
      }
      if (url.pathname === "/v1/encode-validate") {
        if (req.method !== "POST") return J({ error: "use POST with an encoding request" }, 405);
        const out = validateEncodingPreview(await readBodyOrQuery(req, url), origin);
        return J(out, out.valid ? 200 : 400);
      }
      if (url.pathname === "/v1/chains") return J(listChains(env));
      if (url.pathname === "/v1/pricing") return J(buildPricingCatalog(env, origin));
      if (url.pathname === "/v1/credit-balance") return await handleCreditBalance(env, req, url);
      if ((url.pathname === "/a2a" || url.pathname === "/a2a/") && (req.method === "GET" || req.method === "HEAD")) {
        return J(buildA2aDiscovery(origin));
      }
      if ((url.pathname === "/a2a" || url.pathname === "/a2a/") && req.method === "POST") {
        return await handleA2a(req, env, origin, { J, X402_RES, handlePaid: (...a) => handlePaid(a[0], a[1], a[2], a[3], a[4], a[5], a[6], req), quote, build, listChains });
      }
      if (url.pathname === "/docs") {
        return H(buildDocsHtml(env, origin, ALL_X402, payToOf(env)));
      }
      if (url.pathname === "/.well-known/agent-card.json" || url.pathname === "/.well-known/agent.json") {
        return J(buildAgentCard(origin));
      }
      const paidByPath = {
        "/v1/encode-call": X402_RES.encodeCall,
        "/v1/token-price": X402_RES.tokenPrice,
        "/v1/token-prices": X402_RES.tokenPrices,
        "/v1/pro-quote": X402_RES.proQuote,
        "/v1/safe-build": X402_RES.safeBuild,
        "/v1/credit-pass": X402_RES.creditPass,
        "/v1/starter-pass": X402_RES.starterPass
      };
      if (paidByPath[url.pathname]) {
        const R = paidByPath[url.pathname];
        const sig2 = req.headers.get("payment-signature");
        const sig1 = req.headers.get("x-payment");
        const creditKey = extractCreditKey(req);
        if (!sig2 && !sig1 && !(creditKey && R.credits > 0)) {
          if (R.key === "encodeCall") {
            let preview;
            try { preview = await readBodyOrQuery(req, url); } catch { preview = null; }
            if (preview && typeof preview === "object" && !Array.isArray(preview) && Object.prototype.hasOwnProperty.call(preview, "calls")) {
              try { validateEncoding(preview); }
              catch (e) { return J({ error: String(e.message || e), charged: false }, 400); }
              return paymentRequired(env, origin, "PAYMENT-SIGNATURE header is required", { ...R, ...encodingPrice(preview) });
            }
          }
          return paymentRequired(env, origin, "PAYMENT-SIGNATURE header is required", R);
        }
        const body = await readBodyOrQuery(req, url);
        if ((R.key === "creditPass" || R.key === "starterPass") && creditKey && !body.existingKey && !body.apiKey) {
          body.existingKey = creditKey;
        }
        return await handlePaid(env, origin, body, sig2, sig1, R, creditKey, req);
      }
      if (url.pathname === "/.well-known/x402" || url.pathname === "/.well-known/x402.json") {
        return J(buildWellKnownX402(env, origin));
      }
      if (url.pathname === "/x402") {
        const accept = (req.headers.get("accept") || "").toLowerCase();
        const wantJson = url.searchParams.get("format") === "json" || (accept.includes("application/json") && !accept.includes("text/html"));
        if (wantJson) return J(buildPricingCatalog(env, origin));
        return H(buildX402Html(env, origin));
      }
      if (url.pathname === "/health") return J({ ok: true, version: VERSION, facilitators: facilitatorInfo(env) });
      if (url.pathname === "/stats") return await handleStats(env, origin);
      if (url.pathname === "/v1/info") return J({
        name: "SwapRail", version: VERSION, chains: Object.keys(CHAINS),
        feeBps: Number(env.FEE_BPS), feeReceiver: env.FEE_RECEIVER,
        payTo: payToOf(env),
        engine: "KyberSwap aggregator", custody: "none",
        docs: origin + "/docs",
        mcp: origin + "/mcp",
        a2a: origin + "/a2a",
        openapi: origin + "/openapi.json",
        apisJson: origin + "/apis.json",
        llmsTxt: origin + "/llms.txt",
        skillMd: origin + "/skill.md",
        agentCard: origin + "/.well-known/agent-card.json",
        mcpServerCard: origin + "/.well-known/mcp/server-card.json",
        x402: {
          version: 2,
          network: "eip155:8453",
          asset: USDC_BASE,
          payTo: payToOf(env),
          facilitator: FACILITATOR_PRIMARY, facilitatorFallback: FACILITATOR,
          discovery: origin + "/.well-known/x402",
          guide: origin + "/x402",
          pricing: origin + "/v1/pricing",
          endpoints: ALL_X402.map((R) => ({ path: R.path, priceUsd: R.priceUsd }))
        },
        txguard: { url: TXGUARD_BASE, verdict: TXGUARD_BASE + "/v1/verdict", tokenCheck: TXGUARD_BASE + "/v1/token-check", docs: TXGUARD_BASE + "/llms.txt" }
      });
      if (url.pathname === "/openapi.json") return J(buildOpenApi(origin));
      if (url.pathname === "/apis.json" || url.pathname === "/.well-known/apis.json") return J(buildApisJson(origin));

    } catch (e) {
      return J({ error: String(e.message || e) }, 400);
    }
    return env.ASSETS.fetch(req);
  }
};
