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
  assert.equal(info.x402.endpoints.length, 7);
  assert.equal(info.docs, "https://swaprail.test/docs");
  assert.equal(info.a2a, "https://swaprail.test/a2a");
  assert.equal(info.x402.payTo, DEFAULT_PAY_TO);

  const chains = await (await worker.fetch(new Request("https://swaprail.test/v1/chains"), ENV)).json();
  assert.equal(chains.chains.length, 10);
  assert.equal(chains.feeBps, 15);

  const wk = await (await worker.fetch(new Request("https://swaprail.test/.well-known/x402"), ENV)).json();
  assert.equal(wk.x402Version, 2);
  assert.equal(wk.resources.filter((x) => typeof x === "string").length, 7);
  assert.deepEqual(wk.resources.filter((x) => typeof x === "string"), [
    "https://swaprail.test/v1/encode-call",
    "https://swaprail.test/v1/token-price",
    "https://swaprail.test/v1/token-prices",
    "https://swaprail.test/v1/pro-quote",
    "https://swaprail.test/v1/safe-build",
    "https://swaprail.test/v1/credit-pass",
    "https://swaprail.test/v1/starter-pass"
  ]);
  const wkJson = await (await worker.fetch(new Request("https://swaprail.test/.well-known/x402.json"), ENV)).json();
  assert.equal(wkJson.endpoints.length, 7);

  const x402Html = await worker.fetch(new Request("https://swaprail.test/x402", { headers: { accept: "text/html" } }), ENV);
  assert.match(x402Html.headers.get("content-type"), new RegExp("text/html"));
  assert.match(await x402Html.text(), new RegExp("/v1/safe-build"));

  const x402Json = await (await worker.fetch(new Request("https://swaprail.test/x402?format=json"), ENV)).json();
  assert.equal(x402Json.paidEndpoints.length, 7);

  const openapi = await (await worker.fetch(new Request("https://swaprail.test/openapi.json"), ENV)).json();
  assert.equal(openapi.openapi, "3.1.0");
  assert.ok(openapi.paths["/v1/token-price"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/pro-quote"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/encode-call"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/token-prices"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/safe-build"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/credit-pass"].post["x-payment-info"]);
  assert.ok(openapi.paths["/v1/credit-balance"].get);
  assert.ok(openapi.paths["/a2a"].post);
  assert.ok(openapi.paths["/docs"].get);

  const apis = await (await worker.fetch(new Request("https://swaprail.test/apis.json"), ENV)).json();
  assert.ok(apis.apis[0].properties.some((p) => p.type === "Pricing" && p.url.endsWith("/.well-known/x402.json")));
  assert.ok(apis.apis[0].properties.some((p) => p.type === "Documentation" && p.url.endsWith("/docs")));
  assert.ok(apis.apis[0].properties.some((p) => p.type === "A2AEndpoint" && p.url.endsWith("/a2a")));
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

test("all 6 paid endpoints return HTTP 402 on GET and POST with valid PAYMENT-REQUIRED <3500B, tags<=5, body <6KB", async () => {
  const cases = [
    { path: "/v1/encode-call", expectedAmount: "1000" },
    { path: "/v1/token-price", expectedAmount: "2000" },
    { path: "/v1/token-prices", expectedAmount: "5000" },
    { path: "/v1/pro-quote", expectedAmount: "2000" },
    { path: "/v1/safe-build", expectedAmount: "5000" },
    { path: "/v1/credit-pass", expectedAmount: "1000000" },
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
      assert.ok(hdr.length < 3500, c.path + " PAYMENT-REQUIRED header length " + hdr.length + " >= 3500");
      const pr2 = decodeB64Json(hdr);
      assert.equal(pr2.x402Version, 2);
      assert.equal(pr2.accepts[0].amount, c.expectedAmount);
      assert.equal(pr2.accepts[0].payTo, DEFAULT_PAY_TO);
      assert.equal(pr2.accepts[0].asset, USDC_BASE);
      assert.equal(pr2.accepts[0].network, "eip155:8453");
      assert.ok(pr2.resource.tags.length <= 5, c.path + " resource.tags > 5");
      assert.ok(pr2.extensions.bazaar.info.output.example, "bazaar outputExample missing");
      const rawBody = await res.text();
      assert.ok(Buffer.byteLength(rawBody, "utf8") < 6000, c.path + " 402 body >= 6KB");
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

test("POST /mcp exposes 11 tools and supports x402 paid tool calls", async () => {
  const postMcp = (body) => worker.fetch(new Request("https://swaprail.test/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }), ENV);

  const list = await (await postMcp({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.equal(list.result.tools.length, 11);
  assert.deepEqual(list.result.tools.map((t) => t.name), ["swap_quote", "swap_build", "swap_chains", "swap_encode_validate", "swap_encode_call", "swap_token_prices", "swap_token_price", "swap_pro_quote", "swap_safe_build", "swap_credit_pass", "swap_credit_balance"]);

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
  assert.equal(lines[1].result.tools.length, 11);
});

test("POST /v1/encode-call encodes all DeFi presets & custom ABI deterministically in <50ms", async () => {
  const origFetch = globalThis.fetch;
  let settled = 0;
  globalThis.fetch = makeMockFetch({ onSettle: () => { settled++; } });
  const callEnc = (body) => worker.fetch(new Request("https://swaprail.test/v1/encode-call", {
    method: "POST",
    headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
    body: JSON.stringify(body)
  }), ENV);

  try {
    const t0 = performance.now();
    // 1. erc20_approve (max -> WARN)
    const rApp = await (await callEnc({ chain: "base", op: "erc20_approve", token: USDC_BASE, spender: ROUTER, amount: "max" })).json();
    const dt = performance.now() - t0;
    assert.ok(dt < 50, "encode-call took " + dt + "ms (>=50ms)");
    assert.equal(rApp.selector, "0x095ea7b3");
    assert.equal(rApp.to, USDC_BASE);
    assert.equal(rApp.value, "0");
    assert.equal(rApp.data, "0x095ea7b3" + ROUTER.slice(2).toLowerCase().padStart(64, "0") + "f".repeat(64));
    assert.equal(rApp.safetyHint.level, "WARN");

    // 2. erc20_revoke
    const rRev = await (await callEnc({ chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER })).json();
    assert.equal(rRev.selector, "0x095ea7b3");
    assert.equal(rRev.data, "0x095ea7b3" + ROUTER.slice(2).toLowerCase().padStart(64, "0") + "0".repeat(64));
    assert.equal(rRev.safetyHint.level, "INFO");

    // 3. erc20_transfer
    const rXfer = await (await callEnc({ chain: "base", op: "erc20_transfer", token: USDC_BASE, recipient: SENDER, amount: "1000000" })).json();
    assert.equal(rXfer.selector, "0xa9059cbb");
    assert.equal(rXfer.data, "0xa9059cbb" + SENDER.slice(2).toLowerCase().padStart(64, "0") + (1000000).toString(16).padStart(64, "0"));

    // 4. weth_wrap
    const rWrap = await (await callEnc({ chain: "base", op: "weth_wrap", amount: "1000000000000000" })).json();
    assert.equal(rWrap.selector, "0xd0e30db0");
    assert.equal(rWrap.data, "0xd0e30db0");
    assert.equal(rWrap.to, WETH);
    assert.equal(rWrap.value, "1000000000000000");

    // 5. weth_unwrap
    const rUnwrap = await (await callEnc({ chain: "base", op: "weth_unwrap", amount: "255" })).json();
    assert.equal(rUnwrap.selector, "0x2e1a7d4d");
    assert.equal(rUnwrap.data, "0x2e1a7d4d" + "ff".padStart(64, "0"));

    // 6. permit2_approve
    const rP2 = await (await callEnc({ chain: "base", op: "permit2_approve", token: USDC_BASE, spender: ROUTER, amount: "1000", expiration: "1800000000" })).json();
    assert.equal(rP2.selector, "0x87517c45");
    assert.equal(rP2.to, "0x000000000022D473030F116dDEE9F6B43aC78BA3");
    assert.equal(rP2.data.length, 10 + 64 * 4);

    // 7. erc721_setApprovalForAll
    const rNft = await (await callEnc({ chain: "base", op: "erc721_setApprovalForAll", token: USDC_BASE, operator: ROUTER, approved: true })).json();
    assert.equal(rNft.selector, "0xa22cb465");
    assert.equal(rNft.safetyHint.level, "WARN");

    // 8. custom signature + typed args (including dynamic string)
    const rCust = await (await callEnc({ chain: "base", op: "custom", signature: "transfer(address,uint256)", to: USDC_BASE, args: [SENDER, "42"] })).json();
    assert.equal(rCust.selector, "0xa9059cbb");
    assert.ok(rCust.data.endsWith("2a"));
    assert.equal(settled, 8);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /v1/token-prices returns batch USD + DEX spot prices + 24h change and rejects >20 tokens", async () => {
  const origFetch = globalThis.fetch;
  let settled = 0;
  globalThis.fetch = makeMockFetch({ onSettle: () => { settled++; } });
  try {
    const res = await worker.fetch(new Request("https://swaprail.test/v1/token-prices", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({
        chain: "base",
        tokens: ["native", USDC_BASE, { chain: "arbitrum", token: "native" }]
      })
    }), ENV);
    assert.equal(res.status, 200);
    assert.equal(settled, 1);
    const data = await res.json();
    assert.equal(data.kind, "token-prices");
    assert.equal(data.count, 3);
    assert.equal(data.pricedCount, 3);
    assert.equal(data.results[0].priceUsd, 3405.5);
    assert.equal(data.results[0].change24hPct, 2.35);
    assert.equal(data.results[0].dexSpotUsd, 3400);
    assert.equal(data.results[1].priceUsd, 1);
    assert.equal(data.results[1].liquidityStatus, "DEEP");
    assert.equal(data.results[2].chain, "arbitrum");
    assert.equal(data.billing.paid, true);

    // >20 tokens rejected without settlement
    const tooMany = await worker.fetch(new Request("https://swaprail.test/v1/token-prices", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ chain: "base", tokens: Array.from({ length: 21 }, () => "native") })
    }), ENV);
    assert.equal(tooMany.status, 400);
    assert.equal(settled, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("POST /a2a and /.well-known/agent-card.json implement A2A JSON-RPC 2.0 + x402 v0.1", async () => {
  const card = await (await worker.fetch(new Request("https://swaprail.test/.well-known/agent-card.json"), ENV)).json();
  assert.equal(card.url, "https://swaprail.test/a2a");
  assert.equal(card.skills.length, 10);
  assert.ok(card.capabilities.extensions.some((e) => e.uri.includes("a2a-x402/blob/main/spec/v0.1")));

  const aliasCard = await (await worker.fetch(new Request("https://swaprail.test/.well-known/agent.json"), ENV)).json();
  assert.equal(aliasCard.skills.length, 10);

  const postA2a = (body) => worker.fetch(new Request("https://swaprail.test/a2a", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }), ENV);

  // Free skill: swap_chains
  const freeRes = await (await postA2a({
    jsonrpc: "2.0",
    id: 1,
    method: "message/send",
    params: { message: { kind: "message", role: "user", messageId: "m1", parts: [{ kind: "data", data: { skill: "swap_chains" } }] } }
  })).json();
  assert.equal(freeRes.result.status.state, "completed");
  assert.equal(freeRes.result.artifacts[0].parts[0].data.chains.length, 10);

  // Paid skill unpaid: swap_encode_call -> input-required + x402.payment.required
  const unpaidRes = await (await postA2a({
    jsonrpc: "2.0",
    id: 2,
    method: "SendMessage",
    params: { message: { kind: "message", role: "user", messageId: "m2", parts: [{ kind: "data", data: { skill: "swap_encode_call", chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER } }] } }
  })).json();
  assert.equal(unpaidRes.result.status.state, "input-required");
  assert.equal(unpaidRes.result.metadata["x402.payment.status"], "payment-required");
  assert.equal(unpaidRes.result.metadata["x402.payment.required"].x402Version, 2);
  assert.equal(unpaidRes.result.metadata["x402.payment.required"].accepts[0].amount, "1000");

  // Paid skill with x402.payment.payload -> completed + receipt
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeMockFetch();
  try {
    const paidRes = await (await postA2a({
      jsonrpc: "2.0",
      id: 3,
      method: "message/send",
      params: {
        message: {
          kind: "message",
          role: "user",
          messageId: "m3",
          metadata: { "x402.payment.status": "payment-submitted", "x402.payment.payload": MOCK_SIG },
          parts: [{ kind: "data", data: { skill: "swap_encode_call", chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER } }]
        }
      }
    })).json();
    assert.equal(paidRes.result.status.state, "completed");
    assert.equal(paidRes.result.metadata["x402.payment.status"], "payment-completed");
    assert.equal(paidRes.result.metadata["x402.payment.receipts"][0].transaction, "0xabc123");
    assert.equal(paidRes.result.artifacts[0].parts[0].data.selector, "0x095ea7b3");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("GET /docs returns interactive HTML documentation with JS, Python, curl, MCP & A2A snippets", async () => {
  const res = await worker.fetch(new Request("https://swaprail.test/docs"), ENV);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), new RegExp("text/html"));
  const html = await res.text();
  assert.match(html, new RegExp("@x402/fetch"));
  assert.match(html, new RegExp("x402HttpxClient"));
  assert.match(html, new RegExp("/v1/encode-call"));
  assert.match(html, new RegExp("/v1/token-prices"));
  assert.match(html, new RegExp("/a2a"));
});


function makeMockKv() {
  const store = new Map();
  return {
    _store: store,
    async get(key, type) {
      const val = store.get(key);
      if (val === undefined) return null;
      return type === "json" ? JSON.parse(val) : val;
    },
    async put(key, val) {
      store.set(key, typeof val === "string" ? val : JSON.stringify(val));
    }
  };
}

test("Prepaid Credit Pass: issues srk_ key ONLY after settlement, supports top-up, deduction after success, balance & 402 fallback", async () => {
  const kv = makeMockKv();
  const envKv = { ...ENV, SWAPRAIL_KV: kv };
  const origFetch = globalThis.fetch;

  try {
    // 1. Failed settlement MUST NOT issue a key in KV
    globalThis.fetch = makeMockFetch({ settleSuccess: false });
    const failRes = await worker.fetch(new Request("https://swaprail.test/v1/credit-pass", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({})
    }), envKv);
    assert.equal(failRes.status, 402);
    assert.deepEqual([...kv._store.keys()].filter((k) => k !== "probe:credit-write"), [], "no key may be written when settlement fails");

    // 2. Successful settlement issues srk_... key with 600 credits and 90-day TTL
    let settled = 0;
    globalThis.fetch = makeMockFetch({ settleSuccess: true, onSettle: () => { settled++; } });
    const buyRes = await worker.fetch(new Request("https://swaprail.test/v1/credit-pass", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({})
    }), envKv);
    assert.equal(buyRes.status, 200);
    assert.equal(settled, 1);
    const bought = await buyRes.json();
    assert.match(bought.apiKey, /^srk_[a-f0-9]{32}$/);
    assert.equal(bought.credits, 600);
    assert.equal(bought.ttlDays, 90);
    assert.equal(bought.topUp, false);
    assert.equal(bought.billing.method, "x402");
    assert.equal(bought.billing.priceUsd, "1.00");

    // 3. GET /v1/credit-balance works with X-SwapRail-Key & Authorization: Bearer, rejects missing/unknown
    const noKeyBal = await worker.fetch(new Request("https://swaprail.test/v1/credit-balance"), envKv);
    assert.equal(noKeyBal.status, 401);

    const unknownBal = await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", {
      headers: { "X-SwapRail-Key": "srk_00000000000000000000000000000000" }
    }), envKv);
    assert.equal(unknownBal.status, 404);

    const bal1 = await (await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", {
      headers: { "X-SwapRail-Key": bought.apiKey }
    }), envKv)).json();
    assert.equal(bal1.valid, true);
    assert.equal(bal1.credits, 600);
    assert.equal(bal1.costs["/v1/encode-call"], 1);
    assert.equal(bal1.costs["/v1/safe-build"], 5);

    // 4. Use X-SwapRail-Key on /v1/encode-call (1 cr) and Authorization: Bearer on /v1/token-price (2 cr)
    const encRes = await worker.fetch(new Request("https://swaprail.test/v1/encode-call", {
      method: "POST",
      headers: { "content-type": "application/json", "X-SwapRail-Key": bought.apiKey },
      body: JSON.stringify({ chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER })
    }), envKv);
    assert.equal(encRes.status, 200);
    assert.equal(encRes.headers.get("x-swaprail-credits-charged"), "1");
    assert.equal(encRes.headers.get("x-swaprail-credits-remaining"), "599");
    const encData = await encRes.json();
    assert.equal(encData.billing.method, "credit-pass");
    assert.equal(encData.billing.creditsCharged, 1);
    assert.equal(encData.billing.creditsRemaining, 599);

    const tpRes = await worker.fetch(new Request("https://swaprail.test/v1/token-price", {
      method: "POST",
      headers: { "content-type": "application/json", "Authorization": "Bearer " + bought.apiKey },
      body: JSON.stringify({ chain: "base", token: "native" })
    }), envKv);
    assert.equal(tpRes.status, 200);
    assert.equal(tpRes.headers.get("x-swaprail-credits-charged"), "2");
    assert.equal(tpRes.headers.get("x-swaprail-credits-remaining"), "597");

    // 5. Invalid input MUST NOT deduct credits
    const badRes = await worker.fetch(new Request("https://swaprail.test/v1/encode-call", {
      method: "POST",
      headers: { "content-type": "application/json", "X-SwapRail-Key": bought.apiKey },
      body: JSON.stringify({ chain: "base", op: "unknown_op" })
    }), envKv);
    assert.equal(badRes.status, 400);
    const balAfterBad = await (await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", {
      headers: { "Authorization": "Bearer " + bought.apiKey }
    }), envKv)).json();
    assert.equal(balAfterBad.credits, 597, "credits must not be deducted on invalid input");

    // 6. Top up existing key adds +600 credits
    const topUpRes = await worker.fetch(new Request("https://swaprail.test/v1/credit-pass", {
      method: "POST",
      headers: { "content-type": "application/json", "payment-signature": MOCK_SIG },
      body: JSON.stringify({ existingKey: bought.apiKey })
    }), envKv);
    assert.equal(topUpRes.status, 200);
    const topped = await topUpRes.json();
    assert.equal(topped.apiKey, bought.apiKey);
    assert.equal(topped.credits, 1197);
    assert.equal(topped.topUp, true);

    // 7. Invalid, expired, or insufficient credits fall back cleanly to HTTP 402
    const invalidKey402 = await worker.fetch(new Request("https://swaprail.test/v1/encode-call", {
      method: "POST",
      headers: { "content-type": "application/json", "X-SwapRail-Key": "srk_deadbeefdeadbeefdeadbeefdeadbeef" },
      body: JSON.stringify({ chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER })
    }), envKv);
    assert.equal(invalidKey402.status, 402);
    assert.ok(invalidKey402.headers.get("payment-required"));

    // Force low balance (1 cr) and call /v1/token-prices (needs 5 cr) -> 402
    const rec = await kv.get("credit:" + bought.apiKey, "json");
    rec.credits = 1;
    await kv.put("credit:" + bought.apiKey, rec);
    const lowBal402 = await worker.fetch(new Request("https://swaprail.test/v1/token-prices", {
      method: "POST",
      headers: { "content-type": "application/json", "X-SwapRail-Key": bought.apiKey },
      body: JSON.stringify({ chain: "base", tokens: ["native"] })
    }), envKv);
    assert.equal(lowBal402.status, 402);
    const lowBalBody = await lowBal402.json();
    assert.match(lowBalBody.error, /Insufficient credits/);

    // Force expired key -> 402 and /v1/credit-balance -> 404
    rec.credits = 500;
    rec.expiresAt = new Date(Date.now() - 1000).toISOString();
    await kv.put("credit:" + bought.apiKey, rec);
    const exp402 = await worker.fetch(new Request("https://swaprail.test/v1/encode-call", {
      method: "POST",
      headers: { "content-type": "application/json", "X-SwapRail-Key": bought.apiKey },
      body: JSON.stringify({ chain: "base", op: "erc20_revoke", token: USDC_BASE, spender: ROUTER })
    }), envKv);
    assert.equal(exp402.status, 402);
    const expBal = await worker.fetch(new Request("https://swaprail.test/v1/credit-balance", {
      headers: { "X-SwapRail-Key": bought.apiKey }
    }), envKv);
    assert.equal(expBal.status, 404);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("A2A /a2a/ trailing-slash alias, tasks/list (ListTasks), -32001 TaskNotFoundError, and -32005 ContentTypeNotSupportedError", async () => {
  const postSlash = (body, headers = { "content-type": "application/json" }) =>
    worker.fetch(new Request("https://swaprail.test/a2a/", {
      method: "POST",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body)
    }), ENV);

  // 1. Trailing-slash /a2a/ works for message/send
  const sent = await (await postSlash({
    jsonrpc: "2.0",
    id: 10,
    method: "message/send",
    params: {
      id: "task-v05-test",
      contextId: "ctx-v05-test",
      message: { kind: "message", role: "user", messageId: "m10", parts: [{ kind: "data", data: { skill: "swap_chains" } }] }
    }
  })).json();
  assert.equal(sent.result.id, "task-v05-test");
  assert.equal(sent.result.status.state, "completed");

  // 2. tasks/list & ListTasks return recorded task
  const listed = await (await postSlash({
    jsonrpc: "2.0",
    id: 11,
    method: "tasks/list",
    params: { contextId: "ctx-v05-test" }
  })).json();
  assert.ok(Array.isArray(listed.result.tasks));
  assert.ok(listed.result.tasks.some((tk) => tk.id === "task-v05-test"));
  assert.equal(typeof listed.result.totalSize, "number");

  const listedAlias = await (await postSlash({
    jsonrpc: "2.0",
    id: 12,
    method: "ListTasks",
    params: { pageSize: 10 }
  })).json();
  assert.ok(Array.isArray(listedAlias.result.tasks));

  // 3. tasks/get returns existing task, and -32001 TaskNotFoundError for unknown task
  const got = await (await postSlash({ jsonrpc: "2.0", id: 13, method: "tasks/get", params: { id: "task-v05-test" } })).json();
  assert.equal(got.result.id, "task-v05-test");

  const notFound = await (await postSlash({ jsonrpc: "2.0", id: 14, method: "tasks/get", params: { id: "task-does-not-exist" } })).json();
  assert.equal(notFound.error.code, -32001);
  assert.match(notFound.error.message, /TaskNotFoundError/);

  const cancelNotFound = await (await postSlash({ jsonrpc: "2.0", id: 15, method: "tasks/cancel", params: { id: "task-does-not-exist" } })).json();
  assert.equal(cancelNotFound.error.code, -32001);

  // 4. -32005 ContentTypeNotSupportedError on non-JSON Content-Type and unsupported acceptedOutputModes
  const badCtRes = await postSlash("hello", { "content-type": "text/plain" });
  assert.equal(badCtRes.status, 415);
  const badCtBody = await badCtRes.json();
  assert.equal(badCtBody.error.code, -32005);
  assert.match(badCtBody.error.message, /ContentTypeNotSupportedError/);

  const badMode = await (await postSlash({
    jsonrpc: "2.0",
    id: 16,
    method: "message/send",
    params: {
      configuration: { acceptedOutputModes: ["image/png"] },
      message: { kind: "message", role: "user", messageId: "m16", parts: [{ kind: "data", data: { skill: "swap_chains" } }] }
    }
  })).json();
  assert.equal(badMode.error.code, -32005);
  assert.match(badMode.error.message, /ContentTypeNotSupportedError/);
});

test("v0.5.2: GET /a2a and GET /a2a/ return 200 A2A JSON-RPC discovery; POST /a2a unchanged", async () => {
  for (const path of ["/a2a", "/a2a/"]) {
    const res = await worker.fetch(new Request("https://swaprail.test" + path), ENV);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("content-type"), /application\/json/);
    const d = await res.json();
    assert.equal(d.service, "SwapRail");
    assert.equal(d.version, VERSION);
    assert.equal(d.protocol, "A2A JSON-RPC 2.0");
    assert.equal(d.endpoint, "https://swaprail.test/a2a");
    assert.equal(d.agentCard, "https://swaprail.test/.well-known/agent-card.json");
    assert.equal(d.skillsCount, 10);
    assert.equal(d.skills.length, 10);
    assert.ok(d.skills.includes("swap_credit_pass"));
    assert.ok(d.methods.includes("message/send"));
    assert.match(d.x402Extension, /a2a-x402/);
  }
  const post = await worker.fetch(new Request("https://swaprail.test/a2a", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "message/send", params: { message: { kind: "message", role: "user", messageId: "g1", parts: [{ kind: "data", data: { skill: "swap_chains" } }] } } })
  }), ENV);
  assert.equal(post.status, 200);
  assert.equal((await post.json()).result.status.state, "completed");
});

