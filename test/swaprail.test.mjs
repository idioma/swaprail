import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import worker, { VERSION, CHAINS, NATIVE, norm, TOOLS } from "../src/index.js";

const BASE_URL = "https://swaprail.aiutino-sfida.workers.dev";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SENDER = "0x1111111111111111111111111111111111111111";
const ROUTER = "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5";

const makeEnv = () => ({
  FEE_BPS: "15",
  FEE_RECEIVER: "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60",
  CLIENT_ID: "swaprail",
  ASSETS: {
    fetch: async (req) => {
      const u = new URL(req.url);
      if (u.pathname === "/.well-known/agent-card.json") {
        return new Response(JSON.stringify({ name: "SwapRail", version: VERSION }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response("not found", { status: 404 });
    }
  }
});

function withMockFetch(handler, fn) {
  const orig = globalThis.fetch;
  globalThis.fetch = handler;
  return Promise.resolve().then(fn).finally(() => { globalThis.fetch = orig; });
}

test("norm validates chains, native aliases, addresses, and amountIn", () => {
  const q = norm({ chain: "Base", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1000" });
  assert.equal(q.chain, "base");
  assert.equal(q.tokenIn, NATIVE);
  assert.equal(q.tokenOut, USDC_BASE);
  assert.equal(norm({ tokenIn: "ETH", tokenOut: USDC_BASE, amountIn: "1" }).tokenIn, NATIVE);
  assert.throws(() => norm({ chain: "solana", tokenIn: "native", tokenOut: USDC_BASE, amountIn: "1" }), /unsupported chain/);
  assert.throws(() => norm({ tokenIn: "bad", tokenOut: USDC_BASE, amountIn: "1" }), /0x addresses/);
  assert.throws(() => norm({ tokenIn: "native", tokenOut: USDC_BASE, amountIn: "0" }), /positive integer/);
  assert.throws(() => norm({ tokenIn: "native", tokenOut: USDC_BASE, amountIn: "-5" }), /positive integer/);
});

test("GET /health, /v1/info, /v1/chains, /openapi.json, /apis.json, /.well-known/apis.json, /.well-known/agent.json", async () => {
  const env = makeEnv();
  const health = await (await worker.fetch(new Request(BASE_URL + "/health"), env)).json();
  assert.equal(health.ok, true);
  assert.equal(health.version, VERSION);

  const info = await (await worker.fetch(new Request(BASE_URL + "/v1/info"), env)).json();
  assert.equal(info.name, "SwapRail");
  assert.equal(info.version, VERSION);
  assert.equal(info.feeBps, 15);
  assert.equal(info.chains.length, 10);
  assert.ok(info.openapi.endsWith("/openapi.json"));
  assert.ok(info.apisJson.endsWith("/apis.json"));
  assert.ok(info.txguard.verdict.includes("txguard.aiutino-sfida.workers.dev"));

  const chains = await (await worker.fetch(new Request(BASE_URL + "/v1/chains"), env)).json();
  assert.equal(chains.chains.length, Object.keys(CHAINS).length);
  assert.equal(chains.chains.find((c) => c.name === "base").chainId, 8453);

  const openapi = await (await worker.fetch(new Request(BASE_URL + "/openapi.json"), env)).json();
  assert.equal(openapi.openapi, "3.1.0");
  assert.ok(openapi.paths["/v1/quote"]);
  assert.ok(openapi.paths["/v1/build"]);
  assert.ok(openapi.paths["/mcp"]);

  const apis1 = await (await worker.fetch(new Request(BASE_URL + "/apis.json"), env)).json();
  const apis2 = await (await worker.fetch(new Request(BASE_URL + "/.well-known/apis.json"), env)).json();
  assert.equal(apis1.specificationVersion, "0.18");
  assert.deepEqual(apis1, apis2);
  assert.ok(apis1.apis[0].properties.some((p) => p.type === "MCP"));

  const agentAlias = await worker.fetch(new Request(BASE_URL + "/.well-known/agent.json"), env);
  assert.equal(agentAlias.status, 200);
  assert.equal((await agentAlias.json()).name, "SwapRail");

  const opt = await worker.fetch(new Request(BASE_URL + "/v1/quote", { method: "OPTIONS" }), env);
  assert.equal(opt.status, 200);
  assert.equal(opt.headers.get("access-control-allow-origin"), "*");
});

test("GET /v1/quote returns net quote, TxGuard safety links, and optional precheck", async () => {
  const env = makeEnv();
  let txGuardCalled = false;
  await withMockFetch(async (url) => {
    const s = String(url);
    if (s.includes("aggregator-api.kyberswap.com")) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          routerAddress: ROUTER,
          routeSummary: {
            tokenIn: NATIVE, tokenOut: USDC_BASE, amountIn: "1000000000000000",
            amountOut: "3200000", amountInUsd: "3.21", amountOutUsd: "3.20", gasUsd: "0.01"
          }
        }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (s.includes("txguard.aiutino-sfida.workers.dev/v1/token-check")) {
      txGuardCalled = true;
      return new Response(JSON.stringify({ verdict: "SAFE", score: 5 }), { status: 200, headers: { "content-type": "application/json" } });
    }
    throw new Error("unexpected fetch: " + s);
  }, async () => {
    const res = await worker.fetch(new Request(BASE_URL + "/v1/quote?chain=base&tokenIn=native&tokenOut=" + USDC_BASE + "&amountIn=1000000000000000&precheck=true"), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.chain, "base");
    assert.equal(j.feeBps, 15);
    assert.equal(j.amountOut, "3200000");
    assert.equal(j.safety.provider, "TxGuard");
    assert.equal(txGuardCalled, true);
    assert.equal(j.precheck.ok, true);
    assert.equal(j.precheck.result.verdict, "SAFE");
  });
});

test("POST /v1/build returns tx, ERC-20 approval, TxGuard preflight, and resilient precheck", async () => {
  const env = makeEnv();
  await withMockFetch(async (url) => {
    const s = String(url);
    if (s.includes("/api/v1/routes")) {
      return new Response(JSON.stringify({
        code: 0,
        data: { routerAddress: ROUTER, routeSummary: { tokenIn: USDC_BASE, tokenOut: NATIVE, amountIn: "1000000", amountOut: "300000000000000" } }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (s.includes("/api/v1/route/build")) {
      return new Response(JSON.stringify({
        code: 0,
        data: { routerAddress: ROUTER, data: "0xdeadbeef", amountIn: "1000000", amountOut: "300000000000000", amountOutUsd: "0.99" }
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (s.includes("txguard.aiutino-sfida.workers.dev/v1/verdict")) {
      throw new Error("simulated network timeout");
    }
    throw new Error("unexpected fetch: " + s);
  }, async () => {
    const res = await worker.fetch(new Request(BASE_URL + "/v1/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chain: "base", tokenIn: USDC_BASE, tokenOut: "native", amountIn: "1000000", sender: SENDER, precheck: true })
    }), env);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.tx.to, ROUTER);
    assert.equal(j.tx.value, "0");
    assert.equal(j.approval.token, USDC_BASE);
    assert.equal(j.approval.spender, ROUTER);
    assert.equal(j.preflight.provider, "TxGuard");
    assert.equal(j.precheck.ok, false);
    assert.match(j.precheck.error, /simulated network timeout/);
  });
});

test("POST /mcp handles initialize, ping, notifications, tools/list, and tools/call swap_chains", async () => {
  const env = makeEnv();
  const postMcp = (body) => worker.fetch(new Request(BASE_URL + "/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env);

  const init = await (await postMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).json();
  assert.equal(init.result.serverInfo.name, "swaprail");
  assert.equal(init.result.serverInfo.version, VERSION);

  const notif = await postMcp({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(notif.status, 202);

  const list = await (await postMcp({ jsonrpc: "2.0", id: 2, method: "tools/list" })).json();
  assert.equal(list.result.tools.length, TOOLS.length);
  assert.deepEqual(list.result.tools.map((t) => t.name), ["swap_quote", "swap_build", "swap_chains"]);

  const call = await (await postMcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "swap_chains", arguments: {} } })).json();
  assert.equal(call.result.structuredContent.chains.length, 10);
  assert.equal(call.result.structuredContent.feeBps, 15);

  const bad = await (await postMcp({ jsonrpc: "2.0", id: 4, method: "unknown/method" })).json();
  assert.equal(bad.error.code, -32601);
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
  assert.equal(lines[1].result.tools.length, 3);
});
