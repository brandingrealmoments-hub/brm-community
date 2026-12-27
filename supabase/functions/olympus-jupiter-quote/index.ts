import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Version 1 response is quote-only and validates provider fields before returning them.
const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MAX_SOL_LAMPORTS = 100_000_000_000n;
const MIN_SOL_LAMPORTS = 1_000_000n;

function allowedOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:") return false;
    if (url.hostname === "project-uea2r.vercel.app") return true;
    if (url.hostname === "brandingrealmoments-hub.github.io") return true;
    return /^olympus-exchange-private-preview(?:-[a-z0-9-]+)?\.vercel\.app$/.test(url.hostname);
  } catch {
    return false;
  }
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  };
}

function json(status: number, body: Record<string, unknown>, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers });
}

function userIdFromGatewayValidatedJwt(req: Request): string | null {
  // The Supabase gateway validates the JWT because verify_jwt is enabled.
  // We only inspect claims after that platform-level signature/expiry check.
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
    if (typeof claims.sub !== "string" || claims.is_anonymous === true) return null;
    return claims.sub;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (!origin || !allowedOrigin(origin)) {
    return json(403, { error: "Origin not allowed." }, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  }
  const headers = corsHeaders(origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." }, headers);

  const userId = userIdFromGatewayValidatedJwt(req);
  if (!userId) return json(401, { error: "A signed-in user session is required." }, headers);

  // Use a database-backed atomic limiter so concurrent Edge Function
  // instances cannot bypass the per-user cooldown. Fail closed on errors.
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) {
    return json(503, { error: "Quote protection is temporarily unavailable." }, headers);
  }
  try {
    const limitResponse = await fetch(
      (supabaseUrl.endsWith("/") ? supabaseUrl.slice(0, -1) : supabaseUrl) + "/rest/v1/rpc/olympus_consume_quote_rate_limit",
      {
        method: "POST",
        headers: {
          apikey: supabaseAnonKey,
          Authorization: req.headers.get("Authorization") || "",
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
        body: "{}",
      },
    );
    if (!limitResponse.ok) {
      return json(503, { error: "Quote protection is temporarily unavailable." }, headers);
    }
    const allowed = await limitResponse.json().catch(() => null);
    if (allowed !== true) {
      return json(429, { error: "Please wait briefly before requesting another quote." }, headers);
    }
  } catch {
    return json(503, { error: "Quote protection is temporarily unavailable." }, headers);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "Request body must be valid JSON." }, headers);
  }
  const amount = (body as { amount?: unknown } | null)?.amount;
  if (typeof amount !== "string" || !/^\d{1,15}$/.test(amount)) {
    return json(400, { error: "Amount must be an integer string in SOL lamports." }, headers);
  }
  let lamports: bigint;
  try {
    lamports = BigInt(amount);
  } catch {
    return json(400, { error: "Invalid SOL amount." }, headers);
  }
  if (lamports < MIN_SOL_LAMPORTS || lamports > MAX_SOL_LAMPORTS) {
    return json(400, { error: "Quote size must be between 0.001 and 100 SOL." }, headers);
  }

  const params = new URLSearchParams({
    inputMint: SOL_MINT,
    outputMint: USDC_MINT,
    amount,
  });
  const apiKey = Deno.env.get("JUPITER_API_KEY");
  const providerHeaders: Record<string, string> = { accept: "application/json" };
  if (apiKey) providerHeaders["x-api-key"] = apiKey;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9_000);
  try {
    const response = await fetch("https://api.jup.ag/swap/v2/order?" + params.toString(), {
      method: "GET",
      headers: providerHeaders,
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return json(response.status === 429 ? 503 : 502, {
        error: response.status === 429
          ? "Jupiter quote capacity is temporarily limited. Try again shortly."
          : "Jupiter could not provide a quote right now.",
      }, headers);
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return json(502, { error: "Jupiter returned an invalid quote." }, headers);
    }
    const quote = payload as Record<string, unknown>;
    if (quote.transaction != null) {
      return json(502, { error: "Unexpected transaction payload rejected. No transaction was returned to the browser." }, headers);
    }
    if (quote.inputMint !== SOL_MINT || quote.outputMint !== USDC_MINT) {
      return json(502, { error: "Jupiter quote mint pair did not match the approved SOL/USDC market." }, headers);
    }
    if (typeof quote.inAmount !== "string" || quote.inAmount !== amount) {
      return json(502, { error: "Jupiter quote amount did not exactly match the request." }, headers);
    }
    if (typeof quote.outAmount !== "string" || !/^\d+$/.test(quote.outAmount) || BigInt(quote.outAmount) <= 0n) {
      return json(502, { error: "Jupiter did not return a valid positive output amount." }, headers);
    }
    if (typeof quote.otherAmountThreshold !== "string" ||
        !/^\d+$/.test(quote.otherAmountThreshold) ||
        BigInt(quote.otherAmountThreshold) <= 0n ||
        BigInt(quote.otherAmountThreshold) > BigInt(quote.outAmount)) {
      return json(502, { error: "Jupiter quote minimum-output threshold is missing or inconsistent." }, headers);
    }

    if (!Array.isArray(quote.routePlan) || quote.routePlan.length > 12 || quote.routePlan.some((step: unknown) => {
      if (!step || typeof step !== "object" || Array.isArray(step)) return true;
      const swapInfo = (step as { swapInfo?: unknown }).swapInfo;
      if (!swapInfo || typeof swapInfo !== "object" || Array.isArray(swapInfo)) return true;
      const label = (swapInfo as { label?: unknown }).label;
      return label != null && (typeof label !== "string" || label.length > 80);
    })) {
      return json(502, { error: "Jupiter route plan is malformed or exceeds the supported route limit." }, headers);
    }
    const routePlan = quote.routePlan.map((step: unknown) => {
      const label = (step as { swapInfo: { label?: unknown } }).swapInfo.label;
      return { swapInfo: { label: typeof label === "string" ? label : "" } };
    });
    const validBps = (value: unknown) => value == null ||
      ((typeof value === "number" || (typeof value === "string" && /^\\d+$/.test(value))) &&
       Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 10000);
    if (!validBps(quote.feeBps)) {
      return json(502, { error: "Jupiter fee metadata is outside supported bounds." }, headers);
    }
    if (quote.platformFee != null && (!quote.platformFee || typeof quote.platformFee !== "object" || Array.isArray(quote.platformFee))) {
      return json(502, { error: "Jupiter platform fee metadata is malformed." }, headers);
    }
    const platformFee = quote.platformFee && typeof quote.platformFee === "object"
      ? quote.platformFee as Record<string, unknown>
      : null;
    if (platformFee && (!validBps(platformFee.feeBps) ||
        (platformFee.amount != null && (typeof platformFee.amount !== "string" || !/^\\d+$/.test(platformFee.amount))))) {
      return json(502, { error: "Jupiter platform fee metadata is malformed." }, headers);
    }
    if (quote.feeMint != null && (typeof quote.feeMint !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(quote.feeMint))) {
      return json(502, { error: "Jupiter fee mint metadata is malformed." }, headers);
    }
    const impact = quote.priceImpact != null ? Number(quote.priceImpact) :
      quote.priceImpactPct != null ? Number(quote.priceImpactPct) * 100 : null;
    if (impact != null && (!Number.isFinite(impact) || impact < 0 || impact > 100)) {
      return json(502, { error: "Jupiter price impact is malformed or outside supported bounds." }, headers);
    }
    const safeQuote = {
      inputMint: quote.inputMint,
      outputMint: quote.outputMint,
      inAmount: quote.inAmount,
      outAmount: quote.outAmount,
      otherAmountThreshold: quote.otherAmountThreshold,
      priceImpact: typeof quote.priceImpact === "number" || typeof quote.priceImpact === "string" ? quote.priceImpact : null,
      priceImpactPct: typeof quote.priceImpactPct === "number" || typeof quote.priceImpactPct === "string" ? quote.priceImpactPct : null,
      routePlan,
      router: typeof quote.router === "string" ? quote.router.slice(0, 80) : "Jupiter routing",
      feeBps: typeof quote.feeBps === "number" || typeof quote.feeBps === "string" ? quote.feeBps : null,
      platformFee: platformFee ? {
        feeBps: typeof platformFee.feeBps === "number" || typeof platformFee.feeBps === "string" ? platformFee.feeBps : null,
        amount: typeof platformFee.amount === "string" && /^\d+$/.test(platformFee.amount) ? platformFee.amount : null,
      } : null,
      feeMint: typeof quote.feeMint === "string" ? quote.feeMint : null,
      contextSlot: typeof quote.contextSlot === "number" ? quote.contextSlot : null,
      timeTaken: typeof quote.timeTaken === "number" ? quote.timeTaken : null,
      transaction: null,
    };
    return json(200, { schemaVersion: 1, quote: safeQuote, mode: "quote_only" }, headers);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return json(503, {
      error: timedOut ? "Jupiter quote timed out. Try again." : "Jupiter quote service is temporarily unavailable.",
    }, headers);
  } finally {
    clearTimeout(timeout);
  }
});
