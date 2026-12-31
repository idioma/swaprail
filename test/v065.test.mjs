import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { handlePaid, X402_RES } from "../src/index.js";
import { runWorkflow, loadSdk, checkPayment, guardCalls, SAMPLE, SWAPRAIL, TXGUARD, PAY_TO, USDC } from "../examples/mcp-encode-and-guard.mjs";

const ORIGIN = SWAPRAIL;
const PAYER = "0x1111111111111111111111111111111111111111";
const CDP = "https://api.cdp.coinbase.com/platform/v2/x402";
const kp = await webcrypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
const pkcs8 = new Uint8Array(await webcrypto.subtle.exportKey("pkcs8", kp.privateKey));
const ENV = { PAY_TO, FEE_RECEIVER: PAY_TO, CDP_ENABLED: "1", CDP_API_KEY_ID: "fake-id", CDP_API_KEY_SECRET: Buffer.from(pkcs8.slice(16)).toString("base64"), FACILITATORS: CDP };
const SINGLE = { chain: "base", op: "erc20_revoke", token: USDC, spender: PAYER };
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64");

function mock(guardVerdict = "ALLOW") {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith(CDP + "/")) {
      const body = JSON.parse(init.body);
      const op = u.split("/").pop();
      calls.push({ op, body });
      const expected = body.paymentRequirements.amount;
      if (body.paymentPayload.payload.authorization.value !== expected)
        return json({ isValid: false, invalidReason: "invalid_exact_evm_payload_authorization_value" });
      return op === "verify" ? json({ isValid: true, payer: PAYER }) : json({ success: true, transaction: "0x" + "ab".repeat(32), network: "eip155:8453", payer: PAYER });
    }
    if (u === TXGUARD + "/mcp") {
      const req = new Request(url, init);
      const m = await req.json();
      if (m.method === "initialize") return json({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "txguard-mock", version: "1" } } });
      if (m.id === undefined) return new Response(null, { status: 202 });
      if (m.method === "tools/call") {
        assert.equal(m.params.name, "tx_verdict");
        calls.push({ op: "guard", body: m.params.arguments });
        const d = { verdict: guardVerdict, reasonCodes: [] };
        return json({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(d) }], structuredContent: d } });
      }
    }
    if (u.startsWith(ORIGIN + "/")) return worker.fetch(new Request(url, init), ENV);
    throw new Error("Unexpected fetch: " + u);
  };
  return calls;
}
async function post(path, body, headers = {}) {
  return worker.fetch(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ENV);
}
const challenge = r => JSON.parse(Buffer.from(r.headers.get("payment-required"), "base64").toString());
function payment(pr, value = pr.accepts[0].amount) {
  return { x402Version: 2, resource: pr.resource, accepted: pr.accepts[0], payload: { signature: "0x" + "11".repeat(65), authorization: { from: PAYER, to: PAY_TO, value, validAfter: "0", validBefore: "9999999999", nonce: "0x" + "22".repeat(32) } } };
}
async function mcp(name, args) {
  const r = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  return (await r.json()).result;
}

test("free validation reports the exact price without returning calldata", async () => {
  const calls = mock();
  for (const [body, price] of [[SINGLE, "1000"], [SAMPLE, "3000"], [{ chain: "base", calls: [SINGLE] }, "1000"]]) {
    const r = await post("/v1/encode-validate", { ...body, x402_payment: "secret-payment" });
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.valid, true);
    assert.equal(d.upgrade.amountAtomic, price);
    assert.deepEqual(d.upgrade.body, body);
    assert.equal("data" in d, false);
    assert.equal(d.charged, false);
    const c = await post("/v1/encode-call", body);
    assert.equal(c.status, 402);
    assert.equal(challenge(c).accepts[0].amount, price);
    assert.ok(c.headers.get("payment-required").length < 3500);
  }
  assert.equal(calls.length, 0);
});

test("single encoding remains compatible and adds a TxGuard preflight request", async () => {
  const calls = mock();
  const pr = challenge(await post("/v1/encode-call", SINGLE));
  const r = await post("/v1/encode-call", SINGLE, { "payment-signature": b64(payment(pr)) });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.kind, "encode-call");
  assert.equal(d.selector, "0x095ea7b3");
  assert.equal(d.preflight.url, TXGUARD + "/v1/verdict");
  assert.equal(d.preflight.body.data, d.data);
  assert.equal(calls.filter(c => c.op === "settle").length, 1);
});

test("batch encodes up to ten ordered calls across chains with one bundle payment", async () => {
  const calls = mock();
  const body = { chain: "base", calls: Array.from({ length: 10 }, (_, i) => i === 9
    ? { op: "weth_wrap", chain: "arbitrum", amount: "100" }
    : { op: "erc20_revoke", token: USDC, spender: PAYER }) };
  const pr = challenge(await post("/v1/encode-call", body));
  const r = await post("/v1/encode-call", body, { "payment-signature": b64(payment(pr)) });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.kind, "encode-call-batch");
  assert.equal(d.count, 10);
  assert.deepEqual(d.results.map(x => x.index), [0,1,2,3,4,5,6,7,8,9]);
  assert.equal(d.results[9].chainId, 42161);
  assert.equal(d.results[9].unsignedTx.value, "0x64");
  assert.equal(d.billing.priceUsd, "0.003");
  assert.equal(calls.filter(c => c.op === "settle").length, 1);
  assert.equal(calls.find(c => c.op === "settle").body.paymentRequirements.amount, "3000");
});

