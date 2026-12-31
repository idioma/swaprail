// Discovery metadata for x402 Bazaar. Public 402 responses stay below proxy header limits; v2 payments carry the full declaration to the facilitator.
const SERVICE = "SwapRail";
export const DISCOVERY = {
  "/v1/encode-call": {
    "description": "SwapRail encodes unsigned EVM smart contract transaction calldata for AI agents across 10 chains. Supports ERC-20 token approvals, revoking allowances, token transfers, WETH wrapping and unwrapping, Permit2, ERC-721 NFT approvals and custom ABI functions. Returns the target address, encoded data and a ready-to-check unsigned transaction. Price: 0.001 USDC, or 0.003 USDC for up to 10 calls in one batch.",
    "short": "SwapRail ($0.001 USDC): EVM ABI calldata encoder for ERC-20 approvals, revokes, transfers, WETH, Permit2 and NFTs. Batch up to 10 calls for $0.003.",
    "fields": {
      "chain": {
        "type": "string",
        "default": "base",
        "description": "EVM chain: base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll or zksync. Default: base."
      },
      "op": {
        "type": "string",
        "enum": [
          "erc20_approve",
          "erc20_revoke",
          "erc20_transfer",
          "weth_wrap",
          "weth_unwrap",
          "permit2_approve",
          "erc721_setApprovalForAll",
          "custom"
        ],
        "description": "Operation to encode. If omitted and signature is present, a custom function is encoded."
      },
      "token": {
        "type": "string",
        "description": "ERC-20 token, wrapped native token or NFT collection address (0x)."
      },
      "spender": {
        "type": "string",
        "description": "Spender address (0x) for approvals and revocations, or operator for NFT approvals."
      },
      "amount": {
        "type": "string",
        "description": "Amount in the token's smallest unit, or 'max' for maximum ERC-20 or Permit2 approval."
      },
      "recipient": {
        "type": "string",
        "description": "Recipient address (0x) for erc20_transfer."
      },
      "operator": {
        "type": "string",
        "description": "Operator address (0x) for erc721_setApprovalForAll."
      },
      "signature": {
        "type": "string",
        "description": "Function signature for a custom call, for example balanceOf(address)."
      },
      "args": {
        "type": "array",
        "description": "Arguments for the custom function, in signature order."
      },
      "to": {
        "type": "string",
        "description": "Target contract address for a custom call, or alternative recipient for erc20_transfer."
      },
      "value": {
        "type": "string",
        "description": "Native coin value in wei for a custom call."
      },
      "calls": {
        "type": "array",
        "minItems": 1,
        "maxItems": 10,
        "description": "Batch alternative to op: 1-10 calls. 2-10 calls cost 0.003 USDC total.",
        "items": { "type": "object" }
      }
    },
    "addOutput": {
      "chainId": 8453,
      "signature": "approve(address,uint256)",
      "data": "0x095ea7b30000000000000000000000006131b5fae19ea4f9d964eac0408e4408b66337b50000000000000000000000000000000000000000000000000000000000000000",
      "decodedSummary": "Revoke ERC-20 allowance of 0x6131B5fae19EA4f9D964eAc0408E4408b66337b5 on token 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 (base) by setting allowance to 0."
    }
  },
  "/v1/token-price": {
    "description": "SwapRail live cryptocurrency and ERC-20 token price API for Base and nine other EVM chains. Combines KyberSwap DEX quotes and DeFiLlama prices to return the USD price, price impact, liquidity status and recommended slippage for a native coin or token. Price: 0.002 USDC.",
    "short": "SwapRail ($0.002 USDC): live crypto token price in USD, DEX liquidity and price impact on 10 EVM chains.",
    "fields": {
      "chain": {
        "type": "string",
        "default": "base",
        "description": "EVM chain: base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll or zksync. Default: base."
      },
      "token": {
        "type": "string",
        "description": "ERC-20 token contract address (0x), or 'native' for the chain's native coin."
      },
      "amount": {
        "type": "string",
        "description": "Optional amount in the token's smallest unit, used to estimate price impact. Default: one whole token."
      },
      "quoteToken": {
        "type": "string",
        "description": "Optional quote token address (0x) or 'native'. Defaults to USDC, or wrapped native coin when pricing USDC."
      }
    }
  },
  "/v1/token-prices": {
    "description": "SwapRail batch cryptocurrency price API for AI agents and portfolio valuation. Returns live USD prices, DEX spot prices, 24-hour price change and liquidity status for up to 20 ERC-20 tokens or native coins in one parallel request, across 10 EVM chains including Base, Ethereum and Arbitrum. Price: 0.005 USDC.",
    "short": "SwapRail ($0.005 USDC): batch crypto prices in USD, 24h change and DEX liquidity for up to 20 tokens on 10 EVM chains.",
    "fields": {
      "chain": {
        "type": "string",
        "default": "base",
        "description": "EVM chain: base, arbitrum, ethereum, optimism, polygon, bsc, avalanche, linea, scroll or zksync. Default: base."
      },
      "tokens": {
        "type": "array",
        "minItems": 1,
        "maxItems": 20,
        "description": "One to 20 tokens: ERC-20 addresses, 'native', 'chain:token' strings, or objects with chain and token.",
        "items": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "object",
              "properties": {
                "chain": {
                  "type": "string"
                },
                "token": {
                  "type": "string"
                }
              },
              "required": [
                "token"
              ]
            }
          ]
        }
      },
      "includeDex": {
        "type": "boolean",
        "default": true,
        "description": "Include live DEX quotes and liquidity checks in addition to DeFiLlama prices."
      }
    }
  },
  "/v1/pro-quote": {
    "description": "SwapRail DEX aggregator swap quote for AI agents across 10 EVM chains. Finds a token swap route and returns the expected output, estimated gas cost in USD, recommended slippage and a live TxGuard safety verdict for the tokens. Read-only quote; no transaction is executed. Price: 0.002 USDC.",
    "short": "SwapRail ($0.002 USDC): DEX swap quote on 10 EVM chains with gas estimate, slippage and token safety verdict.",
    "fields": {
      "chain": {
        "type": "string",
        "enum": [
          "base",
          "arbitrum",
          "ethereum",
          "optimism",
          "polygon",
          "bsc",
          "avalanche",
          "linea",
          "scroll",
          "zksync"
        ],
        "default": "base",
        "description": "EVM chain on which the operation is performed."
      },
      "tokenIn": {
        "type": "string",
        "description": "Input ERC-20 token address (0x) or 'native' for the chain's native coin."
      },
      "tokenOut": {
        "type": "string",
        "description": "Output ERC-20 token address (0x) or 'native' for the chain's native coin."
      },
      "amountIn": {
        "type": "string",
        "description": "Positive input amount in the smallest unit of tokenIn (for example wei), as a decimal string."
      }
    }
  },
  "/v1/safe-build": {
    "description": "SwapRail builds a non-custodial unsigned DEX token swap transaction for AI agents across 10 EVM chains, with a 0.15% swap fee. Runs a live TxGuard transaction simulation and token honeypot check and omits the unsigned transaction if the safety verdict is BLOCK. The caller signs and broadcasts the transaction. API price: 0.005 USDC.",
    "short": "SwapRail ($0.005 USDC): unsigned DEX swap calldata, 0.15% swap fee, TxGuard simulation; omitted if BLOCK.",
    "fields": {
      "chain": {
        "type": "string",
        "enum": [
          "base",
          "arbitrum",
          "ethereum",
          "optimism",
          "polygon",
          "bsc",
          "avalanche",
          "linea",
          "scroll",
          "zksync"
        ],
        "default": "base",
        "description": "EVM chain on which the operation is performed."
      },
      "tokenIn": {
        "type": "string",
        "description": "Input ERC-20 token address (0x) or 'native' for the chain's native coin."
      },
      "tokenOut": {
        "type": "string",
        "description": "Output ERC-20 token address (0x) or 'native' for the chain's native coin."
      },
      "amountIn": {
        "type": "string",
        "description": "Positive input amount in the smallest unit of tokenIn (for example wei), as a decimal string."
      },
      "sender": {
        "type": "string",
        "description": "Wallet address (0x) that will sign the unsigned swap transaction."
      },
      "recipient": {
        "type": "string",
        "description": "Optional recipient of the output tokens. Defaults to sender."
      },
      "slippageBps": {
        "type": "integer",
        "default": 50,
        "minimum": 1,
        "maximum": 2000,
        "description": "Maximum swap slippage in basis points. Default: 50 (0.50%)."
      }
    },
    "amountIn": "100000000000000"
  },
  "/v1/credit-pass": {
    "description": "SwapRail prepaid API credit pass. A payment of 1.00 USDC on Base creates or tops up an API key with 600 credits, valid for 90 days, for SwapRail token prices, batch prices, DEX swap quotes, unsigned swap transactions and EVM calldata encoding.",
    "short": "SwapRail prepaid API key ($1.00 USDC): 600 credits for token prices, DEX swap quotes, swap transactions and calldata.",
    "fields": {
      "existingKey": {
        "type": "string",
        "description": "Optional existing SwapRail API key (srk_...) to top up. An empty object creates a new key."
      }
    }
  },
  "/v1/starter-pass": {
    "description": "SwapRail starter prepaid API credit pass. A payment of 0.10 USDC on Base creates or tops up an API key with 50 credits, valid for 90 days, for SwapRail token prices, batch prices, DEX swap quotes, unsigned swap transactions and EVM calldata encoding without signing an x402 payment for every call.",
    "short": "SwapRail starter prepaid API key ($0.10 USDC): 50 credits for token prices, DEX quotes, swaps and calldata encoding.",
    "fields": {
      "existingKey": {
        "type": "string",
        "description": "Optional existing SwapRail API key (srk_...) to top up. An empty object creates a new key."
      }
    }
  }
};

