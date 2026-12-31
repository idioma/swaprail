export const MAX_ENCODE_BATCH = 10;
export const ENCODE_BATCH_EXAMPLE_NOTE = "Use op for one call ($0.001 USDC), or calls for 1-10 calls in one payment. Two to ten calls cost $0.003 USDC (3 credits).";

export const ENCODE_CALLS_SCHEMA = {
  type: "array",
  minItems: 1,
  maxItems: MAX_ENCODE_BATCH,
  description: "Batch alternative to op: 1-10 encoding requests. Each item inherits the top-level chain unless it sets its own. 2-10 calls: $0.003 USDC total (3 credits).",
  items: {
    type: "object",
    properties: {
      chain: { type: "string" },
      op: { type: "string", enum: ["erc20_approve", "erc20_revoke", "erc20_transfer", "weth_wrap", "weth_unwrap", "permit2_approve", "erc721_setApprovalForAll", "custom"] },
      token: { type: "string" },
      spender: { type: "string" },
      amount: { type: "string" },
      recipient: { type: "string" },
      operator: { type: "string" },
      approved: { type: "boolean" },
      expiration: { type: "string" },
      signature: { type: "string" },
      args: { type: "array", items: {} },
      to: { type: "string" },
      value: { type: "string" }
    },
    required: ["op"]
  }
};
