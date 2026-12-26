/**
 * SwapRail Action Provider for Coinbase AgentKit
 *
 * Supports both:
 *  1. Prepaid Credit Pass (X-SwapRail-Key: srk_...) — zero per-call wallet signing
 *  2. Per-call x402 v2 micropayments via custom fetchFn (e.g. wrapFetchWithPayment from @x402/fetch)
 */

export interface SwapRailProviderConfig {
  baseUrl?: string;
  apiKey?: string;
  fetchFn?: typeof fetch;
}

export interface SwapQuoteInput {
  chain?: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  precheck?: boolean;
}

export interface SafeBuildInput {
  chain?: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  sender: string;
  recipient?: string;
  slippageBps?: number;
}

export interface TokenPricesInput {
  chain?: string;
  tokens: Array<string | { chain?: string; token: string }>;
  includeDex?: boolean;
}

export interface EncodeCallInput {
  chain?: string;
  op: string;
  token?: string;
  spender?: string;
  recipient?: string;
  amount?: string;
  expiration?: string;
  approved?: boolean;
  signature?: string;
  args?: unknown[];
  to?: string;
  value?: string;
}

export class SwapRailActionProvider {
  public readonly name = "swaprail";
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: SwapRailProviderConfig = {}) {
    this.baseUrl = (config.baseUrl || "https://swaprail.aiutino-sfida.workers.dev").replace(/\/+$/, "");
    this.apiKey = config.apiKey;
    this.fetchFn = config.fetchFn || globalThis.fetch.bind(globalThis);
  }

  supportsNetwork(): boolean {
    return true;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) h["X-SwapRail-Key"] = this.apiKey;
    return h;
  }

  private async post<T = Record<string, unknown>>(path: string, body: unknown): Promise<T> {
    const res = await this.fetchFn(this.baseUrl + path, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`SwapRail ${path} HTTP ${res.status}: ${JSON.stringify(data)}`);
    }
    return data as T;
  }

  async swapQuote(input: SwapQuoteInput) {
    return this.post("/v1/quote", { chain: "base", ...input });
  }

  async swapProQuote(input: SwapQuoteInput) {
    return this.post("/v1/pro-quote", { chain: "base", ...input });
  }

  async swapSafeBuild(input: SafeBuildInput) {
    return this.post("/v1/safe-build", { chain: "base", ...input });
  }

  async swapTokenPrices(input: TokenPricesInput) {
    return this.post("/v1/token-prices", { chain: "base", ...input });
  }

  async swapEncodeCall(input: EncodeCallInput) {
    return this.post("/v1/encode-call", { chain: "base", ...input });
  }

  async buyCreditPass(existingKey?: string) {
    return this.post("/v1/credit-pass", existingKey ? { existingKey } : {});
  }

  async creditBalance() {
    const res = await this.fetchFn(this.baseUrl + "/v1/credit-balance", {
      method: "GET",
      headers: this.headers()
    });
    const data = await res.json();
    if (!res.ok) throw new Error(`SwapRail /v1/credit-balance HTTP ${res.status}: ${JSON.stringify(data)}`);
    return data;
  }

  getActions() {
    return [
      { name: "swaprail_quote", description: "Free best-price EVM swap quote across 10 chains", invoke: (args: SwapQuoteInput) => this.swapQuote(args) },
      { name: "swaprail_pro_quote", description: "x402 ($0.002 / 2 cr) swap quote + live TxGuard safety verdict", invoke: (args: SwapQuoteInput) => this.swapProQuote(args) },
      { name: "swaprail_safe_build", description: "x402 ($0.005 / 5 cr) TxGuard-verified unsigned swap calldata", invoke: (args: SafeBuildInput) => this.swapSafeBuild(args) },
      { name: "swaprail_token_prices", description: "x402 ($0.005 / 5 cr) batch USD + DEX spot prices for up to 20 tokens", invoke: (args: TokenPricesInput) => this.swapTokenPrices(args) },
      { name: "swaprail_encode_call", description: "x402 ($0.001 / 1 cr) deterministic <50ms EVM ABI calldata encoder", invoke: (args: EncodeCallInput) => this.swapEncodeCall(args) },
      { name: "swaprail_credit_balance", description: "Check remaining SwapRail Credit Pass balance", invoke: () => this.creditBalance() }
    ];
  }
}

export function swapRailActionProvider(config: SwapRailProviderConfig = {}) {
  return new SwapRailActionProvider(config);
}
