import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import worker, { VERSION, NATIVE, TOOLS, USDC_BASE, DEFAULT_PAY_TO, FACILITATOR, norm } from "../src/index.js";

const ENV = {
  FEE_BPS: "15",
  FEE_RECEIVER: DEFAULT_PAY_TO,
  PAY_TO: DEFAULT_PAY_TO,
  CLIENT_ID: "swaprail",
  ASSETS: { fetch: async (req) => new Response(JSON.stringify({ asset: new URL(req.url).pathname }), { status: 200, headers: { "content-type": "application/json" } }) },
};

const WETH = "0x4200000000000000000000000000000000000006";
const SENDER = "0x1111111111111111111111111111111111111111";
const ROUTER = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";
const MOCK_SIG = Buffer.from(JSON.stringify({ x402Version: 2, scheme: "exact", network: "eip155:8453", payload: { signature: "0xdeadbeef" } })).toString("base64");

function decodeB64Json(str) {
  return JSON.parse(Buffer.from(str, "base64").toString("utf8"));
}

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
    if (u.includes("coins.llama.fi")) {
      if (llamaFail) return new Response("err", { status: 503 });
      const key = decodeURIComponent(u.split("/prices/current/")[1]);
      return new Response(JSON.stringify({ coins: { [key]: { price: 3405.5, symbol: "WETH", decimals: 18, confidence: 0.99, timestamp: 1766700000 } } }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("unexpected fetch: " + u);
  };
}

test("norm validates chains, native aliases, addresses, and amountIn", () => {
  const n = norm({ chain: "BASE", tokenIn: "ETH", tokenOut: USDC_BASE, amountIn: "1000" });
  assert.equal(n.chain, "base");
  assert.equal(n.tokenIn, NATIVE);
  assert.equal(n.tokenOut, USDC_BASE);
  assert.equal(n.amountIn, "1000");
  assert.throws(() => norm({ chain: "solana", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1" }), /unsupported chain/);
  assert.throws(() => norm({ chain: "base", tokenIn: "bad", tokenOut: USDC_BASE, amountIn: "1" }), /0x addresses/);
  assert.throws(() => norm({ chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "0" }), /positive integer/);
});

test("discovery endpoints: /health, /v1/info, /v1/chains, /v1/pricing, /.well-known/x402, /x402, /openapi.json, /apis.json", async () => {
  const health = await (await worker.fetch(new Request("https://swaprail.test/health"), ENV)).json();
  assert.equal(health.ok, true);
  assert.equal(health.version, VERSION);

  const info = await (await worker.fetch(new Request("https://swaprail.test/v1/info"), ENV)).json();
  assert.equal(info.x402.version, 2);
  assert.equal(info.x402.endpoints.length, 3);
  assert.equal(info.x402.payTo, DEFAULT_PAY_TO);

  const chains = await (await worker.fetch(new Request("https://swaprail.test/v1/chains"), ENV)).json();
  assert.equal(chains.chains.length, 10);
  assert.equal(chains.feeBps, 15);

  const wk = await (await worker.fetch(new Request("https://swaprail.test/.well-known/x402"), ENV)).json();
  assert.equal(wk.x402Version, 2);
  assert.equal(wk.resources.length, 3);
  assert.deepEqual(wk.resources, [
    "https://swaprail.test/v1/token-price",
    "https://swaprail.test/v1/pro-quote",
    "https://swaprail.test/v1/safe-build"
  ]);
  const wkJson = await (await worker.fetch(new Request("https://swaprail.test/.well-known/x402.json"), ENV)).json();
  assert.equal(wkJson.endpoints.length, 3);

  const x402Html = await worker.fetch(new Request("https://swaprail.test/x402", { headers: { accept: "text/html" } }), ENV);
  assert.match(x402Html.headers.get("content-type"), new RegExp("text/html"));
  assert.match(await x402Html.text(), new RegExp("/v1/safe-build"));

  const x402Json = await (await worker.fetch(new Request("https://swaprail.test/x402?format=json"), ENV)).json();
  assert.equal(x402Json.paidEndpoints.length, 3);

  const openapi = await (await worker.fetch(new Request("https://swaprail.test/openapi.json"), ENV)).json();
  assert.equal(openapi.openapi, "3.1.0");
  assert.ok(openapi.paths["/v1/token-price"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/pro-quote"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/safe-build"].post["x-payment-info"]);

  const apis = await (await worker.fetch(new Request("https://swaprail.test/apis.json"), ENV)).json();
  assert.ok(apis.apis[0].properties.some((p) => p.type === "Pricing" && p.url.endsWith("/.well-known/x402.json")));
});

test("free /v1/quote and /v1/build remain backward-compatible and include x402 upgrade hints", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeMockFetch();
  try {
    const envWithGuard = {
      ...ENV,
      TXGUARD: { fetch: async () => new Response(JSON.stringify({ verdict: "ALLOW", riskScore: 2 }), { status: 200, headers: { "content-type": "application/json" } }) }
    };
    const q = await (await worker.fetch(new Request("https://swaprail.test/v1/quote?chain=base&tokenIn=native&tokenOut=" + USDC_BASE + "&amountIn=1000000000000000000&precheck=true"), envWithGuard)).json();
    assert.equal(q.amountOut, "3400000000");
    assert.equal(q.precheck.result.verdict, "ALLOW");
    assert.equal(q.upgrade.proQuote.endpoint, "POST /v1/pro-quote");

    const b = await (await worker.fetch(new Request("https://swaprail.test/v1/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chain: "base", tokenIn: WETH, tokenOut: USDC_BASE, amountIn: "1000000000000000000", sender: SENDER })
    }), envWithGuard)).json();
    assert.equal(b.tx.to, ROUTER);
    assert.equal(b.approval.token, WETH);
    assert.equal(b.upgrade.safeBuild.endpoint, "POST /v1/safe-build");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("all 3 paid endpoints return HTTP 402 on GET and POST with valid PAYMENT-REQUIRED <2500B and body <4KB", async () => {
  const cases = [
    { path: "/v1/token-price", expectedAmount: "2000" },
    { path: "/v1/pro-quote", expectedAmount: "2000" },
    { path: "/v1/safe-build", expectedAmount: "5000" },
  ];
  for (const c of cases) {
    for (const method of ["GET", "POST"]) {
      const res = await worker.fetch(new Request("https://swaprail.test" + c.path, {
        method,
        headers: method === "POST" ? { "content-type": "application/json" } : {},
        body: method === "POST" ? "{}" : undefined
      }), ENV);
      assert.equal(res.status, 402, c.path + " " + method + " must be 402");
      const hdr = res.headers.get("payment-required");
      assert.ok(hdr, "PAYMENT-REQUIRED header missing on " + c.path);
      assert.ok(hdr.length < 2500, c.path + " PAYMENT-REQUIRED header length " + hdr.length + " >= 2500");
      const pr2 = decodeB64Json(hdr);
      assert.equal(pr2.x402Version, 2);
      assert.equal(pr2.accepts[0].amount, c.expectedAmount);
      assert.equal(pr2.accepts[0].payTo, DEFAULT_PAY_TO);
      assert.equal(pr2.accepts[0].asset, USDC_BASE);
      assert.equal(pr2.accepts[0].network, "eip155:8453");
      assert.ok(pr2.extensions.bazaar.info.output.example, "bazaar outputExample missing");
      const rawBody = await res.text();
      assert.ok(Buffer.byteLength(rawBody, "utf8") < 4096, c.path + " 402 body >= 4KB");
      const body = JSON.parse(rawBody);
      assert.equal(body.x402Version, 1);
      assert.equal(body.accepts[0].maxAmountRequired, c.expectedAmount);
      assert.equal(body.paymentRequired.x402Version, 2);
    }
  }
});

test("POST /v1/token-price settles after computing DEX + DeFiLlama price", async () => {
  const origFetch = globalThis.fetch;
  let settled = 0;
  globalThis.fetch = makeMockFetch({ onSettle: () => { settled++; } });
  try {
    const res = await worker.fetch(new Request("https://swaprail.test/v1/token-price", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", token: "native" })
    }), ENV);
    assert.equal(res.status, 200);
    assert.equal(settled, 1);
    assert.ok(res.headers.get("payment-response"));
    const data = await res.json();
    assert.equal(data.kind, "token-price");
    assert.equal(data.priceUsd, 3400);
    assert.equal(data.defiLlamaPriceUsd, 3405.5);
    assert.equal(data.liquidityStatus, "DEEP");
    assert.equal(data.billing.paid, true);
    assert.equal(data.billing.settlement.transaction, "0xabc123");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /v1/pro-quote returns best-route quote + live TxGuard verdict + slippage guidance", async () => {
  const origFetch = globalThis.fetch;
  let settled = 0;
  globalThis.fetch = makeMockFetch({ onSettle: () => { settled++; } });
  const envWithGuard = {
    ...ENV,
    TXGUARD: { fetch: async () => new Response(JSON.stringify({ verdict: "ALLOW", riskScore: 3, riskLevel: "LOW", recommendedAction: "PROCEED", reasons: [] }), { status: 200, headers: { "content-type": "application/json" } }) }
  };
  try {
    const res = await worker.fetch(new Request("https://swaprail.test/v1/pro-quote", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000000000000000000" })
    }), envWithGuard);
    assert.equal(res.status, 200);
    assert.equal(settled, 1);
    const data = await res.json();
    assert.equal(data.kind, "pro-quote");
    assert.equal(data.safetyVerdict, "ALLOW");
    assert.equal(data.recommendedSlippageBps, 50);
    assert.equal(data.netValueUsd, 3399.98);
    assert.equal(data.billing.paid, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /v1/safe-build includes unsignedTx on ALLOW and OMITS unsignedTx on BLOCK", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeMockFetch();
  try {
    const envAllow = {
      ...ENV,
      TXGUARD: { fetch: async () => new Response(JSON.stringify({ verdict: "ALLOW", riskScore: 1, riskLevel: "LOW", reasons: [] }), { status: 200, headers: { "content-type": "application/json" } }) }
    };
    const rAllow = await worker.fetch(new Request("https://swaprail.test/v1/safe-build", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000000000000000000", sender: SENDER })
    }), envAllow);
    assert.equal(rAllow.status, 200);
    const dAllow = await rAllow.json();
    assert.equal(dAllow.safetyVerdict, "ALLOW");
    assert.equal(dAllow.safeToSign, true);
    assert.equal(dAllow.txOmitted, false);
    assert.equal(dAllow.unsignedTx.to, ROUTER);
    assert.equal(dAllow.unsignedTx.data, "0xdeadbeef");

    const envBlock = {
      ...ENV,
      TXGUARD: {
        fetch: async (url) => {
          const isTok = String(url).includes("/v1/token-check");
          return new Response(JSON.stringify(isTok
            ? { verdict: "BLOCK", riskScore: 95, riskLevel: "CRITICAL", reasons: ["BLOCK: honeypot sell failed"] }
            : { verdict: "ALLOW", riskScore: 5, riskLevel: "LOW", reasons: [] }
          ), { status: 200, headers: { "content-type": "application/json" } });
        }
      }
    };
    const rBlock = await worker.fetch(new Request("https://swaprail.test/v1/safe-build", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000000000000000000", sender: SENDER })
    }), envBlock);
    assert.equal(rBlock.status, 200);
    const dBlock = await rBlock.json();
    assert.equal(dBlock.safetyVerdict, "BLOCK");
    assert.equal(dBlock.safeToSign, false);
    assert.equal(dBlock.txOmitted, true);
    assert.equal("unsignedTx" in dBlock, false, "unsignedTx MUST be omitted on BLOCK");
    assert.equal("approval" in dBlock, false, "approval MUST be omitted on BLOCK");
    assert.match(dBlock.omittedReason, /BLOCK/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("pay-after-success: does NOT settle when computation fails", async () => {
  const origFetch = globalThis.fetch;
  let settled = 0;
  globalThis.fetch = makeMockFetch({ ksRouteFail: true, llamaFail: true, onSettle: () => { settled++; } });
  try {
    const res = await worker.fetch(new Request("https://swaprail.test/v1/token-price", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", token: "native" })
    }), ENV);
    assert.equal(res.status, 500);
    assert.equal(settled, 0, "must NOT settle when computation fails");
    const data = await res.json();
    assert.equal(data.charged, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /mcp exposes 6 tools and supports x402 paid tool calls", async () => {
  const postMcp = (body) => worker.fetch(new Request("https://swaprail.test/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }), ENV);

  const list = await (await postMcp({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.equal(list.result.tools.length, 6);
  assert.deepEqual(list.result.tools.map((t) => t.name), ["swap_quote", "swap_build", "swap_chains", "swap_token_price", "swap_pro_quote", "swap_safe_build"]);

  const unpaid = await (await postMcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "swap_token_price", arguments: { chain: "base", token: "native" } } })).json();
  assert.equal(unpaid.result.isError, true);
  assert.equal(unpaid.result.structuredContent.paymentRequired.x402Version, 2);

  const origFetch = globalThis.fetch;
  globalThis.fetch = makeMockFetch();
  try {
    const paid = await (await postMcp({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "swap_token_price", arguments: { chain: "base", token: "native", x402_payment: MOCK_SIG } } })).json();
    assert.equal(paid.result.isError, false);
    assert.equal(paid.result.structuredContent.priceUsd, 3400);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("stdio.mjs handles initialize and tools/list over stdin/stdout", async () => {
  const child = spawn(process.execPath, ["stdio.mjs"], { cwd: new URL("..", import.meta.url), stdio: ["pipe", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (d) => { out += d.toString(); });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }) + "\n");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
  child.stdin.end();
  const code = await new Promise((resolve) => child.on("close", resolve));
  assert.equal(code, 0);
  const lines = out.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].result.serverInfo.version, VERSION);
  assert.equal(lines[1].result.tools.length, 6);
});
