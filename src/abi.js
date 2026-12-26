// Pure-JS Keccak-256 and EVM ABI Calldata Encoder (zero dependencies, <5ms deterministic)
import { CHAINS, CHAIN_META, TXGUARD_BASE } from "./index.js";

const MASK64 = (1n << 64n) - 1n;
const MAX_UINT256 = (1n << 256n) - 1n;
const MAX_UINT160 = (1n << 160n) - 1n;
const MAX_UINT48 = (1n << 48n) - 1n;
export const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3";

const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
];

const ROT = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14]
];

function rotl64(x, n) {
  if (n === 0) return x;
  const bn = BigInt(n);
  return ((x << bn) | (x >> (64n - bn))) & MASK64;
}

function keccakF1600(st) {
  const C = new Array(5);
  const D = new Array(5);
  const B = new Array(25);
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      C[x] = st[x] ^ st[x + 5] ^ st[x + 10] ^ st[x + 15] ^ st[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      D[x] = C[(x + 4) % 5] ^ rotl64(C[(x + 1) % 5], 1);
    }
    for (let i = 0; i < 25; i++) {
      st[i] = (st[i] ^ D[i % 5]) & MASK64;
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        B[y + ((2 * x + 3 * y) % 5) * 5] = rotl64(st[x + y * 5], ROT[x][y]);
      }
    }
    for (let y = 0; y < 5; y++) {
      const y5 = y * 5;
      for (let x = 0; x < 5; x++) {
        st[x + y5] = (B[x + y5] ^ ((~B[((x + 1) % 5) + y5] & MASK64) & B[((x + 2) % 5) + y5])) & MASK64;
      }
    }
    st[0] = (st[0] ^ RC[round]) & MASK64;
  }
}

export function keccak256Hex(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const rate = 136; // 1088 bits
  const st = new Array(25).fill(0n);
  const paddedLen = Math.ceil((bytes.length + 1) / rate) * rate;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] ^= 0x01;
  buf[paddedLen - 1] ^= 0x80;

  for (let off = 0; off < paddedLen; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let b = 0; b < 8; b++) {
        lane |= BigInt(buf[off + i * 8 + b]) << BigInt(8 * b);
      }
      st[i] ^= lane;
    }
    keccakF1600(st);
  }

  let hex = "";
  for (let i = 0; i < 4; i++) {
    let lane = st[i];
    for (let b = 0; b < 8; b++) {
      hex += Number((lane >> BigInt(8 * b)) & 0xffn).toString(16).padStart(2, "0");
    }
  }
  return "0x" + hex;
}

export function functionSelector(signature) {
  const canonical = normalizeSignature(signature);
  return keccak256Hex(canonical).slice(0, 10);
}

const isAddr = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

function parseBigUint(val, maxVal, fieldName) {
  if (val === "max" || val === "MAX" || val === "unlimited") return maxVal;
  if (typeof val === "bigint") {
    if (val < 0n || val > maxVal) throw new Error(fieldName + " out of range");
    return val;
  }
  const s = String(val ?? "").trim();
  if (!/^(0x[0-9a-fA-F]+|[0-9]+)$/.test(s)) throw new Error(fieldName + " must be a non-negative integer (or 'max')");
  const n = BigInt(s);
  if (n < 0n || n > maxVal) throw new Error(fieldName + " exceeds max bit width");
  return n;
}

function parseBigIntSigned(val, bits, fieldName) {
  const s = String(val ?? "").trim();
  if (!/^-?(0x[0-9a-fA-F]+|[0-9]+)$/.test(s)) throw new Error(fieldName + " must be a signed integer");
  const n = BigInt(s);
  const min = -(1n << BigInt(bits - 1));
  const max = (1n << BigInt(bits - 1)) - 1n;
  if (n < min || n > max) throw new Error(fieldName + " out of int" + bits + " range");
  return n < 0n ? (1n << 256n) + n : n;
}

function pad32Left(hexNoPrefix) {
  return hexNoPrefix.padStart(64, "0");
}

function pad32RightBytes(hexNoPrefix) {
  if (hexNoPrefix.length === 0) return "";
  const rem = hexNoPrefix.length % 64;
  return rem === 0 ? hexNoPrefix : hexNoPrefix + "0".repeat(64 - rem);
}

function isDynamicType(type) {
  if (type === "bytes" || type === "string") return true;
  if (type.endsWith("[]")) return true;
  return false;
}

