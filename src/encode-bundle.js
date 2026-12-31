import { MAX_ENCODE_BATCH } from "./encode-schema.js";
import { encodeCall, validateEncodeCallInput, ENCODE_OPS } from "./abi.js";

function isBatch(p) {
  return !!p && typeof p === "object" && !Array.isArray(p) && Object.prototype.hasOwnProperty.call(p, "calls");
}

function itemsOf(p) {
  if (p.op !== undefined || p.signature !== undefined) throw new Error("use either calls or a single op/signature, not both");
  if (!Array.isArray(p.calls) || p.calls.length < 1 || p.calls.length > MAX_ENCODE_BATCH) throw new Error("calls must be an array of 1 to " + MAX_ENCODE_BATCH + " encoding requests");
  if (JSON.stringify(p.calls).length > 32768) throw new Error("calls exceeds 32768 characters");
  return p.calls.map((c, i) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) throw new Error("calls[" + i + "] must be an object");
    if (Object.prototype.hasOwnProperty.call(c, "calls")) throw new Error("calls[" + i + "]: nested batches are not supported");
    return { ...c, chain: c.chain || p.chain || "base" };
  });
}

export function isEncodeBundle(p) {
  return isBatch(p) && Array.isArray(p.calls) && p.calls.length >= 2 && p.calls.length <= MAX_ENCODE_BATCH;
}

export function validateEncoding(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("request body must be a JSON object");
  if (!isBatch(p)) return validateEncodeCallInput(p);
  return itemsOf(p).map((c, i) => {
    try { return validateEncodeCallInput(c); }
    catch (e) { throw new Error("calls[" + i + "]: " + (e.message || e)); }
  });
}

function withTransaction(r) {
  const value = "0x" + BigInt(r.value).toString(16);
  const unsignedTx = r.to ? { chainId: r.chainId, to: r.to, data: r.data, value } : null;
  return { ...r, unsignedTx, preflight: unsignedTx ? { method: "POST", url: "https://txguard.app/v1/verdict", body: { chain: r.chain, to: r.to, data: r.data, value }, note: "Add from (your wallet address) to run the free pre-sign check." } : null };
}

export function encodeRequest(p) {
  validateEncoding(p);
  if (!isBatch(p)) return withTransaction(encodeCall(p));
  const results = itemsOf(p).map((c, i) => ({ index: i, ...withTransaction(encodeCall(c)) }));
  return {
    kind: "encode-call-batch",
    count: results.length,
    results,
    warningCount: results.filter(r => r.safetyHint?.level === "WARN").length,
    note: "Unsigned calls in the requested order. They are separate transactions unless your wallet combines them.",
    timestamp: new Date().toISOString()
  };
}

export function encodingPrice(p) {
  return isEncodeBundle(p)
    ? { price: "3000", credits: 3, priceUsd: "0.003", priceLabel: "$0.003 USDC on Base" }
    : { price: "1000", credits: 1, priceUsd: "0.001", priceLabel: "$0.001 USDC on Base" };
}

export function validateEncodingPreview(p, origin) {
  try {
    const v = validateEncoding(p);
    const ops = Array.isArray(v) ? v : [v];
    const price = encodingPrice(p);
    const body = {};
    for (const [k, value] of Object.entries(p)) {
      if (!["x402_payment", "apiKey", "swaprail_key", "credit_key"].includes(k)) body[k] = value;
    }
    return {
      valid: true,
      charged: false,
      count: ops.length,
      operations: ops,
      upgrade: {
        endpoint: "POST /v1/encode-call",
        url: origin + "/v1/encode-call",
        method: "POST",
        mcpTool: "swap_encode_call",
        network: "eip155:8453",
        amountAtomic: price.price,
        priceUsd: price.priceUsd,
        credits: price.credits,
        paymentHeader: "PAYMENT-SIGNATURE",
        creditHeader: "X-SwapRail-Key",
        body,
        bundles: { single: { calls: 1, priceUsd: "0.001", credits: 1 }, batch: { minCalls: 2, maxCalls: 10, priceUsd: "0.003", credits: 3 } },
        starterPass: { url: origin + "/v1/starter-pass", priceUsd: "0.10", credits: 50 }
      },
      note: "Input validation only. No calldata was returned and no payment was taken."
    };
  } catch (e) {
    return { valid: false, charged: false, error: String(e.message || e), supportedOperations: ENCODE_OPS, note: "Fix the input before paying. No payment was taken." };
  }
}
