// v0.5.4: SwapRail counters, per-IP de-dup and Credit Pass records move to D1 because the account-wide KV daily
// write quota (1,000/day, free plan, KV error 10048) froze /stats at 2026-12-26T22:22Z.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const MOCK_SIG = Buffer.from(JSON.stringify({ x402Version: 2, scheme: "exact", network: "eip155:8453", payload: { signature: "0xdeadbeef" } })).toString("base64");
const QUOTA_ERR = "KV put() limit exceeded for the day. [code: 10048]";

function makeD1({ failWrites = false } = {}) {
  const counters = new Map(); const docs = new Map();
  const exec = (sql, args) => {
    if (/^CREATE TABLE/.test(sql)) return { results: [] };
    if (failWrites && /^INSERT/.test(sql)) throw new Error("D1 write failed");
    if (sql.startsWith("INSERT INTO counters")) { counters.set(args[0], (counters.get(args[0]) || 0) + args[1]); return { results: [] }; }
    if (sql.startsWith("SELECT k, v FROM counters")) return { results: [...counters].map(([k, v]) => ({ k, v })) };
    if (sql.startsWith("SELECT v, exp FROM docs")) { const r = docs.get(args[0]); return { first: r ? { ...r } : null }; }
    if (sql.startsWith("INSERT INTO docs")) { docs.set(args[0], { v: args[1], exp: args[2] }); return { results: [] }; }
    throw new Error("unsupported sql " + sql);
  };
  return {
    counters, docs,
    prepare(sql) { const st = { sql, args: [], bind(...a) { st.args = a; return st; }, async run() { return exec(sql, st.args); }, async all() { return exec(sql, st.args); }, async first() { return exec(sql, st.args).first ?? null; } }; return st; },
    async batch(sts) { if (failWrites && sts.some((s) => !/^CREATE/.test(s.sql))) throw new Error("D1 write failed"); return sts.map((st) => exec(st.sql, st.args)); },
  };
}
function makeKv({ failWrites = true, initial = {} } = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    async get(k, type) { const v = store.get(k); if (v === undefined) return null; return type === "json" ? JSON.parse(v) : v; },
    async put(k, v) { if (failWrites) throw new Error(QUOTA_ERR); store.set(k, typeof v === "string" ? v : JSON.stringify(v)); },
  };
}
function mockFacilitator({ settleSuccess = true } = {}) {
  const calls = { settle: 0 };
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("/verify")) return Response.json({ isValid: true, payer: "0x000000000000000000000000000000000000dEaD" });
    if (u.includes("/settle")) { calls.settle++; return Response.json(settleSuccess ? { success: true, transaction: "0xabc", network: "eip155:8453", payer: "0x000000000000000000000000000000000000dEaD" } : { success: false, errorReason: "insufficient_funds" }); }
    if (u.includes("aggregator-api.kyberswap.com") && u.includes("/api/v1/routes")) {
      return Response.json({ code: 0, data: { routerAddress: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", routeSummary: { tokenIn: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE", tokenOut: USDC_BASE, amountIn: "1000000000000000", amountOut: "3400000", amountInUsd: "3.41", amountOutUsd: "3.40", gasUsd: "0.02" } } });
    }
    // any other upstream call (RPC, DEX): minimal benign JSON
    return Response.json({});
  };
  return calls;
}
const stats = async (env) => (await worker.fetch(new Request("https://swaprail.test/stats"), env)).json();
const quote = (env, ip) => worker.fetch(new Request("https://swaprail.test/v1/quote?chain=base&tokenIn=native&tokenOut=" + USDC_BASE + "&amountIn=1000000000000000", { headers: { "cf-connecting-ip": ip } }), env);
const buy = (env) => worker.fetch(new Request("https://swaprail.test/v1/credit-pass", { method: "POST", headers: { "content-type": "application/json", "payment-signature": MOCK_SIG }, body: "{}" }), env);
const enc = (env, headers) => worker.fetch(new Request("https://swaprail.test/v1/encode-call", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ chain: "base", op: "erc20_approve", token: USDC_BASE, spender: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", amount: "1000" }) }), env);

test("v0.5.4: free counters increment on D1 even when every KV write fails, de-duplicated per IP/minute", async () => {
  const orig = globalThis.fetch;
  mockFacilitator();
  try {
    const kv = makeKv({ failWrites: true, initial: { "stats:counters:v1": JSON.stringify({ freeQuotes: 2, updatedAt: "2026-12-26T22:22:03.451Z" }) } });
    const env = { SWAPRAIL_KV: kv, SWAPRAIL_DB: makeD1(), PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
    const r1 = await quote(env, "203.0.113.21");
    assert.equal(r1.status, 200, await r1.clone().text());
    assert.equal((await quote(env, "203.0.113.21")).status, 200);
    assert.equal((await quote(env, "203.0.113.22")).status, 200);
    const s = await stats(env);
    assert.equal(s.storage, "D1+SWAPRAIL_KV");
    assert.equal(s.freeChecks.quote, 4, JSON.stringify(s)); // 2 KV baseline + 2 distinct IPs
    assert.ok(Date.parse(s.updatedAt) > Date.parse("2026-12-27T00:00:00Z"), "updatedAt moves: " + s.updatedAt);
  } finally { globalThis.fetch = orig; }
});

test("v0.5.4: Credit Pass purchase, balance and credit debit work on D1 while KV writes fail", async () => {
  const orig = globalThis.fetch;
  try {
    mockFacilitator();
    const env = { SWAPRAIL_KV: makeKv({ failWrites: true }), SWAPRAIL_DB: makeD1(), PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
    const b = await buy(env);
    assert.equal(b.status, 200, await b.clone().text());
    const key = (await b.json()).apiKey;
    assert.match(key, /^srk_/);
    const bal = await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", { headers: { "X-SwapRail-Key": key } }), env);
    assert.equal(bal.status, 200);
    assert.equal((await bal.json()).credits, 600);
    const e = await enc(env, { "X-SwapRail-Key": key });
    assert.equal(e.status, 200, await e.clone().text());
    const ej = await e.json();
    assert.equal(ej.billing.method, "credit-pass");
    assert.equal(ej.billing.creditsRemaining, 599);
    const s = await stats(env);
    assert.equal(s.paidCalls.creditPassPurchases, 1);
    assert.equal(s.paidCalls.creditPassCharged, 1);
    assert.deepEqual(s.byEndpoint["/v1/encode-call"], { x402: 0, creditPass: 1 });
  } finally { globalThis.fetch = orig; }
});

test("v0.5.4: legacy Credit Pass keys stored only in KV are still honoured", async () => {
  const orig = globalThis.fetch;
  try {
    mockFacilitator();
    const key = "srk_" + "a".repeat(32);
    const rec = { credits: 10, totalPurchased: 600, totalUsed: 590, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 86400000).toISOString() };
    const env = { SWAPRAIL_KV: makeKv({ failWrites: true, initial: { ["credit:" + key]: JSON.stringify(rec) } }), SWAPRAIL_DB: makeD1(), PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
    const e = await enc(env, { "X-SwapRail-Key": key });
    assert.equal(e.status, 200, await e.clone().text());
    assert.equal((await e.json()).billing.creditsRemaining, 9);
    // debit persisted to D1
    const bal = await (await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", { headers: { "X-SwapRail-Key": key } }), env)).json();
    assert.equal(bal.credits, 9);
  } finally { globalThis.fetch = orig; }
});

test("v0.5.4: Credit Pass purchase is refused with 503 and NOT settled when no store accepts writes", async () => {
  const orig = globalThis.fetch;
  try {
    const calls = mockFacilitator();
    const env = { SWAPRAIL_KV: makeKv({ failWrites: true }), SWAPRAIL_DB: makeD1({ failWrites: true }), PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
    const b = await buy(env);
    assert.equal(b.status, 503, await b.clone().text());
    assert.equal((await b.json()).charged, false);
    assert.equal(calls.settle, 0);
  } finally { globalThis.fetch = orig; }
});

test("v0.5.4: without D1 and with KV quota exhausted, free endpoints still answer 200 and /stats still responds", async () => {
  const orig = globalThis.fetch;
  mockFacilitator();
  try {
    const env = { SWAPRAIL_KV: makeKv({ failWrites: true }), PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
    const r = await quote(env, "203.0.113.31");
    assert.equal(r.status, 200, await r.clone().text());
    const s = await stats(env);
    assert.equal(s.storage, "SWAPRAIL_KV");
  } finally { globalThis.fetch = orig; }
});
