import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
const ENV = { PAY_TO: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60", FEE_RECEIVER: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60" };
test("v0.5.5 /.well-known/x402 keeps 6 URL strings and adds 6 origin-attestation objects", async () => {
  const wk = await (await worker.fetch(new Request("https://swaprail.aiutino-sfida.workers.dev/.well-known/x402"), ENV)).json();
  const urls = wk.resources.filter((x) => typeof x === "string");
  const objs = wk.resources.filter((x) => x && typeof x === "object");
  assert.equal(urls.length, 7);
  assert.equal(objs.length, 7);
  assert.deepEqual(wk.resourceUrls, urls);
  for (const o of objs) {
    assert.ok(urls.includes(o.url));
    assert.equal(o.accepts[0].network, "eip155:8453");
    assert.match(String(o.accepts[0].amount), /^\d+$/);
    assert.equal(o.metadata.provider, "SwapRail");
    assert.ok(o.description.length > 20);
  }
  assert.equal(objs.find((o) => o.url.endsWith("/v1/credit-pass")).accepts[0].amount, "1000000");
  assert.equal(objs.find((o) => o.url.endsWith("/v1/pro-quote")).accepts[0].amount, "2000");
});