test("v0.5.2: GET /stats counts real free quote/build checks (deduped per IP/minute) and settled paid calls only", async () => {
  const kv = makeMockKv();
  const envKv = { ...ENV, SWAPRAIL_KV: kv };
  const origFetch = globalThis.fetch;
  globalThis.fetch = makeMockFetch({});
  try {
    const s0 = await worker.fetch(new Request("https://swaprail.test/stats"), envKv);
    assert.equal(s0.status, 200);
    const j0 = await s0.json();
    assert.equal(j0.version, VERSION);
    assert.equal(j0.storage, "SWAPRAIL_KV");
    assert.equal(j0.freeChecks.total, 0);
    assert.equal(j0.paidCalls.total, 0);
    assert.match(j0.note, /Real counters only/);

    const q = () => worker.fetch(new Request("https://swaprail.test/v1/quote?chain=base&tokenIn=native&tokenOut=" + USDC_BASE + "&amountIn=1000000000000000", { headers: { "cf-connecting-ip": "203.0.113.7" } }), envKv);
    assert.equal((await q()).status, 200);
    assert.equal((await q()).status, 200); // same IP within a minute: de-duplicated
    const b = await worker.fetch(new Request("https://swaprail.test/v1/build", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" }, body: JSON.stringify({ chain: "base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000000000000000", sender: SENDER }) }), envKv);
    assert.equal(b.status, 200);
    // failed free check is not counted
    const bad = await worker.fetch(new Request("https://swaprail.test/v1/quote?chain=nope", { headers: { "cf-connecting-ip": "203.0.113.8" } }), envKv);
    assert.equal(bad.status, 400);

    // unpaid 402 challenge is not counted
    assert.equal((await worker.fetch(new Request("https://swaprail.test/v1/encode-call", { method: "POST" }), envKv)).status, 402);

    const enc = (headers) => worker.fetch(new Request("https://swaprail.test/v1/encode-call", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ chain: "base", op: "erc20_approve", token: USDC_BASE, spender: ROUTER, amount: "1000" }) }), envKv);
    const paid = await enc({ "payment-signature": MOCK_SIG });
    assert.equal(paid.status, 200, await paid.clone().text());

    const buy = await worker.fetch(new Request("https://swaprail.test/v1/credit-pass", { method: "POST", headers: { "content-type": "application/json", "payment-signature": MOCK_SIG }, body: "{}" }), envKv);
    assert.equal(buy.status, 200);
    const key = (await buy.json()).apiKey;
    assert.equal((await enc({ "X-SwapRail-Key": key })).status, 200);

    const j = await (await worker.fetch(new Request("https://swaprail.test/stats"), envKv)).json();
    assert.equal(j.freeChecks.quote, 1);
    assert.equal(j.freeChecks.build, 1);
    assert.equal(j.freeChecks.total, 2);
    assert.equal(j.paidCalls.x402Settled, 1);
    assert.equal(j.paidCalls.creditPassPurchases, 1);
    assert.equal(j.paidCalls.creditPassCharged, 1);
    assert.equal(j.paidCalls.total, 3);
    assert.deepEqual(j.byEndpoint["/v1/encode-call"], { x402: 1, creditPass: 1 });
    assert.ok(!JSON.stringify(j).includes("203.0.113"), "stats must not expose client IPs");
  } finally {
    globalThis.fetch = origFetch;
  }
  const noKv = await (await worker.fetch(new Request("https://swaprail.test/stats"), ENV)).json();
  assert.equal(noKv.storage, "unavailable");
});

