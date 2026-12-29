import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("v0.5.7 documentation uses the official x402 v2 client API", async () => {
  let found = 0;
  for (const p of ["/docs", "/x402"]) {
    const r = await worker.fetch(new Request("https://swaprail.aiutino-sfida.workers.dev" + p), { PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" }, { waitUntil() {} });
    if (r.status !== 200) continue;
    const text = (await r.text()).replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    assert.equal(text.includes("wrapFetchWithPayment(fetch, signer)"), false, p);
    if (text.includes("const fetchPay")) {
      found++;
      assert.ok(text.includes("@x402/evm/exact/client"), p);
      assert.ok(text.includes("new x402Client().register"), p);
    }
  }
  assert.equal(found, 2);
});
