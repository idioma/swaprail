import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker, { NATIVE, USDC_BASE, DEFAULT_PAY_TO, FACILITATOR } from "../src/index.js";

const SENDER = "0x1111111111111111111111111111111111111111";
const ROUTER = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";
const ORIGIN = "https://swaprail.txguard.app";
const MOCK_SIG = Buffer.from(JSON.stringify({ x402Version: 2, scheme: "exact", network: "eip155:8453", payload: { signature: "0xdeadbeef" } })).toString("base64");
const SWAP = { chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000000000000000000" };
const ENC = { chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: SENDER };
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });

function makeMockFetch({ ksRouteFail = false, llamaFail = false, verifyValid = true, settleSuccess = true, onSettle } = {}) {
  return async (url, init) => {
    const u = String(url);
    if (u.startsWith(FACILITATOR + "/verify")) {
      return new Response(JSON.stringify(verifyValid ? { isValid: true, payer: SENDER } : { isValid: false, invalidReason: "bad_sig" }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.startsWith(FACILITATOR + "/settle")) {
      if (onSettle) onSettle();
      return new Response(JSON.stringify(settleSuccess ? { success: true, transaction: "0xabc123", network: "eip155:8453", payer: SENDER } : { success: false, errorReason: "insufficient_funds" }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.includes("aggregator-api.kyberswap.com") && u.includes("/api/v1/routes")) {
      if (ksRouteFail) return new Response(JSON.stringify({ code: 1, message: "no route" }), { status: 400 });
      return new Response(JSON.stringify({
        code: 0,
        data: {
          routerAddress: ROUTER,
          routeSummary: {
            tokenIn: NATIVE,
            tokenOut: USDC_BASE,
            amountIn: "1000000000000000000",
            amountOut: "3400000000",
            amountInUsd: "3410.00",
            amountOutUsd: "3400.00",
            gasUsd: "0.02"
          }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.includes("aggregator-api.kyberswap.com") && u.includes("/api/v1/route/build")) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          routerAddress: ROUTER,
          data: "0xdeadbeef",
          amountIn: "1000000000000000000",
          amountOut: "3400000000",
          amountOutUsd: "3400.00"
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.includes("coins.llama.fi/percentage/")) {
      if (llamaFail) return new Response("err", { status: 503 });
      const rawKeys = decodeURIComponent(u.split("/percentage/")[1]).split(",");
      const coins = {};
      for (const k of rawKeys) coins[k] = 2.35;
      return new Response(JSON.stringify({ coins }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (u.includes("coins.llama.fi/prices/current/")) {
      if (llamaFail) return new Response("err", { status: 503 });
      const rawKeys = decodeURIComponent(u.split("/prices/current/")[1]).split(",");
      const coins = {};
      for (const k of rawKeys) {
        const isUsdc = k.toLowerCase().includes(USDC_BASE.toLowerCase());
        coins[k] = isUsdc
          ? { price: 1.0, symbol: "USDC", decimals: 6, confidence: 0.99, timestamp: 1766700000 }
          : { price: 3405.5, symbol: "WETH", decimals: 18, confidence: 0.99, timestamp: 1766700000 };
      }
      return new Response(JSON.stringify({ coins }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("unexpected fetch: " + u);
  };
}


function setup(tx = "ALLOW", token = "ALLOW") {
  const kv = new Map();
  return {
    FEE_BPS: "15", FEE_RECEIVER: DEFAULT_PAY_TO, PAY_TO: DEFAULT_PAY_TO, CLIENT_ID: "swaprail",
    SWAPRAIL_KV: {
      async get(k, type) { if (!kv.has(k)) return null; return type === "json" ? JSON.parse(kv.get(k)) : kv.get(k); },
      async put(k, v) { kv.set(k, String(v)); },
      async delete(k) { kv.delete(k); }
    },
    TXGUARD: {
      fetch: async u => {
        const verdict = String(u).includes("/v1/token-check") ? token : tx;
        return verdict === null ? new Response("unavailable", { status: 503 }) : Response.json({ verdict, riskScore: verdict === "BLOCK" ? 90 : 1, reasons: [] });
      }
    }
  };
}
async function post(env, path, body, headers = { "payment-signature": MOCK_SIG }) {
  const r = await worker.fetch(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), env);
  return { status: r.status, data: await r.json() };
}
function checkHint(r) {
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const h = r.data.repeatUsage;
  assert.equal(h.starterPass.url, ORIGIN + "/v1/starter-pass");
  assert.equal(h.starterPass.credits, 50);
  assert.equal(h.creditPass.url, ORIGIN + "/v1/credit-pass");
  assert.equal(h.creditPass.credits, 600);
  assert.deepEqual(h.batch.map(b => b.url).sort(), [ORIGIN + "/v1/encode-call", ORIGIN + "/v1/token-prices"]);
}

test("all SwapRail paid results give one repeat-use pointer via x402 and credits", async () => {
  globalThis.fetch = makeMockFetch();
  const env = setup();
  const calls = [
    ["/v1/encode-call", ENC],
    ["/v1/token-price", { chain: "base", token: USDC_BASE }],
    ["/v1/token-prices", { chain: "base", tokens: ["native", USDC_BASE] }],
    ["/v1/pro-quote", SWAP],
    ["/v1/safe-build", { ...SWAP, sender: SENDER }]
  ];
  for (const [p, b] of calls) {
    const unpaid = await post(env, p, b, {});
    assert.equal(unpaid.status, 402);
    assert.equal(unpaid.data.repeatUsage, undefined);
    checkHint(await post(env, p, b));
  }
  const pass = await post(env, "/v1/starter-pass", {});
  assert.equal(pass.status, 200, JSON.stringify(pass.data));
  assert.equal(pass.data.repeatUsage, undefined);
  const key = JSON.stringify(pass.data).match(/srk_[0-9a-f]{32}/)[0];
  const credit = await post(env, "/v1/encode-call", ENC, { "x-swaprail-key": key });
  checkHint(credit);
  assert.equal(credit.data.billing.method, "credit-pass");

  globalThis.fetch = makeMockFetch({ settleSuccess: false });
  const failed = await post(env, "/v1/encode-call", ENC);
  assert.equal(failed.status, 402);
  assert.equal(failed.data.repeatUsage, undefined);
});

test("safe-build never marks a partially checked swap as safe to sign", async () => {
  globalThis.fetch = makeMockFetch();
  for (const [tx, token, missing] of [[null, "ALLOW", "txSimulation"], ["ALLOW", null, "tokenCheck"], [null, "WARN", "txSimulation"]]) {
    const r = await post(setup(tx, token), "/v1/safe-build", { ...SWAP, sender: SENDER });
    assert.equal(r.status, 200);
    assert.equal(r.data.safeToSign, false);
    assert.deepEqual(r.data.incompleteChecks, [missing]);
    assert.notEqual(r.data.safetyVerdict, "ALLOW");
    assert.match(r.data.note, /incomplete/);
  }
  const ok = await post(setup(), "/v1/safe-build", { ...SWAP, sender: SENDER });
  assert.equal(ok.data.safeToSign, true);
  const blocked = await post(setup(null, "BLOCK"), "/v1/safe-build", { ...SWAP, sender: SENDER });
  assert.equal(blocked.data.safetyVerdict, "BLOCK");
  assert.equal(blocked.data.unsignedTx, undefined);
  assert.equal(blocked.data.safeToSign, false);
});

test("pro-quote prepares the next build request unless the token is blocked", async () => {
  globalThis.fetch = makeMockFetch();
  const ok = await post(setup(), "/v1/pro-quote", SWAP);
  assert.deepEqual(ok.data.nextStep.body, { ...SWAP, tokenIn: NATIVE });
  assert.equal(ok.data.nextStep.requiredAdditionalField, "sender");
  const blocked = await post(setup("ALLOW", "BLOCK"), "/v1/pro-quote", SWAP);
  assert.equal(blocked.data.nextStep.endpoint, null);
});

test("batch prices distinguish missing changes from a real zero", async () => {
  const m = makeMockFetch();
  const other = "0x2222222222222222222222222222222222222222";
  globalThis.fetch = async (u, init) => {
    if (String(u).includes("coins.llama.fi/percentage/")) {
      const keys = decodeURIComponent(String(u).split("/percentage/")[1]).split(",");
      return Response.json({ coins: { [keys[0]]: 0, [keys[1]]: null } });
    }
    if (String(u).includes("coins.llama.fi/prices/current/")) {
      return Response.json({ coins: { ["base:" + USDC_BASE]: { price: 1, decimals: 6, symbol: "USDC" } } });
    }
    return m(u, init);
  };
  const r = await post(setup(), "/v1/token-prices", { chain: "base", tokens: [USDC_BASE, other], includeDex: false });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.results[0].change24hPct, 0);
  assert.equal(r.data.results[1].change24hPct, null);
  assert.deepEqual(r.data.missingPrices, [{ chain: "base", token: other }]);
});
