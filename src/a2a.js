// SwapRail A2A JSON-RPC 2.0 + Google A2A x402 Extension v0.1
import { VERSION, TXGUARD_BASE } from "./index.js";

export const A2A_X402_EXT_URI = "https://github.com/google-agentic-commerce/a2a-x402/blob/main/spec/v0.1";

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
    name: "EVM Calldata Encoder (x402 $0.001)",
    description: "x402 ($0.001 Base USDC): Deterministic <50ms EVM ABI calldata encoder for erc20_approve, erc20_revoke, erc20_transfer, weth_wrap, weth_unwrap, permit2_approve, erc721_setApprovalForAll, or custom signature+args.",
    tags: ["x402", "abi", "calldata", "evm", "defi"],
    examples: ["Encode an ERC-20 revoke calldata for USDC on Base"]
  },
  {
    id: "swap_token_price",
    name: "Token Price & Liquidity (x402 $0.002)",
    description: "x402 ($0.002 Base USDC): Multi-chain live DEX spot price + DeFiLlama USD value + liquidity/impact check.",
    tags: ["x402", "price", "dex", "defi", "evm"],
    examples: ["Get live DEX spot price and liquidity status for ETH on Base"]
  },
  {
    id: "swap_token_prices",
    name: "Batch Token Prices (x402 $0.005)",
    description: "x402 ($0.005 Base USDC): Batch live USD + DEX spot prices & 24h change for up to 20 ERC-20 tokens across 10 EVM chains.",
    tags: ["x402", "prices", "batch", "defi", "evm"],
    examples: ["Batch price 5 tokens across Base and Arbitrum"]
  },
  {
    id: "swap_pro_quote",
    name: "Pro Quote + TxGuard Safety (x402 $0.002)",
    description: "x402 ($0.002 Base USDC): Best-route swap quote + automatic live TxGuard safety verdict + gas & slippage guidance.",
    tags: ["x402", "swap", "quote", "security", "evm"],
    examples: ["Get pro swap quote with TxGuard safety check on Base"]
  },
  {
    id: "swap_safe_build",
    name: "Safe Swap Build + TxGuard (x402 $0.005)",
    description: "x402 ($0.005 Base USDC): Unsigned swap calldata + live TxGuard pre-sign simulation & honeypot verdict; omits unsignedTx if BLOCK.",
    tags: ["x402", "swap", "calldata", "security", "evm"],
    examples: ["Build TxGuard-verified swap calldata on Base"]
  }
];

export function buildAgentCard(origin) {
  return {
    name: "SwapRail",
    description: "Non-custodial best-price EVM token swaps, ultra-fast ABI calldata encoding, batch token pricing, and micro-priced x402 v2 DeFi endpoints across 10 chains for AI agents. MCP + A2A + REST + x402, live TxGuard pre-sign safety.",
    url: origin + "/a2a",
    version: VERSION,
    protocolVersion: "0.3.0",
    documentationUrl: origin + "/docs",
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

const VALID_SKILLS = new Set(A2A_SKILLS.map((s) => s.id));

function extractSkillAndArgs(params) {
  const msg = params?.message || {};
  const parts = Array.isArray(msg.parts) ? msg.parts : [];
  let skill = params?.skill || msg?.metadata?.skill || params?.metadata?.skill || null;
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
        if (lower.includes("encode") || lower.includes("approve") || lower.includes("revoke") || lower.includes("calldata")) skill = "swap_encode_call";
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
  if (fromMeta) return { sig2: typeof fromMeta === "string" ? fromMeta : JSON.stringify(fromMeta), sig1: null };
  const sig2 = req.headers.get("payment-signature");
  const sig1 = req.headers.get("x-payment");
  return { sig2, sig1 };
}

function makeId(prefix) {
  return prefix + "-" + (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
}

export async function handleA2a(req, env, origin, deps) {
  const { J, X402_RES, handlePaid, quote, build, listChains } = deps;
  const m = await req.json().catch(() => null);
  if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") {
    return J({ jsonrpc: "2.0", id: m?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } }, 400);
  }
  const ok = (result) => J({ jsonrpc: "2.0", id: m.id ?? null, result });
  const rpcErr = (code, message, data) => J({ jsonrpc: "2.0", id: m.id ?? null, error: { code, message, ...(data !== undefined ? { data } : {}) } });

  if (m.method === "agent/getAuthenticatedExtendedCard") {
    return ok(buildAgentCard(origin));
  }
  if (m.method === "tasks/get") {
    const id = m.params?.id;
    if (!id) return rpcErr(-32602, "params.id is required");
    return ok({
      id,
      contextId: m.params?.contextId || makeId("ctx"),
      kind: "task",
      status: { state: "completed", timestamp: new Date().toISOString() },
      note: "SwapRail A2A is stateless; tasks complete inline on message/send."
    });
  }
  if (m.method === "tasks/cancel") {
    const id = m.params?.id;
    if (!id) return rpcErr(-32602, "params.id is required");
    return ok({
      id,
      contextId: m.params?.contextId || makeId("ctx"),
      kind: "task",
      status: { state: "canceled", timestamp: new Date().toISOString() }
    });
  }

  if (m.method !== "message/send" && m.method !== "SendMessage") {
    return rpcErr(-32601, "Method not found: " + m.method);
  }

  const params = m.params || {};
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
    swap_encode_call: X402_RES.encodeCall
  };

  const R = paidMap[skill];
  if (R) {
    const { sig2, sig1 } = extractA2aPayment(req, params, args);
    const resp = await handlePaid(env, origin, args, sig2, sig1, R);
    const data = await resp.json();
    const ts = new Date().toISOString();

    if (resp.status === 402) {
      const pr = data.paymentRequired || data;
      const meta = {
        "x402.payment.status": "payment-required",
        "x402.payment.required": pr
      };
      return ok({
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
              { kind: "text", text: "Payment required (" + R.priceLabel + ") for skill " + skill + ". Re-submit with metadata['x402.payment.payload'] and x402.payment.status='payment-submitted'." }
            ],
            metadata: meta
          }
        },
        metadata: meta
      });
    }

    if (resp.status !== 200) {
      return ok({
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
      });
    }

    const receipt = data?.billing?.settlement || { success: true };
    const meta = {
      "x402.payment.status": "payment-completed",
      "x402.payment.receipts": [receipt]
    };
    return ok({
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
          parts: [{ kind: "text", text: "Completed " + skill + " (x402 settled)." }],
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
    });
  }

  // Free skills
  try {
    let result;
    if (skill === "swap_chains") result = listChains(env);
    else if (skill === "swap_quote") result = await quote(env, args);
    else if (skill === "swap_build") result = await build(env, args);
    const ts = new Date().toISOString();
    return ok({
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
    });
  } catch (e) {
    return ok({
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
    });
  }
}
