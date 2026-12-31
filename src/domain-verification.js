// Public domain-ownership proofs for the custom domain. Legacy hosts keep serving their existing public files.
const proofs = {
  "swaprail.txguard.app": {
    "/.well-known/402index-verify.txt": "2080f2213f485d13fb67ad650e22c814329e4ddb9d13a9631ba6380ae962ff86\n",
    "/.well-known/a2a-marketplace-claim.txt": "handora_claim_1115697f85501b86af3b0fec66ccfb5f\nhandora_claim_3fcc668959cd58097e68fd9960250211\nhandora_claim_9fcd52f23d7c9700016d7e8bd93d9210\nhandora_claim_99617e103d1517d5c6cefe08b5fd79fd\nhandora_claim_f52c1601cb9df4a9b2c852791ddd20cd\nhandora_claim_df780f20d2517be4382f0ab475bc8998\nhandora_claim_c93a9936d024aa482efd3503d9c0650b\nhandora_claim_e58d7283cbd601d82bf09a929315da5e\n"
  }
};

export function domainVerification(req) {
  if (req.method !== "GET" && req.method !== "HEAD") return null;
  const url = new URL(req.url);
  const host = proofs[url.hostname];
  if (!host || !Object.hasOwn(host, url.pathname)) return null;
  return new Response(req.method === "HEAD" ? null : host[url.pathname], { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" } });
}
