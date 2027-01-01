// SwapRail A2A JSON-RPC 2.0 + Google A2A x402 Extension v0.1
import { VERSION, TXGUARD_BASE, recordFreeCheck } from "./index.js";

export const A2A_X402_EXT_URI = "https://github.com/google-agentic-commerce/a2a-x402/blob/main/spec/v0.1";

const SUPPORTED_MODES = new Set(["application/json", "text/plain"]);
const MAX_STORED_TASKS = 200;
const TASK_STORE = new Map();

function saveTask(task) {
  if (!task || !task.id) return;
  if (TASK_STORE.size >= MAX_STORED_TASKS && !TASK_STORE.has(task.id)) {
    const oldest = TASK_STORE.keys().next().value;
    if (oldest !== undefined) TASK_STORE.delete(oldest);
  }
  TASK_STORE.set(task.id, task);
}

export const A2A_SKILLS = [
  {
    id: "swap_quote",
    name: "Swap Quote (Free)",
    description: "Best-price swap quote across 100+ DEXs on 10 EVM chains with optional TxGuard token safety precheck.",
    tags: ["swap", "dex", "quote", "defi", "free"],
    examples: ["Quote swapping 0.01 ETH to USDC on Base"]
  },
  {
    id: "swap_build",
    name: "Swap Build (Free)",
    description: "Unsigned non-custodial swap transaction + ERC-20 approval with optional TxGuard tx simulation precheck.",
    tags: ["swap", "dex", "transaction", "defi", "free"],
    examples: ["Build unsigned swap calldata for 0.01 ETH to USDC on Base"]
  },
  {
    id: "swap_chains",
    name: "Supported Chains (Free)",
    description: "List all 10 supported EVM chains, chain IDs, canonical USDC addresses, and fee configuration.",
    tags: ["chains", "evm", "defi", "free"],
    examples: ["List all EVM chains supported by SwapRail"]
  },
  {
    id: "swap_encode_call",
    name: "EVM Calldata Encoder (x402 $0.001 / 1 cr)",
    description: "x402 ($0.001 Base USDC or 1 credit): Deterministic <50ms EVM ABI calldata encoder for erc20_approve, erc20_revoke, erc20_transfer, weth_wrap, weth_unwrap, permit2_approve, erc721_setApprovalForAll, or custom signature+args.",
    tags: ["x402", "abi", "calldata", "evm", "defi"],
    examples: ["Encode an ERC-20 revoke calldata for USDC on Base"]
  },
  {
    id: "swap_token_price",
    name: "Token Price & Liquidity (x402 $0.002 / 2 cr)",
    description: "x402 ($0.002 Base USDC or 2 credits): Multi-chain live DEX spot price + DeFiLlama USD value + liquidity/impact check.",
    tags: ["x402", "price", "dex", "defi", "evm"],
    examples: ["Get live DEX spot price and liquidity status for ETH on Base"]
  },
  {
    id: "swap_token_prices",
    name: "Batch Token Prices (x402 $0.005 / 5 cr)",
    description: "x402 ($0.005 Base USDC or 5 credits): Batch live USD + DEX spot prices & 24h change for up to 20 ERC-20 tokens across 10 EVM chains.",
    tags: ["x402", "prices", "batch", "defi", "evm"],
    examples: ["Batch price 5 tokens across Base and Arbitrum"]
  },
  {
    id: "swap_pro_quote",
    name: "Pro Quote + TxGuard Safety (x402 $0.002 / 2 cr)",
    description: "x402 ($0.002 Base USDC or 2 credits): Best-route swap quote + automatic live TxGuard safety verdict + gas & slippage guidance.",
    tags: ["x402", "swap", "quote", "security", "evm"],
    examples: ["Get pro swap quote with TxGuard safety check on Base"]
  },
  {
    id: "swap_safe_build",
    name: "Safe Swap Build + TxGuard (x402 $0.005 / 5 cr)",
    description: "x402 ($0.005 Base USDC or 5 credits): Unsigned swap calldata + live TxGuard pre-sign simulation & honeypot verdict; omits unsignedTx if BLOCK.",
    tags: ["x402", "swap", "calldata", "security", "evm"],
    examples: ["Build TxGuard-verified swap calldata on Base"]
  },
  {
    id: "swap_starter_pass",
    name: "Starter Credit Pass (x402 $0.10 = 50 cr)",
    description: "x402 ($0.10 Base USDC): Mint or top up an X-SwapRail-Key Starter Credit Pass (50 credits, 90-day TTL; x402-fetch v1 default-maxValue compatible) usable across all 5 micro-endpoints without per-call signing.",
    tags: ["x402", "credits", "prepaid", "starter", "api-key", "defi"],
    examples: ["Buy a 50-credit SwapRail Starter Pass for $0.10 USDC on Base"]
  },
  {
    id: "swap_credit_pass",
    name: "Prepaid Credit Pass (x402 $1.00 = 600 cr)",
    description: "x402 ($1.00 Base USDC): Mint or top up an X-SwapRail-Key Credit Pass (600 credits, 90-day TTL) usable across all 5 micro-endpoints without per-call signing.",
    tags: ["x402", "credits", "prepaid", "api-key", "defi"],
    examples: ["Buy a 600-credit SwapRail Credit Pass for $1.00 USDC on Base"]
  }
];

