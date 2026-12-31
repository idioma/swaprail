#!/usr/bin/env node
// Official MCP SDK client: validate for free -> encode with SwapRail -> check with txguard.app.
// Install: npm install --no-save --no-package-lock @modelcontextprotocol/sdk @x402/core @x402/evm viem
//
// node examples/mcp-encode-and-guard.mjs                  # free dry run against the live services
// WALLET=0x... node examples/mcp-encode-and-guard.mjs --check-sample
//                                                          # also run a free TxGuard check
// REQUEST='{"chain":"base","op":"..."}' ...                # use your own request
// EVM_PRIVATE_KEY=0x... node examples/mcp-encode-and-guard.mjs --pay
// Never broadcasts a transaction and never retries a signed payment.

import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { encodeRequest, encodingPrice } from "../src/encode-bundle.js";

export const SWAPRAIL = "https://swaprail.txguard.app";
export const TXGUARD = "https://txguard.app";
export const PAY_TO = "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60";
export const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const SAMPLE = {
  chain: "base",
  calls: [
    { op: "erc20_revoke", token: USDC, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5" },
    { op: "erc20_approve", token: USDC, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", amount: "1000000" }
  ]
};

async function load(name) {
  return import(name);
}

export async function loadSdk() {
  const [client, transport] = await Promise.all([
    load("@modelcontextprotocol/sdk/client/index.js"),
    load("@modelcontextprotocol/sdk/client/streamableHttp.js")
  ]);
  return { Client: client.Client, Transport: transport.StreamableHTTPClientTransport, load };
}

const same = (a, b) => String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();

export function checkPayment(challenge, request) {
  const requirements = challenge?.accepts;
  if (challenge?.x402Version !== 2 || !Array.isArray(requirements) || requirements.length !== 1)
    throw new Error("Unexpected payment challenge; nothing was signed.");
  if (challenge.resource?.url !== SWAPRAIL + "/v1/encode-call")
    throw new Error("Unexpected payment resource; nothing was signed.");
  const r = requirements[0];
  const expected = encodingPrice(request).price;
  if (r.scheme !== "exact" || r.network !== "eip155:8453" || !same(r.asset, USDC) || !same(r.payTo, PAY_TO) || r.amount !== expected)
    throw new Error("Payment requirements differ from the pinned network, asset, recipient or price; nothing was signed.");
  if (r.extra?.name !== "USD Coin" || r.extra?.version !== "2")
    throw new Error("Unexpected token signing domain; nothing was signed.");
  return r;
}

function content(result) {
  if (result?.structuredContent) return result.structuredContent;
  const text = result?.content?.find(c => c.type === "text")?.text;
  try { return JSON.parse(text); } catch { return { error: text || "Empty MCP response" }; }
}

export function verifyEncoded(request, encoded) {
  if (encoded?.billing?.paid !== true || encoded?.billing?.settlement?.success !== true)
    throw new Error("Encoding response has no successful settlement. Do not retry automatically.");
  const expected = encodeRequest(request);
  const actualCalls = encoded.kind === "encode-call-batch" ? encoded.results : [encoded];
  const expectedCalls = expected.kind === "encode-call-batch" ? expected.results : [expected];
  if (!Array.isArray(actualCalls) || actualCalls.length !== expectedCalls.length)
    throw new Error("Encoded call count differs from the request. Do not sign.");
  for (let i = 0; i < actualCalls.length; i++) {
    const a = actualCalls[i], e = expectedCalls[i];
    if (a.chain !== e.chain || a.chainId !== e.chainId || !same(a.to, e.to) || !same(a.data, e.data) || String(a.value) !== String(e.value))
      throw new Error("Encoded call " + i + " differs from the requested operation. Do not sign.");
  }
  return expectedCalls;
}

export async function guardCalls(guard, calls, wallet) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet || "")) throw new Error("WALLET must be the address that would sign.");
  const checked = [];
  for (const c of calls) {
    if (!c.to) {
      checked.push({ chain: c.chain, verdict: "BLOCK", reason: "No target contract.", unsignedTx: null });
      continue;
    }
    const value = "0x" + BigInt(c.value).toString(16);
    let v;
    try {
      const r = await guard.callTool({ name: "tx_verdict", arguments: { chain: c.chain, from: wallet, to: c.to, data: c.data, value } });
      v = content(r);
      if (r.isError) v = { verdict: "BLOCK", error: v.error || "TxGuard error" };
    } catch (e) {
      v = { verdict: "BLOCK", error: String(e.message || e) };
    }
    const verdict = ["ALLOW", "WARN", "BLOCK"].includes(v.verdict) ? v.verdict : "BLOCK";
    checked.push({
      chain: c.chain,
      summary: c.decodedSummary,
      verdict,
      reasonCodes: v.reasonCodes || [],
      ...(v.error ? { error: v.error } : {}),
      unsignedTx: verdict === "ALLOW" ? { chainId: c.chainId, from: wallet, to: c.to, data: c.data, value } : null
    });
  }
  return checked;
}