function encodeStaticValue(type, val, idx) {
  const label = "arg[" + idx + "] (" + type + ")";
  if (type === "address") {
    if (!isAddr(val)) throw new Error(label + " must be a valid 0x40 address");
    return pad32Left(val.slice(2).toLowerCase());
  }
  if (type === "bool") {
    const b = val === true || val === "true" || val === 1 || val === "1";
    const f = val === false || val === "false" || val === 0 || val === "0";
    if (!b && !f) throw new Error(label + " must be a boolean");
    return pad32Left(b ? "1" : "0");
  }
  if (type === "uint" || /^uint(\d+)$/.test(type)) {
    const bits = type === "uint" ? 256 : Number(type.slice(4));
    if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new Error("unsupported type: " + type);
    const maxVal = (1n << BigInt(bits)) - 1n;
    const n = parseBigUint(val, maxVal, label);
    return pad32Left(n.toString(16));
  }
  if (type === "int" || /^int(\d+)$/.test(type)) {
    const bits = type === "int" ? 256 : Number(type.slice(3));
    if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new Error("unsupported type: " + type);
    const n = parseBigIntSigned(val, bits, label);
    return pad32Left(n.toString(16));
  }
  if (/^bytes(\d+)$/.test(type)) {
    const len = Number(type.slice(5));
    if (len < 1 || len > 32) throw new Error("unsupported type: " + type);
    const raw = String(val ?? "").replace(/^0x/i, "");
    if (!/^[0-9a-fA-F]*$/.test(raw) || raw.length > len * 2 || raw.length % 2 !== 0) {
      throw new Error(label + " must be hex up to " + len + " bytes");
    }
    return raw.toLowerCase().padEnd(64, "0");
  }
  throw new Error("unsupported ABI type: " + type);
}

function encodeDynamicValue(type, val, idx) {
  const label = "arg[" + idx + "] (" + type + ")";
  if (type === "string") {
    const bytes = new TextEncoder().encode(String(val ?? ""));
    let hex = "";
    for (const b of bytes) hex += b.toString(16).padStart(2, "0");
    return pad32Left(bytes.length.toString(16)) + pad32RightBytes(hex);
  }
  if (type === "bytes") {
    const raw = String(val ?? "").replace(/^0x/i, "");
    if (!/^[0-9a-fA-F]*$/.test(raw) || raw.length % 2 !== 0) throw new Error(label + " must be even-length hex");
    const byteLen = raw.length / 2;
    return pad32Left(byteLen.toString(16)) + pad32RightBytes(raw.toLowerCase());
  }
  if (type.endsWith("[]")) {
    if (!Array.isArray(val)) throw new Error(label + " must be an array");
    const elemType = type.slice(0, -2);
    const encodedElems = encodeAbiValues(new Array(val.length).fill(elemType), val);
    return pad32Left(val.length.toString(16)) + encodedElems;
  }
  throw new Error("unsupported dynamic ABI type: " + type);
}

export function encodeAbiValues(types, values) {
  if (types.length !== values.length) {
    throw new Error("expected " + types.length + " args for signature, got " + values.length);
  }
  const headParts = new Array(types.length);
  const tailParts = [];
  let tailOffset = types.length * 32;

  for (let i = 0; i < types.length; i++) {
    const t = types[i];
    if (isDynamicType(t)) {
      headParts[i] = pad32Left(tailOffset.toString(16));
      const enc = encodeDynamicValue(t, values[i], i);
      tailParts.push(enc);
      tailOffset += enc.length / 2;
    } else {
      headParts[i] = encodeStaticValue(t, values[i], i);
    }
  }
  return headParts.join("") + tailParts.join("");
}