const FIELD_DOCS = {
 kind: "Type of report returned by this endpoint.",
 verdict: "Security decision: ALLOW, WARN or BLOCK.",
 riskScore: "Risk score from 0 (lowest risk) to 100 (highest risk).",
 riskLevel: "Risk category derived from the risk score.",
 recommendedAction: "Suggested course of action based on the risk assessment.",
 reasonCodes: "Machine-readable codes explaining the assessment.",
 reasons: "Human-readable explanations of the assessment.",
 pumpVerdict: "Memecoin safety assessment: SAFE, CAUTION or AVOID.",
 screenResult: "Address screening result.",
 honeypot: "Whether the token appears to prevent selling.",
 buyTaxPct: "Detected buy tax percentage, or null when unavailable.",
 sellTaxPct: "Detected sell tax percentage, or null when unavailable.",
 liquidityUsd: "DEX liquidity in USD, or null when unavailable.",
 priceUsd: "Current token price in US dollars.",
 priceImpactPct: "Estimated price impact percentage.",
 liquidityStatus: "Assessment of available DEX liquidity.",
 amountOut: "Expected output amount in the output token's smallest unit.",
 safetyVerdict: "TxGuard security decision for the swap.",
 safeToSign: "Whether the swap passed the pre-sign safety checks.",
 txOmitted: "Whether the unsigned transaction was withheld for safety.",
 feeBps: "Swap service fee in basis points (100 basis points = 1%).",
 recommendedSlippageBps: "Recommended slippage tolerance in basis points.",
 data: "Encoded hexadecimal transaction calldata.",
 to: "Target contract address.",
 value: "Native coin value to send with the transaction, in wei.",
 apiKey: "Prepaid API key returned only after a successful purchase; the public example is a placeholder.",
 credits: "Number of remaining prepaid credits.",
 results: "Individual results for the requested items.",
 items: "Individual token reports.",
 unsignedTx: "Unsigned transaction for the caller to review and sign.",
 attestation: "EIP-191 attestation of the report, signed by TxGuard."
};
const NULLABLE = new Set(["buyTaxPct","sellTaxPct","liquidityUsd","priceUsd","priceImpactPct","change24hPct","knownLabel","blockedIndex","gasUsd","amountOutUsd"]);

