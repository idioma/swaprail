#!/usr/bin/env python3
"""
SwapRail v0.4.0 x402 v2 Client Example (Python 3.10+)

Usage:
  python3 examples/x402-swap-client.py --dry-run           # Verify live 402 challenges (0 USDC, stdlib only)
  EVM_PRIVATE_KEY=0x... python3 examples/x402-swap-client.py  # Execute live paid x402 call (pip install "x402[httpx,evm]" eth-account)
"""
import argparse
import asyncio
import base64
import json
import os
import sys
import urllib.error
import urllib.request

BASE_URL = os.environ.get("SWAPRAIL_URL", "https://swaprail.aiutino-sfida.workers.dev")
USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

PAID_ENDPOINTS = [
    ("/v1/encode-call", {"chain": "base", "op": "erc20_revoke", "token": USDC_BASE, "spender": "0x6131B5fae19EA4f9D964eAc0408E4408b66337b5"}),
    ("/v1/token-price", {"chain": "base", "token": "native"}),
    ("/v1/token-prices", {"chain": "base", "tokens": ["native", USDC_BASE]}),
    ("/v1/pro-quote", {"chain": "base", "tokenIn": "native", "tokenOut": USDC_BASE, "amountIn": "10000000000000000"}),
    ("/v1/safe-build", {"chain": "base", "tokenIn": "native", "tokenOut": USDC_BASE, "amountIn": "10000000000000000", "sender": "0xf6C8EdA067CAd4784F1DfB0bf17498795D6C3D60"}),
]


def http_json(url: str, body: dict | None = None) -> tuple[int, dict, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method="POST" if data is not None else "GET",
        headers={"content-type": "application/json", "user-agent": "swaprail-py-example/0.4.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, dict(resp.headers.items()), json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        return e.code, dict(e.headers.items()), json.loads(raw)


def run_dry_run() -> None:
    print(f"SwapRail dry-run check against: {BASE_URL}")
    status, _, health = http_json(f"{BASE_URL}/health")
    assert status == 200 and health.get("ok"), f"Unexpected health: {status} {health}"
    print(f"Health: {health}")

    for path, body in PAID_ENDPOINTS:
        code, headers, _ = http_json(f"{BASE_URL}{path}", body)
        assert code == 402, f"{path}: expected HTTP 402, got {code}"
        hdr = next((v for k, v in headers.items() if k.lower() == "payment-required"), None)
        assert hdr, f"{path}: missing PAYMENT-REQUIRED header"
        pr = json.loads(base64.b64decode(hdr).decode("utf-8"))
        amt = pr["accepts"][0]["amount"]
        print(f"  402 OK: {path} | amount={amt} atomic USDC | header={len(hdr)} B")

    code, _, a2a = http_json(
        f"{BASE_URL}/a2a",
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "message/send",
            "params": {
                "message": {
                    "kind": "message",
                    "role": "user",
                    "messageId": "py-dry-1",
                    "parts": [{"kind": "data", "data": {"skill": "swap_chains"}}],
                }
            },
        },
    )
    assert code == 200 and a2a.get("result", {}).get("status", {}).get("state") == "completed"
    print("  A2A OK: state = completed")
    print("Dry-run passed! All 5 x402 endpoints and A2A verified (0 USDC spent).")


async def run_paid() -> None:
    pk = os.environ.get("EVM_PRIVATE_KEY")
    if not pk:
        print("Set EVM_PRIVATE_KEY=0x... for live paid mode, or pass --dry-run.", file=sys.stderr)
        sys.exit(1)
    from eth_account import Account
    from x402 import x402Client
    from x402.http.clients import x402HttpxClient
    from x402.mechanisms.evm import EthAccountSigner
    from x402.mechanisms.evm.exact.register import register_exact_evm_client

    client = x402Client()
    register_exact_evm_client(client, EthAccountSigner(Account.from_key(pk)))
    async with x402HttpxClient(client) as http:
        path, body = PAID_ENDPOINTS[0]
        r = await http.post(f"{BASE_URL}{path}", json=body)
        print("Paid /v1/encode-call status:", r.status_code)
        print(json.dumps(r.json(), indent=2))


def main() -> None:
    parser = argparse.ArgumentParser(description="SwapRail x402 v2 Python client example")
    parser.add_argument("--dry-run", action="store_true", help="Verify live 402 challenges without spending USDC")
    args = parser.parse_args()
    if args.dry_run:
        run_dry_run()
    else:
        asyncio.run(run_paid())


if __name__ == "__main__":
    main()