export async function runWorkflow({ sdk, request = SAMPLE, pay = false, signer = null, wallet = signer?.address, checkSample = false, fetchImpl = fetch }) {
  const clients = [];
  // Both hosted servers are request/response only; skip the optional standalone SSE stream.
  const transportFetch = (url, init) => {
    if ((init?.method || "GET").toUpperCase() === "GET") return Promise.resolve(new Response(null, { status: 405 }));
    const target = new URL(typeof url === "string" || url instanceof URL ? url : url.url);
    if (![SWAPRAIL + "/mcp", TXGUARD + "/mcp"].includes(target.href)) throw new Error("Unexpected MCP endpoint.");
    return fetchImpl(url, { ...init, redirect: "error" });
  };
  async function connect(url, name) {
    const c = new sdk.Client({ name, version: "1.0.0" });
    clients.push(c);
    await c.connect(new sdk.Transport(new URL(url), { fetch: transportFetch }));
    return c;
  }
  try {
    const expected = encodingPrice(request);
    const swap = await connect(SWAPRAIL + "/mcp", "swaprail-encode-and-guard");
    const { tools } = await swap.listTools();
    for (const name of ["swap_encode_validate", "swap_encode_call"])
      if (!tools.some(t => t.name === name)) throw new Error("Missing MCP tool: " + name);

    const validationResult = await swap.callTool({ name: "swap_encode_validate", arguments: request });
    const validation = content(validationResult);
    if (validationResult.isError || validation.valid !== true)
      throw new Error("Invalid request; nothing was paid: " + (validation.error || "unknown error"));
    if (validation.upgrade?.amountAtomic !== expected.price)
      throw new Error("Unexpected quoted price; nothing was paid.");

    const first = await swap.callTool({ name: "swap_encode_call", arguments: request });
    const legacy = content(first);
    const challenge = first._meta?.["x402/payment-required"] || legacy.paymentRequired || legacy;
    if (!first.isError) throw new Error("Expected an unpaid payment challenge.");
    const requirements = checkPayment(challenge, request);

    if (!pay) {
      const out = { mode: "dry-run", paid: false, count: validation.count, priceUsd: expected.priceUsd, paymentRequirements: {
        network: requirements.network, asset: requirements.asset, amount: requirements.amount, payTo: requirements.payTo
      }};
      if (checkSample) {
        const guard = await connect(TXGUARD + "/mcp", "swaprail-encode-and-guard");
        out.sampleChecks = await guardCalls(guard, (Array.isArray(request.calls) ? encodeRequest(request).results : [encodeRequest(request)]), wallet);
      }
      return out;
    }
    if (!signer) throw new Error("A signer is required for paid mode.");
    if (!/^0x[0-9a-fA-F]{40}$/.test(wallet || "")) throw new Error("WALLET must be the address that would sign.");

    // Connect to the safety service before spending anything.
    const guard = await connect(TXGUARD + "/mcp", "swaprail-encode-and-guard");
    const signing = signer.createPaymentPayload
      ? signer.createPaymentPayload.bind(signer)
      : async (ch) => {
          const { x402Client } = await sdk.load("@x402/core/client");
          const { registerExactEvmScheme } = await sdk.load("@x402/evm/exact/client");
          const client = new x402Client();
          registerExactEvmScheme(client, { signer });
          return client.createPaymentPayload(ch);
        };
    const payment = await signing(challenge);
    const paidResult = await swap.callTool({ name: "swap_encode_call", arguments: request, _meta: { "x402/payment": payment } });
    const encoded = content(paidResult);
    if (paidResult.isError) throw new Error("Paid encoding failed; do not retry automatically: " + (encoded.error || "unknown error"));
    const calls = verifyEncoded(request, encoded);
    return { mode: "paid", paid: true, settlement: encoded.billing.settlement, checks: await guardCalls(guard, calls, wallet) };
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    for (const a of args) if (!["--pay", "--check-sample"].includes(a)) throw new Error("Unknown argument: " + a);
    const request = process.env.REQUEST ? JSON.parse(process.env.REQUEST) : SAMPLE;
    const sdk = await loadSdk();
    const pay = args.includes("--pay");
    let signer = null;
    if (pay) {
      if (!process.env.EVM_PRIVATE_KEY) throw new Error("Set EVM_PRIVATE_KEY for --pay.");
      const { privateKeyToAccount } = await sdk.load("viem/accounts");
      const key = process.env.EVM_PRIVATE_KEY;
      signer = privateKeyToAccount(key.startsWith("0x") ? key : "0x" + key);
    }
    const out = await runWorkflow({ sdk, request, pay, signer, wallet: process.env.WALLET || signer?.address, checkSample: args.includes("--check-sample") });
    console.log(JSON.stringify(out, null, 2));
  } catch (e) {
    console.error(e.message || e);
    process.exitCode = 1;
  }
}