const VALID_SKILLS = new Set(A2A_SKILLS.map((s) => s.id));

export function buildA2aDiscovery(origin) {
  return {
    service: "SwapRail",
    version: VERSION,
    protocol: "A2A JSON-RPC 2.0",
    endpoint: origin + "/a2a",
    agentCard: origin + "/.well-known/agent-card.json",
    methods: [
      "message/send",
      "SendMessage",
      "tasks/get",
      "GetTask",
      "tasks/cancel",
      "CancelTask",
      "tasks/list",
      "ListTasks",
      "agent/getAuthenticatedExtendedCard"
    ],
    skills: A2A_SKILLS.map((s) => s.id),
    skillsCount: A2A_SKILLS.length,
    x402Extension: A2A_X402_EXT_URI,
    starterPass: { endpoint: origin + "/v1/starter-pass", header: "X-SwapRail-Key", credits: 50, priceUsd: "0.10" },
    creditPass: { endpoint: origin + "/v1/credit-pass", header: "X-SwapRail-Key", credits: 600, priceUsd: "1.00" },
    stats: origin + "/stats",
    docs: origin + "/docs"
  };
}

export function buildAgentCard(origin) {
  return {
    name: "SwapRail",
    description: "Non-custodial best-price EVM token swaps, ultra-fast ABI calldata encoding, batch token pricing, prepaid Credit Pass, and micro-priced x402 v2 DeFi endpoints across 10 chains for AI agents. MCP + A2A + REST + x402, live TxGuard pre-sign safety.",
    url: origin + "/a2a",
    version: VERSION,
    protocolVersion: "0.3.0",
    documentationUrl: origin + "/docs",
    x402Discovery: origin + "/.well-known/x402",
    securityTxt: "https://swaprail.txguard.app/.well-known/security.txt",
    iconUrl: origin + "/logo-400.png",
    provider: {
      organization: "SwapRail",
      url: "https://github.com/idioma/swaprail"
    },
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
      extensions: [
        {
          uri: A2A_X402_EXT_URI,
          description: "Google A2A x402 Extension v0.1 for Base USDC micropayments on paid SwapRail DeFi skills.",
          required: false
        }
      ]
    },
    defaultInputModes: ["application/json", "text/plain"],
    defaultOutputModes: ["application/json", "text/plain"],
    skills: A2A_SKILLS,
    companionAgents: [
      { name: "TxGuard", agentCard: TXGUARD_BASE + "/.well-known/agent-card.json" }
    ]
  };
}

function extractSkillAndArgs(params) {
  const msg = params?.message || {};
  const parts = Array.isArray(msg.parts) ? msg.parts : [];
  let skill = params?.skill || msg?.metadata?.skill || null;
  let args = {};

  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    const kind = part.kind || part.type;
    if (kind === "data" && part.data && typeof part.data === "object") {
      if (part.data.skill && typeof part.data.skill === "string") skill = part.data.skill;
      const { skill: _s, ...rest } = part.data;
      args = { ...args, ...rest };
    } else if (kind === "text" && typeof part.text === "string") {
      const t = part.text.trim();
      if (t.startsWith("{")) {
        try {
          const parsed = JSON.parse(t);
          if (parsed && typeof parsed === "object") {
            if (parsed.skill && typeof parsed.skill === "string") skill = parsed.skill;
            const { skill: _s, ...rest } = parsed;
            args = { ...args, ...rest };
          }
        } catch {
          // treat as natural language below
        }
      }
      if (!skill) {
        const lower = t.toLowerCase();
        if (lower.includes("credit") && lower.includes("pass")) skill = "swap_credit_pass";
        else if (lower.includes("encode") || lower.includes("approve") || lower.includes("revoke") || lower.includes("calldata")) skill = "swap_encode_call";
        else if (lower.includes("prices") || lower.includes("batch")) skill = "swap_token_prices";
        else if (lower.includes("price")) skill = "swap_token_price";
        else if (lower.includes("safe") && lower.includes("build")) skill = "swap_safe_build";
        else if (lower.includes("pro") && lower.includes("quote")) skill = "swap_pro_quote";
        else if (lower.includes("build")) skill = "swap_build";
        else if (lower.includes("quote")) skill = "swap_quote";
        else if (lower.includes("chain")) skill = "swap_chains";
      }
    }
  }

  if (!skill) skill = "swap_chains";
  return { skill, args };
}