function infer(v, key = "") {
 let s;
 if (v === null) s = {};
 else if (Array.isArray(v)) {
   s = { type: "array", items: v.length ? infer(v[0]) : {} };
 } else if (typeof v === "number") s = { type: "number" };
 else if (typeof v === "object") {
   s = { type: "object" };
   const props = {};
   for (const [k, x] of Object.entries(v)) props[k] = infer(x, k);
   if (Object.keys(props).length) s.properties = props;
 } else s = { type: typeof v === "boolean" ? "boolean" : "string" };
 if (NULLABLE.has(key) && typeof s.type === "string") s.type = [s.type, "null"];
 if (FIELD_DOCS[key]) s.description = FIELD_DOCS[key];
 return s;
}
const clone = (o) => JSON.parse(JSON.stringify(o ?? null));

export function discoveryDescription(R, fallback) {
 return DISCOVERY[R.path]?.short || fallback;
}
export function discoveryInputExample(R, fallback) {
 const m = DISCOVERY[R.path];
 if (m?.amountIn) return { ...clone(fallback), amountIn: m.amountIn };
 return fallback;
}
function outputSample(R) {
 const m = DISCOVERY[R.path] || {};
 const base = clone(m.output || R.outputExample || {});
 return m.addOutput ? { ...base, ...clone(m.addOutput) } : base;
}
export function fullOutputSchema(R) {
 const out = infer(outputSample(R));
 if (SERVICE === "TxGuard") {
   out.properties ||= {};
   out.properties.verdict ||= { type: "string", description: FIELD_DOCS.verdict };
   if (R.path.endsWith("-pass")) {
     delete out.properties.verdict;
   } else {
     out.properties.verdict.enum = ["ALLOW", "WARN", "BLOCK"];
     out.properties.riskScore ||= { type: "number", minimum: 0, maximum: 100, description: FIELD_DOCS.riskScore };
     out.properties.attestation = { type: "object", description: FIELD_DOCS.attestation, properties: { scheme: { type: "string" }, reportHash: { type: "string" }, signature: { type: "string" }, signer: { type: "string" }, verify: { type: "string" } } };
   }
 }
 return out;
}
export function fullDiscovery(R, pr2) {
 const m = DISCOVERY[R.path];
 if (!m) return pr2;
 const pr = clone(pr2);
 const input = clone(R.schema || { type: "object" });
 if (m.fields) input.properties = { ...(input.properties || {}), ...clone(m.fields) };
 for (const [k, v] of Object.entries(input.properties || {})) {
   if (v && typeof v === "object") {
     const ex = pr.extensions.bazaar.info.input.body?.[k];
     if (ex !== undefined && (typeof ex !== "object" || ex === null)) v.examples = [ex];
   }
 }
 for (const k of Object.keys(input.properties || {})) {
   const v = input.properties[k];
   if (v?.type === "array" && !v.items) v.items = { type: k === "args" || k === "accepts" ? "object" : "string" };
   if (k === "args" && v?.type === "array") v.items = {};
 }
 if (R.path === "/v1/batch-guard-report") {
   input.properties.txs.items = { type: "object", description: "Unsigned EVM transaction { from, to, data?, value? } or Solana transaction { transaction }.", properties: {
     from: { type: "string", description: "EVM wallet that would sign." },
     to: { type: "string", description: "EVM target address." },
     data: { type: "string", description: "Hexadecimal calldata." },
     value: { type: "string", description: "Native value in wei." },
     transaction: { type: "string", description: "Base64-encoded Solana transaction." }
   } };
 }
 if (R.path === "/v1/guard-report") {
   input.properties.tx.properties = clone(TX_PROPS);
 }
 if (R.path === "/v1/typed-data-report") {
   input.properties.typedData.properties = {
     domain: { type: "object", description: "EIP-712 domain, including chainId and verifyingContract." },
     primaryType: { type: "string", description: "Primary EIP-712 type, such as Permit." },
     types: { type: "object", description: "EIP-712 type definitions." },
     message: { type: "object", description: "Typed message that the wallet would sign." }
   };
   input.properties.typedData.required = ["domain", "message"];
 }
 pr.resource = { ...pr.resource, description: m.description };
 const out = outputSample(R);
 pr.extensions = { ...pr.extensions, bazaar: {
   info: { discoverable: true, input: { ...pr.extensions.bazaar.info.input }, output: { type: "json", example: out } },
   schema: {
     $schema: "https://json-schema.org/draft/2020-12/schema",
     type: "object",
     required: ["input"],
     properties: {
       input: { ...pr.extensions.bazaar.schema.properties.input, properties: { ...pr.extensions.bazaar.schema.properties.input.properties, body: input } },
       output: { type: "object", properties: { type: { type: "string", enum: ["json"] }, example: fullOutputSchema(R) } }
     }
   }
 } };
 return pr;
}
const TX_PROPS = {
 from: { type: "string", description: "EVM wallet that would sign." },
 to: { type: "string", description: "EVM target address." },
 data: { type: "string", description: "Hexadecimal calldata." },
 value: { type: "string", description: "Native value in wei." },
 transaction: { type: "string", description: "Base64-encoded Solana transaction." }
};

