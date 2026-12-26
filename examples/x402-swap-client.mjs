#!/usr/bin/env node
/**
 * SwapRail v0.4.0 x402 v2 Client Example (Node.js 20+)
 *
 * Usage:
 *   node examples/x402-swap-client.mjs --dry-run          # Verify live 402 challenges (0 USDC spent)
 *   EVM_PRIVATE_KEY=0x... node examples/x402-swap-client.mjs  # Execute live paid x402 calls
 */
const BASE_URL = process.env.SWAPRAIL_URL || "https://swaprail.aiutino-sfida.workers.dev";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const DRY_RUN = process.argv.includes("--dry-run");

const PAID_ENDPOINTS = [
  { path: "/v1/encode-call", body: { chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5" } },
  { path: "/v1/token-price", body: { chain: "base", token: "native" } },
  { path: "/v1/token-prices", body: { chain: "base", tokens: ["native", USDC_BASE] } },
  { path: "/v1/pro-quote", body: { chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "10000000000000000" } },
  { path: "/v1/safe-build", body: { chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "10000000000000000", sender: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" } },
];

async function runDryRun() {
  console.log("SwapRail dry-run check against:", BASE_URL);
  const health = await fetch(BASE_URL + "/health").then((r) => r.json());
  console.log("Health:", health);

  for (const ep of PAID_ENDPOINTS) {
    const res = await fetch(BASE_URL + ep.path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ep.body),
    });
    if (res.status !== 402) throw new Error(ep.path + " expected HTTP 402, got " + res.status);
    const hdr = res.headers.get("payment-required");
    if (!hdr) throw new Error(ep.path + " missing PAYMENT-REQUIRED header");
    const pr = JSON.parse(Buffer.from(hdr, "base64").toString("utf8"));
    const amt = pr.accepts?.[0]?.amount;
    console.log("  402 OK:", ep.path, "| amount:", amt, "atomic USDC | header:", hdr.length, "B");
  }

  // Also verify A2A free skill
  const a2a = await fetch(BASE_URL + "/a2a", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "message/send",
      params: { message: { kind: "message", role: "user", messageId: "dry1", parts: [{ kind: "data", data: { skill: "swap_chains" } }] } },
    }),
  }).then((r) => r.json());
  console.log("  A2A OK: state =", a2a?.result?.status?.state);
  console.log("Dry-run passed! All 5 x402 endpoints and A2A verified (0 USDC spent).");
}

async function runPaid() {
  const pk = process.env.EVM_PRIVATE_KEY;
  if (!pk) {
    console.error("Set EVM_PRIVATE_KEY=0x... for live paid mode, or pass --dry-run.");
    process.exit(1);
  }
  const { wrapFetchWithPayment } = await import("@x402/fetch");
  const { x402Client } = await import("@x402/core/client");
  const { registerExactEvmScheme } = await import("@x402/evm/exact/client");
  const { privateKeyToAccount } = await import("viem/accounts");

  const signer = privateKeyToAccount(pk.startsWith("0x") ? pk : "0x" + pk);
  const client = new x402Client();
  registerExactEvmScheme(client, { signer });
  const fetchWithPay = wrapFetchWithPayment(fetch, client);

  const r = await fetchWithPay(BASE_URL + "/v1/encode-call", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(PAID_ENDPOINTS[0].body),
  });
  console.log("Paid /v1/encode-call status:", r.status);
  console.log(await r.json());
}

(DRY_RUN ? runDryRun() : runPaid()).catch((e) => {
  console.error("ERROR:", e.message || e);
  process.exit(1);
});
