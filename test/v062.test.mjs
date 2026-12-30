// v0.6.3: complete public discovery metadata and actionable free-to-paid upgrades.
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { X402_RES, quote } from "../src/index.js";
import { DISCOVERY } from "../src/discovery-metadata.js";

const ORIGIN = "https://swaprail.aiutino-sfida.workers.dev";
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const ENV = { PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60", FEE_RECEIVER: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };

test("v0.6.3: public 402 responses carry complete discovery metadata and prepaid options", async () => {
  for (const R of Object.values(X402_RES)) {
    const r = await worker.fetch(new Request(ORIGIN + R.path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), ENV, { waitUntil() {} });
    assert.equal(r.status, 402, R.path);
    const pr = JSON.parse(Buffer.from(r.headers.get("payment-required"), "base64").toString());
    const body = await r.json();
    assert.ok(pr.resource.description.startsWith("SwapRail"), R.path);
    assert.ok(DISCOVERY[R.path].description.includes(pr.resource.description.split(/(?<=[.!?])\s+/)[0]) || pr.resource.description === DISCOVERY[R.path].short, R.path);
    assert.deepEqual(body.paymentRequired, pr);
    assert.ok(r.headers.get("payment-required").length < 3500, R.path);
    assert.ok(Object.keys(pr.extensions.bazaar.schema.properties.output.properties.example.properties).length > 0, R.path);
    if (R.key === "creditPass" || R.key === "starterPass") assert.equal(body.prepaid, undefined);
    else assert.equal(body.prepaid.starterPass, ORIGIN + "/v1/starter-pass");
  }
});

test("v0.6.3: free quote upgrade options contain valid paid request bodies", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("aggregator-api.kyberswap.com") && String(url).includes("/api/v1/routes")) {
      return Response.json({ code: 0, data: { routerAddress: "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5", routeSummary: { tokenIn: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE", tokenOut: USDC, amountIn: "1000000000000000", amountOut: "3400000", amountInUsd: "3.41", amountOutUsd: "3.40", gasUsd: "0.02" } } });
    }
    return Response.json({});
  };
  try {
    const q = await quote(ENV, { chain: "base", tokenIn: "native", tokenOut: USDC, amountIn: "1000000000000000" });
    for (const key of ["proQuote", "tokenPrice"]) {
      const u = q.upgrade[key], R = X402_RES[key];
      assert.equal(u.url, "https://swaprail.txguard.app" + R.path);
      assert.equal(u.amountAtomic, R.price);
      assert.equal(u.credits, R.credits);
      assert.doesNotThrow(() => R.validate(structuredClone(u.body)));
    }
  } finally { globalThis.fetch = original; }
});
