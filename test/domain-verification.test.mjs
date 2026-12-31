import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { domainVerification } from "../src/domain-verification.js";

const host = "swaprail.txguard.app";
const legacy = "swaprail.aiutino-sfida.workers.dev";
const hash = "2080f2213f485d13fb67ad650e22c814329e4ddb9d13a9631ba6380ae962ff86";

test("custom domain serves its own directory verification proofs", async () => {
  const path = "/.well-known/402index-verify.txt";
  const r = await worker.fetch(new Request("https://" + host + path), {}, { waitUntil() {} });
  assert.equal(r.status, 200);
  assert.equal((await r.text()).trim(), hash);
  const hand = await worker.fetch(new Request("https://" + host + "/.well-known/a2a-marketplace-claim.txt"), {}, { waitUntil() {} });
  assert.equal(hand.status, 200);
  assert.ok((await hand.text()).split(String.fromCharCode(10)).includes("handora_claim_e58d7283cbd601d82bf09a929315da5e"));
  const head = domainVerification(new Request("https://" + host + path, { method: "HEAD" }));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("legacy hosts and other requests keep existing routing", () => {
  for (const path of ["/.well-known/402index-verify.txt", "/.well-known/a2a-marketplace-claim.txt"]) {
    assert.equal(domainVerification(new Request("https://" + legacy + path)), null);
    assert.equal(domainVerification(new Request("https://" + host + path, { method: "POST" })), null);
  }
  assert.equal(domainVerification(new Request("https://" + host + "/health")), null);
});