export function normalizeSignature(sig) {
  if (typeof sig !== "string" || !sig.trim()) throw new Error("signature is required");
  let s = sig.trim().replace(/^function\s+/, "");
  const m = s.match(/^([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\((.*)\)$/);
  if (!m) throw new Error("invalid function signature; expected e.g. approve(address,uint256)");
  const name = m[1];
  const inner = m[2].trim();
  if (!inner) return name + "()";
  const types = inner.split(",").map((part) => {
    const tok = part.trim().split(/\s+/)[0];
    if (tok === "uint") return "uint256";
    if (tok === "int") return "int256";
    return tok;
  });
  return name + "(" + types.join(",") + ")";
}

export function parseSignatureTypes(sig) {
  const canonical = normalizeSignature(sig);
  const inner = canonical.slice(canonical.indexOf("(") + 1, -1);
  if (!inner) return { canonical, types: [] };
  return { canonical, types: inner.split(",") };
}

export const ENCODE_OPS = [
  "erc20_approve",
  "erc20_revoke",
  "erc20_transfer",
  "weth_wrap",
  "weth_unwrap",
  "permit2_approve",
  "erc721_setApprovalForAll",
  "custom"
];

export function validateEncodeCallInput(p) {
  if (!p || typeof p !== "object") throw new Error("request body is required");
  const chain = String(p.chain || "base").toLowerCase();
  if (!CHAINS[chain]) throw new Error("unsupported chain; use one of " + Object.keys(CHAINS).join(","));
  const op = p.op ? String(p.op) : (p.signature ? "custom" : "");
  if (!ENCODE_OPS.includes(op)) {
    throw new Error("op must be one of: " + ENCODE_OPS.join(", "));
  }
  if (op === "erc20_approve") {
    if (!isAddr(p.token)) throw new Error("token (0x address) is required for erc20_approve");
    if (!isAddr(p.spender)) throw new Error("spender (0x address) is required for erc20_approve");
    if (p.amount === undefined || p.amount === null || p.amount === "") throw new Error("amount (base units or 'max') is required for erc20_approve");
    parseBigUint(p.amount, MAX_UINT256, "amount");
  } else if (op === "erc20_revoke") {
    if (!isAddr(p.token)) throw new Error("token (0x address) is required for erc20_revoke");
    if (!isAddr(p.spender)) throw new Error("spender (0x address) is required for erc20_revoke");
  } else if (op === "erc20_transfer") {
    if (!isAddr(p.token)) throw new Error("token (0x address) is required for erc20_transfer");
    const dest = p.recipient || p.to;
    if (!isAddr(dest)) throw new Error("recipient (or to) 0x address is required for erc20_transfer");
    parseBigUint(p.amount, MAX_UINT256, "amount");
  } else if (op === "weth_wrap") {
    if (p.token && !isAddr(p.token)) throw new Error("token must be a valid 0x address");
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    if (amt === 0n) throw new Error("amount must be > 0 for weth_wrap");
  } else if (op === "weth_unwrap") {
    if (p.token && !isAddr(p.token)) throw new Error("token must be a valid 0x address");
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    if (amt === 0n) throw new Error("amount must be > 0 for weth_unwrap");
  } else if (op === "permit2_approve") {
    if (!isAddr(p.token)) throw new Error("token (0x address) is required for permit2_approve");
    if (!isAddr(p.spender)) throw new Error("spender (0x address) is required for permit2_approve");
    if (p.permit2 && !isAddr(p.permit2)) throw new Error("permit2 must be a valid 0x address");
    parseBigUint(p.amount ?? "max", MAX_UINT160, "amount");
    if (p.expiration !== undefined && p.expiration !== null && p.expiration !== "") {
      parseBigUint(p.expiration, MAX_UINT48, "expiration");
    }
  } else if (op === "erc721_setApprovalForAll") {
    const col = p.token || p.collection;
    if (!isAddr(col)) throw new Error("token (or collection) 0x address is required for erc721_setApprovalForAll");
    const operator = p.operator || p.spender;
    if (!isAddr(operator)) throw new Error("operator (or spender) 0x address is required for erc721_setApprovalForAll");
  } else if (op === "custom") {
    const { types } = parseSignatureTypes(p.signature);
    const args = Array.isArray(p.args) ? p.args : [];
    if (p.to && !isAddr(p.to)) throw new Error("to must be a valid 0x address");
    encodeAbiValues(types, args);
    if (p.value !== undefined) parseBigUint(p.value, MAX_UINT256, "value");
  }
  return { chain, op };
}

export function encodeCall(p) {
  const { chain, op } = validateEncodeCallInput(p);
  const meta = CHAIN_META[chain];
  let signature, to, data, value = "0", decodedSummary, safetyHint;

  if (op === "erc20_approve") {
    signature = "approve(address,uint256)";
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    to = p.token;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["address", "uint256"], [p.spender, amt]);
    const isUnlimited = amt >= (1n << 255n);
    decodedSummary = `Approve ${p.spender} to spend ${isUnlimited ? "UNLIMITED (max uint256)" : amt.toString()} base units of ${p.token} on ${chain}`;
    safetyHint = {
      level: isUnlimited ? "WARN" : "INFO",
      note: isUnlimited
        ? "Unlimited ERC-20 approval grants spender full token balance access. Verify spender via TxGuard /v1/verdict before signing."
        : "Bounded ERC-20 approval. Verify spender contract via TxGuard if unknown.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "erc20_revoke") {
    signature = "approve(address,uint256)";
    to = p.token;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["address", "uint256"], [p.spender, 0n]);
    decodedSummary = `Revoke ERC-20 allowance of ${p.spender} on token ${p.token} (${chain}) by setting allowance to 0`;
    safetyHint = {
      level: "INFO",
      note: "Safe defensive revocation (allowance = 0).",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "erc20_transfer") {
    signature = "transfer(address,uint256)";
    const dest = p.recipient || p.to;
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    to = p.token;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["address", "uint256"], [dest, amt]);
    decodedSummary = `Transfer ${amt.toString()} base units of ${p.token} to ${dest} on ${chain}`;
    safetyHint = {
      level: "INFO",
      note: "Direct ERC-20 transfer. Double-check recipient address; transfers are irreversible.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "weth_wrap") {
    signature = "deposit()";
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    to = p.token || p.weth || meta.wrappedNative;
    const selector = functionSelector(signature);
    data = selector;
    value = amt.toString();
    decodedSummary = `Wrap ${amt.toString()} wei of native ${meta.nativeSymbol} into wrapped native ${to} on ${chain}`;
    safetyHint = {
      level: "INFO",
      note: "Canonical wrapped-native deposit(). Native value equals wrapped amount.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "weth_unwrap") {
    signature = "withdraw(uint256)";
    const amt = parseBigUint(p.amount, MAX_UINT256, "amount");
    to = p.token || p.weth || meta.wrappedNative;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["uint256"], [amt]);
    decodedSummary = `Unwrap ${amt.toString()} wei from wrapped native ${to} back to native ${meta.nativeSymbol} on ${chain}`;
    safetyHint = {
      level: "INFO",
      note: "Canonical wrapped-native withdraw(uint256).",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "permit2_approve") {
    signature = "approve(address,address,uint160,uint48)";
    const amt = parseBigUint(p.amount ?? "max", MAX_UINT160, "amount");
    const defaultExp = BigInt(Math.floor(Date.now() / 1000) + 30 * 86400);
    const exp = (p.expiration !== undefined && p.expiration !== null && p.expiration !== "")
      ? parseBigUint(p.expiration, MAX_UINT48, "expiration")
      : defaultExp;
    to = p.permit2 || PERMIT2_ADDRESS;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["address", "address", "uint160", "uint48"], [p.token, p.spender, amt, exp]);
    const isMax = amt >= (1n << 159n);
    decodedSummary = `Permit2 approve ${p.spender} for ${isMax ? "max uint160" : amt.toString()} of ${p.token} until unix ${exp.toString()} on ${chain}`;
    safetyHint = {
      level: isMax ? "WARN" : "INFO",
      note: isMax
        ? "Max uint160 Permit2 allowance. Verify spender and expiration via TxGuard before signing."
        : "Time-bounded Permit2 allowance on canonical Permit2 contract.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else if (op === "erc721_setApprovalForAll") {
    signature = "setApprovalForAll(address,bool)";
    const col = p.token || p.collection;
    const operator = p.operator || p.spender;
    const approved = p.approved === undefined ? true : (p.approved === true || p.approved === "true" || p.approved === 1);
    to = col;
    const selector = functionSelector(signature);
    data = selector + encodeAbiValues(["address", "bool"], [operator, approved]);
    decodedSummary = `${approved ? "Grant" : "Revoke"} setApprovalForAll on collection ${col} for operator ${operator} on ${chain}`;
    safetyHint = {
      level: approved ? "WARN" : "INFO",
      note: approved
        ? "setApprovalForAll(true) lets operator transfer ALL NFTs in this collection. Screen operator via TxGuard /v1/verdict."
        : "Safe revocation of collection-wide NFT approval.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  } else {
    const parsed = parseSignatureTypes(p.signature);
    signature = parsed.canonical;
    const args = Array.isArray(p.args) ? p.args : [];
    const selector = functionSelector(signature);
    to = p.to || p.target || p.token || null;
    value = p.value !== undefined ? parseBigUint(p.value, MAX_UINT256, "value").toString() : "0";
    data = selector + encodeAbiValues(parsed.types, args);
    decodedSummary = `Call ${signature} with ${args.length} arg(s)${to ? " on " + to : ""} (${chain})`;
    safetyHint = {
      level: "INFO",
      note: "Custom ABI calldata encoded deterministically. Simulate with TxGuard /v1/verdict before signing.",
      txguardVerdictUrl: TXGUARD_BASE + "/v1/verdict"
    };
  }

  return {
    kind: "encode-call",
    chain,
    chainId: meta.chainId,
    op,
    signature,
    selector: data.slice(0, 10),
    to,
    data,
    value,
    decodedSummary,
    safetyHint,
    timestamp: new Date().toISOString()
  };
}