test("v0.5.2: homepage, MCP server card, README and docs feature Credit Pass, Verified Provider, 6 paid endpoints, 10 chains, TxGuard and starter kits", async () => {
  const fs = await import("node:fs");
  const home = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  for (const needle of ["/v1/credit-pass", "600 credits", "X-SwapRail-Key", "https://x402-trust.com/provider/swaprail.aiutino-sfida.workers.dev", "/v1/encode-call", "/v1/token-price", "/v1/pro-quote", "/v1/token-prices", "/v1/safe-build", "scroll, zksync", "https://txguard.aiutino-sfida.workers.dev", "examples/starters"]) {
    assert.ok(home.includes(needle), "homepage missing " + needle);
  }
  const card = JSON.parse(fs.readFileSync(new URL("../public/.well-known/mcp/server-card.json", import.meta.url), "utf8"));
  assert.equal(card.serverInfo.version, VERSION);
  assert.equal(card.paidEndpoints.length, 7);
  assert.equal(card.chains.supported.length, 10);
  assert.equal(card.verification.x402Trust.status, "verified-provider");
  assert.equal(card.companion.txguard, "https://txguard.app");
  assert.match(card.authentication.optionalPayment.creditPassDetails.price, /600 credits/);
  const readme = fs.readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.ok(readme.includes("examples/starters/"));
  const docs = await (await worker.fetch(new Request("https://swaprail.test/docs"), ENV)).text();
  assert.ok(docs.includes("examples/starters/base-safe-swap-bot-ts"));
  assert.ok(docs.includes("v" + VERSION));
  for (const f of ["base-safe-swap-bot-ts/src/bot.ts", "base-safe-swap-bot-py/bot.py", "mcp-agent-configs/cursor-mcp.json"]) {
    assert.ok(fs.existsSync(new URL("../examples/starters/" + f, import.meta.url)), "missing starter " + f);
  }
});

