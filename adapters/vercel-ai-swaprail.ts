/**
 * SwapRail Tool Set for Vercel AI SDK (ai)
 *
 * Works with both:
 *  - Credit Pass: pass { apiKey: "srk_..." } -> sends X-SwapRail-Key header (1-5 cr/call)
 *  - x402 v2: pass { fetchFn }, using wrapFetchWithPayment(fetch, client); see /docs for the x402Client setup
 */

export interface VercelSwapRailConfig {
  baseUrl?: string;
  apiKey?: string;
  fetchFn?: typeof fetch;
}

export interface SwapRailToolDef<TInput = Record<string, unknown>, TOutput = unknown> {
  description: string;
  parameters: Record<string, unknown>;
  execute: (input: TInput) => Promise<TOutput>;
}

export function createSwapRailTools(config: VercelSwapRailConfig = {}) {
  const baseUrl = (config.baseUrl || "https://swaprail.aiutino-sfida.workers.dev").replace(/\/+$/, "");
  const fetchFn = config.fetchFn || globalThis.fetch.bind(globalThis);

  const headers = (): Record<string, string> => {
    const h: Record<string, string> = { "content-type": "application/json" };
    if (config.apiKey) h["X-SwapRail-Key"] = config.apiKey;
    return h;
  };

  async function callPost(path: string, body: Record<string, unknown>) {
    const res = await fetchFn(baseUrl + path, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`SwapRail ${path} failed (${res.status}): ${JSON.stringify(data)}`);
    return data;
  }

  const swapQuote: SwapRailToolDef = {
    description: "Get a free best-price EVM token swap quote across 10 chains (base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll, zksync).",
    parameters: {
      type: "object",
      required: ["tokenIn", "tokenOut", "amountIn"],
      properties: {
        chain: { type: "string", default: "base" },
        tokenIn: { type: "string" },
        tokenOut: { type: "string" },
        amountIn: { type: "string" },
        precheck: { type: "boolean", default: false }
      }
    },
    execute: (input) => callPost("/v1/quote", { chain: "base", ...input })
  };

  const swapSafeBuild: SwapRailToolDef = {
    description: "Build TxGuard-verified unsigned EVM swap calldata ($0.005 USDC or 5 credits). Automatically omits unsignedTx if TxGuard detects a honeypot or BLOCK risk.",
    parameters: {
      type: "object",
      required: ["tokenIn", "tokenOut", "amountIn", "sender"],
      properties: {
        chain: { type: "string", default: "base" },
        tokenIn: { type: "string" },
        tokenOut: { type: "string" },
        amountIn: { type: "string" },
        sender: { type: "string" },
        recipient: { type: "string" },
        slippageBps: { type: "integer", default: 50 }
      }
    },
    execute: (input) => callPost("/v1/safe-build", { chain: "base", ...input })
  };

  const swapTokenPrices: SwapRailToolDef = {
    description: "Batch live USD + DEX spot prices, 24h change & liquidity depth for up to 20 ERC-20 tokens across 10 EVM chains ($0.005 USDC or 5 credits).",
    parameters: {
      type: "object",
      required: ["tokens"],
      properties: {
        chain: { type: "string", default: "base" },
        tokens: { type: "array", items: { type: "string" } },
        includeDex: { type: "boolean", default: true }
      }
    },
    execute: (input) => callPost("/v1/token-prices", { chain: "base", ...input })
  };

  const swapEncodeCall: SwapRailToolDef = {
    description: "Deterministic <50ms EVM ABI calldata encoder for DeFi ops (erc20_approve, erc20_revoke, erc20_transfer, weth_wrap, weth_unwrap, permit2_approve, erc721_setApprovalForAll, custom) ($0.001 USDC or 1 credit).",
    parameters: {
      type: "object",
      required: ["op"],
      properties: {
        chain: { type: "string", default: "base" },
        op: { type: "string" },
        token: { type: "string" },
        spender: { type: "string" },
        amount: { type: "string" },
        signature: { type: "string" },
        args: { type: "array" }
      }
    },
    execute: (input) => callPost("/v1/encode-call", { chain: "base", ...input })
  };

  const swapCreditBalance: SwapRailToolDef = {
    description: "Check remaining credits and expiry for the configured X-SwapRail-Key Credit Pass.",
    parameters: { type: "object", properties: {} },
    execute: async () => {
      const res = await fetchFn(baseUrl + "/v1/credit-balance", { method: "GET", headers: headers() });
      const data = await res.json();
      if (!res.ok) throw new Error(`SwapRail /v1/credit-balance failed (${res.status}): ${JSON.stringify(data)}`);
      return data;
    }
  };

  return { swapQuote, swapSafeBuild, swapTokenPrices, swapEncodeCall, swapCreditBalance };
}