function extractA2aPayment(req, params, args) {
  const msgMeta = params?.message?.metadata || {};
  const topMeta = params?.metadata || {};
  const fromMeta = msgMeta["x402.payment.payload"] || topMeta["x402.payment.payload"] || args?.x402_payment;
  const creditKey = req.headers.get("x-swaprail-key")
    || ((req.headers.get("authorization") || "").match(/^Bearer\s+(srk_\S+)$/i)?.[1])
    || msgMeta["swaprail.apiKey"]
    || topMeta["swaprail.apiKey"]
    || args?.apiKey
    || args?.swaprail_key
    || null;
  if (fromMeta) return { sig2: typeof fromMeta === "string" ? fromMeta : JSON.stringify(fromMeta), sig1: null, creditKey };
  const sig2 = req.headers.get("payment-signature");
  const sig1 = req.headers.get("x-payment");
  return { sig2, sig1, creditKey };
}

function makeId(prefix) {
  return prefix + "-" + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
}

function checkContentTypes(req, params) {
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  if (ct && !ct.includes("application/json")) {
    return "ContentTypeNotSupportedError: unsupported Content-Type '" + ct + "'; expected application/json";
  }
  const accepted = params?.configuration?.acceptedOutputModes;
  if (Array.isArray(accepted) && accepted.length > 0) {
    const okMode = accepted.some((m) => SUPPORTED_MODES.has(String(m).toLowerCase()));
    if (!okMode) {
      return "ContentTypeNotSupportedError: none of acceptedOutputModes [" + accepted.join(", ") + "] are supported (supported: application/json, text/plain)";
    }
  }
  const parts = params?.message?.parts;
  if (Array.isArray(parts)) {
    for (const part of parts) {
      const kind = part?.kind || part?.type;
      if (kind === "file") {
        const mime = String(part?.file?.mimeType || part?.mimeType || "").toLowerCase();
        if (!SUPPORTED_MODES.has(mime)) {
          return "ContentTypeNotSupportedError: file part mimeType '" + (mime || "unknown") + "' is not supported";
        }
      }
    }
  }
  return null;
}