test("underpaid bundle is not settled", async () => {
  const calls = mock();
  const single = challenge(await post("/v1/encode-call", SINGLE));
  const r = await post("/v1/encode-call", SAMPLE, { "payment-signature": b64(payment(single)) });
  assert.equal(r.status, 402);
  assert.equal(challenge(r).accepts[0].amount, "3000");
  assert.equal(calls.filter(c => c.op === "settle").length, 0);
});

test("invalid batches are rejected without settlement", async () => {
  const calls = mock();
  const pr = challenge(await post("/v1/encode-call", SINGLE));
  const bad = [
    { calls: [] }, { calls: "x" }, { calls: null },
    { calls: Array(11).fill(SINGLE) },
    { calls: [SINGLE, { op: "erc20_transfer", token: USDC }] },
    { calls: [{ calls: [SINGLE] }] },
    { ...SINGLE, calls: [SINGLE] },
    { calls: [SINGLE, { ...SINGLE, chain: "unknown" }] }
  ];
  for (const body of bad) {
    const free = await post("/v1/encode-validate", body);
    assert.equal(free.status, 400);
    const r = await post("/v1/encode-call", body, { "payment-signature": b64(payment(pr)) });
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal(calls.filter(c => c.op === "settle").length, 0);
});

test("MCP exposes the same validation and bundle pricing", async () => {
  const calls = mock();
  const v = await mcp("swap_encode_validate", SAMPLE);
  assert.equal(v.isError, false);
  assert.equal(v.structuredContent.count, 2);
  const c = await mcp("swap_encode_call", SAMPLE);
  assert.equal(c.structuredContent.accepts[0].maxAmountRequired, "3000");
  assert.equal(c.structuredContent.paymentRequired.accepts[0].amount, "3000");
  assert.equal(c._meta["x402/payment-required"].accepts[0].amount, "3000");
  const paid = await mcp("swap_encode_call", { ...SAMPLE, x402_payment: payment(c.structuredContent.paymentRequired) });
  assert.equal(paid.isError, false);
  assert.equal(paid.structuredContent.count, 2);
  assert.equal(calls.filter(x => x.op === "settle").length, 1);
  const direct = await handlePaid(ENV, ORIGIN, SAMPLE, null, null, X402_RES.encodeCall);
  assert.equal(challenge(direct).accepts[0].amount, "3000");
});

test("discovery documents the bundle and free validator", async () => {
  mock();
  const pricing = await (await worker.fetch(new Request(ORIGIN + "/v1/pricing"), ENV)).json();
  const e = pricing.paidEndpoints.find(x => x.path === "/v1/encode-call");
  assert.equal(e.pricingTiers[1].priceUsd, "0.003");
  assert.ok(pricing.freeEndpoints.some(x => x.path === "/v1/encode-validate"));
  const oa = await (await worker.fetch(new Request(ORIGIN + "/openapi.json"), ENV)).json();
  assert.ok(oa.paths["/v1/encode-validate"].post);
  const r = await post("/v1/encode-call", SINGLE);
  const pr = challenge(r);
  assert.ok(pr.extensions.bazaar.schema.properties.input.properties.body);
  const wk = await (await worker.fetch(new Request(ORIGIN + "/.well-known/x402"), ENV)).json();
  const disc = wk.endpoints.find(x => x.url === ORIGIN + "/v1/encode-call").discovery;
  assert.ok(disc.extensions.bazaar.schema.properties.input.properties.body.properties.calls);
});

test("free client checks pin payment requirements and fail closed on unsafe verdicts", async () => {
  mock();
  const pr = challenge(await post("/v1/encode-call", SAMPLE));
  assert.doesNotThrow(() => checkPayment(pr, SAMPLE));
  for (const change of [{ payTo: PAYER }, { amount: "1" }, { network: "eip155:1" }, { asset: PAYER }]) {
    const bad = structuredClone(pr);
    Object.assign(bad.accepts[0], change);
    assert.throws(() => checkPayment(bad, SAMPLE));
  }
  const call = { chain: "base", chainId: 8453, to: USDC, data: "0x", value: "0" };
  for (const verdict of ["WARN", "BLOCK", "unexpected"]) {
    const out = await guardCalls({ callTool: async () => ({ structuredContent: { verdict } }) }, [call], PAYER);
    assert.equal(out[0].unsignedTx, null);
  }
  const failed = await guardCalls({ callTool: async () => { throw new Error("offline"); } }, [call], PAYER);
  assert.equal(failed[0].verdict, "BLOCK");
  assert.equal(failed[0].unsignedTx, null);
});

let sdk = null;
try { sdk = await loadSdk(); } catch (e) { if (e.code !== "ERR_MODULE_NOT_FOUND") throw e; }

test("official MCP client runs a free dry run and a mocked paid guarded workflow", { skip: sdk ? false : "optional MCP client libraries are not installed" }, async () => {
  const calls = mock();
  let signed = 0;
  const signer = {
    address: PAYER,
    async createPaymentPayload(pr) { signed++; return payment(pr); }
  };
  const dry = await runWorkflow({ sdk, request: SAMPLE, signer });
  assert.equal(dry.paid, false);
  assert.equal(signed, 0);
  assert.equal(dry.paymentRequirements.amount, "3000");
  const out = await runWorkflow({ sdk, request: SAMPLE, pay: true, signer });
  assert.equal(out.paid, true);
  assert.equal(signed, 1);
  assert.equal(out.checks.length, 2);
  assert.ok(out.checks.every(c => c.verdict === "ALLOW" && c.unsignedTx));
  assert.equal(calls.filter(c => c.op === "settle").length, 1);
});
