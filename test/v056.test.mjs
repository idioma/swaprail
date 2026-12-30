import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const ORIGIN = "https://swaprail.aiutino-sfida.workers.dev";
const ENV = { PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60", FEE_RECEIVER: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };

test("v0.5.6 /v1/starter-pass returns valid 402 at 0.10 USDC (<= x402-fetch v1 default maxValue) on GET and POST", async () => {
  for (const method of ["GET", "POST"]) {
    const req = new Request(ORIGIN + "/v1/starter-pass", {
      method,
      headers: method === "POST" ? { "content-type": "application/json" } : {},
      body: method === "POST" ? "{}" : undefined,
    });
    const res = await worker.fetch(req, ENV);
    assert.equal(res.status, 402);
    const hdr = res.headers.get("payment-required");
    assert.ok(hdr && hdr.length < 3500);
    const pr2 = JSON.parse(Buffer.from(hdr, "base64").toString("utf8"));
    assert.equal(pr2.x402Version, 2);
    assert.equal(pr2.accepts[0].amount, "100000");
    assert.ok(BigInt(pr2.accepts[0].amount) <= 100000n);
    assert.equal(pr2.resource.url, ORIGIN + "/v1/starter-pass");
  }
});

test("v0.5.6 /v1/credit-pass 402 includes x402FetchV1Hint pointing to maxValue override and /v1/starter-pass", async () => {
  const res = await worker.fetch(new Request(ORIGIN + "/v1/credit-pass", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), ENV);
  assert.equal(res.status, 402);
  const body = await res.json();
  assert.match(body.x402FetchV1Hint, /BigInt\(1_000_000\)/);
  assert.match(body.x402FetchV1Hint, /\/v1\/starter-pass/);
});

test("v0.5.6 /.well-known/x402 exposes 7 URLs and 7 origin-attestation objects including /v1/starter-pass", async () => {
  const wk = await (await worker.fetch(new Request(ORIGIN + "/.well-known/x402"), ENV)).json();
  const urls = wk.resources.filter((x) => typeof x === "string");
  const objs = wk.resources.filter((x) => x && typeof x === "object");
  assert.equal(urls.length, 7);
  assert.equal(objs.length, 7);
  const sp = objs.find((o) => o.url.endsWith("/v1/starter-pass"));
  assert.ok(sp);
  assert.equal(sp.accepts[0].amount, "100000");
});

test("v0.5.6 /v1/starter-pass issues 50 credits with mocked facilitator", async () => {
  const kvMap = new Map();
  const mockKv = {
    async get(k, type) { const v = kvMap.get(k); if (v === undefined) return null; return type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { kvMap.set(k, v); },
    async delete(k) { kvMap.delete(k); },
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.endsWith("/verify")) return new Response(JSON.stringify({ isValid: true, payer: "0x1111111111111111111111111111111111111111" }), { status: 200 });
    if (u.endsWith("/settle")) return new Response(JSON.stringify({ success: true, transaction: "0xdef456", network: "eip155:8453", payer: "0x1111111111111111111111111111111111111111" }), { status: 200 });
    return origFetch(url, opts);
  };
  try {
    const env = { ...ENV, SWAPRAIL_KV: mockKv };
    const fakePay = Buffer.from(JSON.stringify({ x402Version: 2, payload: { authorization: {} } })).toString("base64");
    const r = await worker.fetch(new Request(ORIGIN + "/v1/starter-pass", { method: "POST", headers: { "content-type": "application/json", "payment-signature": fakePay }, body: "{}" }), env);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.credits, 50);
    assert.equal(j.creditsAdded, 50);
    assert.ok(j.apiKey.startsWith("srk_"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("openapi.json includes /v1/starter-pass (7 paid routes)", async () => {
  const r = await worker.fetch(new Request("https://swaprail.aiutino-sfida.workers.dev/openapi.json"), {});
  assert.equal(r.status, 200);
  const spec = await r.json();
  assert.ok(spec.paths["/v1/starter-pass"]?.post, "missing /v1/starter-pass in openapi.json");
  assert.equal(spec.paths["/v1/starter-pass"].post["x-payment-info"]?.price?.amount, "0.100000");
  const paidCount = Object.values(spec.paths).filter((p) => p?.post?.["x-payment-info"]).length;
  assert.equal(paidCount, 7);
});