test("v0.5.3: GET /mcp and GET /mcp/ return 200 JSON MCP discovery; POST /mcp unchanged", async () => {
  for (const path of ["/mcp", "/mcp/"]) {
    for (const method of ["GET", "HEAD"]) {
      const res = await worker.fetch(new Request("https://swaprail.test" + path, { method }), ENV);
      assert.equal(res.status, 200, method + " " + path);
      assert.match(res.headers.get("content-type"), /application\/json/);
      if (method === "HEAD") continue;
      const d = await res.json();
      assert.equal(d.service, "SwapRail");
      assert.equal(d.version, VERSION);
      assert.equal(d.transport, "streamable-http");
      assert.equal(d.endpoint, "https://swaprail.test/mcp");
      assert.equal(d.toolsCount, 11);
      assert.equal(d.tools.length, 11);
      assert.ok(d.tools.includes("swap_quote"));
      assert.equal(d.serverCard, "https://swaprail.test/.well-known/mcp/server-card.json");
      assert.equal(d.x402.version, 2);
      assert.equal(d.docs, "https://swaprail.test/docs");
    }
  }
  const post = await worker.fetch(new Request("https://swaprail.test/mcp", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })
  }), ENV);
  assert.equal(post.status, 200);
  assert.equal((await post.json()).result.tools.length, 11);
});