// The server is authoritative for discovery metadata. Payment authorization and other extensions are unchanged.
export function withCanonicalDiscovery(payload, R, prFactory, fallback) {
 try {
   if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.x402Version !== 2) return fallback(payload, prFactory());
   const pr = fullDiscovery(R, prFactory());
   return { ...payload, resource: pr.resource, extensions: { ...(payload.extensions && typeof payload.extensions === "object" ? payload.extensions : {}), bazaar: pr.extensions.bazaar } };
 } catch {
   return fallback(payload, prFactory());
 }
}

// CDP catalogs the public 402 response. Publish as much discovery metadata as fits while keeping
// PAYMENT-REQUIRED below 3500 bytes: larger headers were previously truncated by 4096-byte proxies.
export function enrichCompactDiscovery(R, pr2, body402) {
 const m = DISCOVERY[R.path];
 if (!m) return;
 const fits = () => {
   const json = JSON.stringify(pr2);
   const header = Math.ceil(new TextEncoder().encode(json).length / 3) * 4;
   return header < 3490 && new TextEncoder().encode(JSON.stringify(body402)).length < 5990;
 };
 const attempt = (fn) => {
   const before = clone(pr2);
   fn();
   // callers mirror pr2 inside body402
   if (!fits()) {
     for (const k of Object.keys(pr2)) delete pr2[k];
     Object.assign(pr2, before);
     return false;
   }
   return true;
 };
 const complete = fullDiscovery(R, pr2);
 if (attempt(() => { pr2.resource = complete.resource; pr2.extensions = complete.extensions; })) return;
 const bz = () => pr2.extensions.bazaar;
 const fullInput = fullDiscovery(R, pr2).extensions.bazaar.schema.properties.input.properties.body;

 const bodyProps = () => bz().schema.properties.input.properties.body.properties ||= {};
 const inputBody = () => bz().schema.properties.input.properties.body;

 // Small output schema is useful to every buyer and comes first.
 bz().schema.properties.output = { type: "object", properties: { example: { type: "object", properties: {} } } };
 const initial = bz().info.output.example || {};
 if (m.output) {
   const example = {};
   for (const [k, v] of Object.entries(m.output)) {
     if (["verdict","riskScore","riskLevel","screenResult","primaryType"].includes(k)) example[k] = clone(v);
   }
   if (!attempt(() => { bz().info.output.example = example; })) {
     // Keep a short, accurate example if the original is smaller.
   }
   if (JSON.stringify(bz().info.output.example) === JSON.stringify(initial) && JSON.stringify(initial) !== JSON.stringify(example)) {
     const minimal = { verdict: m.output.verdict, riskScore: m.output.riskScore };
     attempt(() => { bz().info.output.example = minimal; });
   }
 }
 for (const k of Object.keys(bz().info.output.example || {})) {
   const v = bz().info.output.example[k];
   const inferred = infer(v, k);
   const compact = inferred.type ? { type: inferred.type } : {};
   attempt(() => { bz().schema.properties.output.properties.example.properties[k] = compact; });
 }

 // CDP catalogs the live 402 response, so give search description priority.
 const sentences = m.description.split(/(?<=[.!?])\s+/);
 const price = sentences.filter(s => /(?:API )?price:|Price:/.test(s)).join(" ");
 const candidates = [m.description];
 for (let n = sentences.length - 1; n >= 1; n--) {
   const prefix = sentences.slice(0, n).filter(s => s !== price).join(" ");
   candidates.push(prefix + (price && !prefix.includes(price) ? " " + price : ""));
 }
 // Use the compact description followed by additional complete sentences when possible.
 candidates.sort((a, b) => b.length - a.length);
 for (const candidate of candidates) {
   if (candidate.length <= pr2.resource.description.length) continue;
   if (attempt(() => { pr2.resource.description = candidate; })) break;
 }

 const required = inputBody().required || [];
 const entries = Object.entries(fullInput.properties || {}).sort(([a], [b]) => Number(required.includes(b)) - Number(required.includes(a)));
 const compactDescriptions = {
   chain: SERVICE === "SwapRail" ? "EVM chain name; default base." : "Chain name; default base.",
   token: SERVICE === "SwapRail" ? "ERC-20 address (0x) or 'native'." : "ERC-20 address or Solana token mint.",
   address: R.path === "/v1/wallet-audit" ? "EVM wallet address (0x)." : "EVM or Solana address.",
   amountIn: "Input amount in base units.",
   tokenIn: "Input token address or 'native'.",
   tokenOut: "Output token address or 'native'.",
   sender: "Wallet address that will sign.",
   recipient: "Recipient address (0x).",
   op: "Operation to encode.",
   spender: "Spender address (0x).",
   amount: "Amount in base units.",
   typedData: "EIP-712 { domain, primaryType, types, message }.",
   tx: "Unsigned EVM or Solana transaction.",
   txs: "Unsigned transactions.",
   tokens: "Token addresses or 'native'.",
   items: "Token objects { chain, token }.",
   url: "HTTPS URL of the x402 endpoint.",
   data: "Hexadecimal calldata.",
   from: "Wallet address that will sign.",
   to: "Target address (0x).",
   value: "Native value in wei.",
   transaction: "Base64-encoded Solana transaction.",
   label: "Optional API key label.",
   existingKey: "Existing API key to top up."
 };
 // Nested input fields let a buyer construct a valid request directly from the catalog.
 for (const [k, p] of entries) {
   if (p.type === "object" && p.properties && bodyProps()[k]) {
     const nested = Object.fromEntries(Object.entries(p.properties).map(([n, v]) => [n, v && v.type ? { type: v.type } : {}]));
     attempt(() => { bodyProps()[k].properties = nested; });
   } else if (p.type === "array" && p.items && bodyProps()[k]) {
     const it = clone(p.items);
     if (it.properties) it.properties = Object.fromEntries(Object.entries(it.properties).map(([n, v]) => [n, v && v.type ? { type: v.type } : {}]));
     delete it.description;
     attempt(() => { bodyProps()[k].items = it; });
   }
   if (bodyProps()[k] && !bodyProps()[k].description && compactDescriptions[k]) {
     attempt(() => { bodyProps()[k].description = compactDescriptions[k]; });
   }
 }

 // Some names have endpoint-specific meanings; use concise overrides only for compatible fields.
 for (const [k, p] of entries) {
   if (!p.description || !bodyProps()[k]) continue;
   let d = p.description;
   if (d.length > 55 && compactDescriptions[k]) {
     if ((k === "token" && R.path !== "/v1/token-price") || (k === "recipient" && R.path === "/v1/encode-call")) {
       d = k === "token" ? (SERVICE === "SwapRail" ? "Token or NFT contract address (0x)." : compactDescriptions[k]) : compactDescriptions[k];
     } else d = compactDescriptions[k];
   }
   const short = d;
   attempt(() => { bodyProps()[k].description = p.description.length <= short.length ? p.description : short; });
 }

 // Nested structures needed to construct array and object inputs.
 for (const [k, p] of entries) {
   if (p.type === "array" && p.items && JSON.stringify(p.items).length <= 180) {
     attempt(() => { if (bodyProps()[k]) bodyProps()[k].items = clone(p.items); });
   }
   for (const field of ["minItems", "maxItems", "enum"]) {
     if (p[field] !== undefined) attempt(() => { if (bodyProps()[k]) bodyProps()[k][field] = clone(p[field]); });
   }
 }
 for (const k of Object.keys(bz().schema.properties.output.properties.example.properties)) {
   if (FIELD_DOCS[k]) {
     const shortDocs = { verdict: "ALLOW, WARN or BLOCK.", riskScore: "0-100, higher means more risk.", priceUsd: "Price in USD.", kind: "Report type." };
     const d = shortDocs[k] || FIELD_DOCS[k];
     attempt(() => { bz().schema.properties.output.properties.example.properties[k].description = d; });
   }
 }
 attempt(() => { bz().info.output.example = outputSample(R); });
 if (JSON.stringify(bz().info.output.example) === JSON.stringify(outputSample(R))) {
   for (const [k, v] of Object.entries(bz().info.output.example)) {
     const pp = bz().schema.properties.output.properties.example.properties;
     if (!(k in pp)) {
       const inferred = infer(v, k);
       attempt(() => { bz().schema.properties.output.properties.example.properties[k] = inferred.type ? { type: inferred.type } : {}; });
     }
   }
 }
 for (const [k, p] of entries) {
   if (!bodyProps()[k]) {
     attempt(() => { bodyProps()[k] = { type: p.type || "string", description: p.description }; }) ||
       attempt(() => { bodyProps()[k] = { type: p.type || "string" }; });
   } else if (p.description) {
     attempt(() => { bodyProps()[k].description = p.description; });
   }
 }
}

export function pickDiscovery(pr) {
 return { description: pr.resource.description, extensions: pr.extensions };
}
