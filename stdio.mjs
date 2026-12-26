#!/usr/bin/env node
// SwapRail local MCP server over stdio (newline-delimited JSON-RPC).
// Same implementation as the hosted Cloudflare Worker (src/index.js): it reuses the worker's /mcp handler,
// so tools, routing (KyberSwap aggregator) and the 0.15% service fee are identical.
// Hosted remote endpoint: https://swaprail.aiutino-sfida.workers.dev/mcp
import worker from "./src/index.js";

const env = {
  FEE_BPS: process.env.FEE_BPS || "15",
  FEE_RECEIVER: process.env.FEE_RECEIVER || "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60",
  PAY_TO: process.env.PAY_TO || "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60",
  CLIENT_ID: process.env.CLIENT_ID || "swaprail",
  ASSETS: { fetch: async () => new Response("not found", { status: 404 }) },
};

const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");

async function handle(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }); }
  const batch = Array.isArray(msg);
  const items = batch ? msg : [msg];
  const out = [];
  for (const m of items) {
    if (!m || typeof m !== "object" || typeof m.method !== "string") {
      if (m && m.id !== undefined) out.push({ jsonrpc: "2.0", id: m.id, error: { code: -32600, message: "invalid request" } });
      continue;
    }
    const isNotification = m.id === undefined || m.id === null;
    const req = new Request("https://swaprail.local/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(m) });
    let res;
    try { res = await worker.fetch(req, env); } catch (e) {
      if (!isNotification) out.push({ jsonrpc: "2.0", id: m.id, error: { code: -32603, message: String(e?.message || e) } });
      continue;
    }
    if (isNotification || res.status === 202) continue;
    const text = await res.text();
    try { out.push(JSON.parse(text)); } catch { out.push({ jsonrpc: "2.0", id: m.id, error: { code: -32603, message: "internal error" } }); }
  }
  if (!out.length) return;
  send(batch ? out : out[0]);
}

let buf = "";
let chain = Promise.resolve();
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (line) chain = chain.then(() => handle(line));
  }
});
process.stdin.on("end", () => { chain.then(() => process.exit(0)); });