export async function handleA2a(req, env, origin, deps) {
  const { J, X402_RES, handlePaid, quote, build, listChains } = deps;
  const ctHeader = (req.headers.get("content-type") || "").toLowerCase();
  if (ctHeader && !ctHeader.includes("application/json")) {
    return J({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32005, message: "ContentTypeNotSupportedError: unsupported Content-Type '" + ctHeader + "'; expected application/json" }
    }, 415);
  }

  const m = await req.json().catch(() => null);
  if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") {
    return J({ jsonrpc: "2.0", id: m?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } }, 400);
  }
  const ok = (result) => J({ jsonrpc: "2.0", id: m.id ?? null, result });
  const rpcErr = (code, message, data) => J({ jsonrpc: "2.0", id: m.id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) } });

  if (m.method === "agent/getAuthenticatedExtendedCard") {
    return ok(buildAgentCard(origin));
  }
  if (m.method === "tasks/get" || m.method === "GetTask") {
    const id = m.params?.id;
    if (!id) return rpcErr(-32602, "params.id is required");
    const task = TASK_STORE.get(id);
    if (!task) return rpcErr(-32001, "TaskNotFoundError: task not found: " + id);
    return ok(task);
  }
  if (m.method === "tasks/cancel" || m.method === "CancelTask") {
    const id = m.params?.id;
    if (!id) return rpcErr(-32602, "params.id is required");
    const task = TASK_STORE.get(id);
    if (!task) return rpcErr(-32001, "TaskNotFoundError: task not found: " + id);
    const canceled = {
      ...task,
      status: { state: "canceled", timestamp: new Date().toISOString() }
    };
    TASK_STORE.set(id, canceled);
    return ok(canceled);
  }
  if (m.method === "tasks/list" || m.method === "ListTasks") {
    const contextId = m.params?.contextId;
    const statusFilter = m.params?.status;
    const pageSize = Math.min(Math.max(Number(m.params?.pageSize) || 50, 1), 100);
    let tasks = [...TASK_STORE.values()].reverse();
    if (contextId) tasks = tasks.filter((t) => t.contextId === contextId);
    if (statusFilter) tasks = tasks.filter((t) => t.status?.state === statusFilter);
    const totalSize = tasks.length;
    const page = tasks.slice(0, pageSize);
    return ok({
      tasks: page,
      nextPageToken: "",
      pageSize,
      totalSize
    });
  }

  if (m.method !== "message/send" && m.method !== "SendMessage") {
    return rpcErr(-32601, "Method not found: " + m.method);
  }

  const params = m.params || {};
  const ctErr = checkContentTypes(req, params);
  if (ctErr) return rpcErr(-32005, ctErr);

  const taskId = params?.id || params?.message?.taskId || makeId("task");
  const contextId = params?.contextId || params?.message?.contextId || makeId("ctx");
  const { skill, args } = extractSkillAndArgs(params);

  if (!VALID_SKILLS.has(skill)) {
    return rpcErr(-32602, "Unknown skill: " + skill + ". Supported: " + [...VALID_SKILLS].join(", "));
  }

  const paidMap = {
    swap_token_price: X402_RES.tokenPrice,
    swap_token_prices: X402_RES.tokenPrices,
    swap_pro_quote: X402_RES.proQuote,
    swap_safe_build: X402_RES.safeBuild,
    swap_encode_call: X402_RES.encodeCall,
    swap_credit_pass: X402_RES.creditPass
  };

  const R = paidMap[skill];
  if (R) {
    const { sig2, sig1, creditKey } = extractA2aPayment(req, params, args);
    const resp = await handlePaid(env, origin, args, sig2, sig1, R, creditKey);
    const data = await resp.json();
    const ts = new Date().toISOString();

    if (resp.status === 402) {
      const pr = data.paymentRequired || data;
      const meta = {
        "x402.payment.status": "payment-required",
        "x402.payment.required": pr
      };
      const task = {
        id: taskId,
        contextId,
        kind: "task",
        status: {
          state: "input-required",
          timestamp: ts,
          message: {
            kind: "message",
            role: "agent",
            messageId: makeId("msg"),
            taskId,
            contextId,
            parts: [
              { kind: "text", text: "Payment required (" + R.priceLabel + ") for skill " + skill + ". Re-submit with metadata['x402.payment.payload'] or X-SwapRail-Key header." }
            ],
            metadata: meta
          }
        },
        metadata: meta
      };
      saveTask(task);
      return ok(task);
    }

    if (resp.status !== 200) {
      const task = {
        id: taskId,
        contextId,
        kind: "task",
        status: {
          state: "failed",
          timestamp: ts,
          message: {
            kind: "message",
            role: "agent",
            messageId: makeId("msg"),
            taskId,
            contextId,
            parts: [{ kind: "text", text: "Error: " + (data.error || "request failed") }, { kind: "data", data }]
          }
        },
        metadata: { "x402.payment.status": "payment-rejected" }
      };
      saveTask(task);
      return ok(task);
    }

    const receipt = data?.billing?.settlement || { success: true, method: data?.billing?.method || "credit-pass" };
    const meta = {
      "x402.payment.status": "payment-completed",
      "x402.payment.receipts": [receipt]
    };
    const task = {
      id: taskId,
      contextId,
      kind: "task",
      status: {
        state: "completed",
        timestamp: ts,
        message: {
          kind: "message",
          role: "agent",
          messageId: makeId("msg"),
          taskId,
          contextId,
          parts: [{ kind: "text", text: "Completed " + skill + " (" + (data?.billing?.method === "credit-pass" ? "Credit Pass" : "x402 settled") + ")." }],
          metadata: meta
        }
      },
      artifacts: [
        {
          artifactId: makeId("art"),
          name: skill + "_result",
          parts: [{ kind: "data", data }]
        }
      ],
      metadata: meta
    };
    saveTask(task);
    return ok(task);
  }

  // Free skills
  try {
    let result;
    if (skill === "swap_chains") result = listChains(env);
    else if (skill === "swap_quote") result = await quote(env, args, origin);
    else if (skill === "swap_build") result = await build(env, args, origin);
    if (skill === "swap_quote" || skill === "swap_build") await recordFreeCheck(env, req, skill === "swap_quote" ? "quote" : "build");
    const ts = new Date().toISOString();
    const task = {
      id: taskId,
      contextId,
      kind: "task",
      status: {
        state: "completed",
        timestamp: ts,
        message: {
          kind: "message",
          role: "agent",
          messageId: makeId("msg"),
          taskId,
          contextId,
          parts: [{ kind: "text", text: "Completed " + skill + "." }]
        }
      },
      artifacts: [
        {
          artifactId: makeId("art"),
          name: skill + "_result",
          parts: [{ kind: "data", data: result }]
        }
      ]
    };
    saveTask(task);
    return ok(task);
  } catch (e) {
    const task = {
      id: taskId,
      contextId,
      kind: "task",
      status: {
        state: "failed",
        timestamp: new Date().toISOString(),
        message: {
          kind: "message",
          role: "agent",
          messageId: makeId("msg"),
          taskId,
          contextId,
          parts: [{ kind: "text", text: "Error: " + String(e?.message || e) }]
        }
      }
    };
    saveTask(task);
    return ok(task);
  }
}
