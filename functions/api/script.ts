import { generateInstallScript } from "../../src/lib/scriptEngine";
import { getAllCategories } from "../../src/lib/catalogLoader";
import type { SelectionManifest } from "../../src/types/catalog";

interface Env {
  SIMPLEARCH_KV?: {
    put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
    get: (key: string) => Promise<string | null>;
  };
}

// In-memory fallback for local dev only (see KV check in onRequestPost).
const memoryCache = new Map<string, { script: string; expiresAt: number }>();

const MAX_BODY_BYTES = 64 * 1024;
const SLUG_LENGTH = 12;
const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no ambiguous l, 1, 0, o
const ALLOWED_ORIGINS = new Set([
  "https://simplearch.live",
  "https://simplearch.snowfox.live", // legacy, redirects to canonical
]);

function corsHeaders(request: Request): Record<string, string> | null {
  const origin = request.headers.get("origin");
  if (!origin) return {}; // non-browser client; CORS is not an auth boundary
  const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (!ALLOWED_ORIGINS.has(origin) && !isLocalhost) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
  };
}

function jsonResponse(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...cors,
    },
  });
}

// Crypto-random slug with rejection sampling (no modulo bias).
// 31^12 ~= 7.8e17 combinations; length is the real collision defence.
function generateSlug(length = SLUG_LENGTH): string {
  const limit = Math.floor(256 / SLUG_ALPHABET.length) * SLUG_ALPHABET.length;
  let result = "";
  while (result.length < length) {
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= limit) continue;
      result += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
      if (result.length === length) break;
    }
  }
  return result;
}

function parseManifest(input: unknown): SelectionManifest | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as { selections?: unknown };
  if (!raw.selections || typeof raw.selections !== "object" || Array.isArray(raw.selections)) {
    return null;
  }
  const entries = Object.entries(raw.selections as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 64) return null;

  const selections: Record<string, string[]> = {};
  for (const [categoryId, packageIds] of entries) {
    if (categoryId.length > 128 || !Array.isArray(packageIds) || packageIds.length > 64) {
      return null;
    }
    if (!packageIds.every((id) => typeof id === "string" && id.length <= 128)) return null;
    selections[categoryId] = packageIds as string[];
  }

  // Mode/GPU/AUR helper are derived from selections by the script engine;
  // never trust client-supplied copies of them.
  return {
    timestamp: Date.now(),
    mode: selections["installation-mode"]?.[0] || "mode-2-minimal-recommended",
    gpuDriver: selections["gpu-driver"]?.[0] || "gpu-intel",
    aurHelper: selections["aur-helper"]?.[0] || "paru",
    selections,
  };
}

// NOTE on abuse controls: this endpoint no longer accepts a client-supplied
// script at all. It accepts a selection manifest and generates the script
// server-side from the committed catalog, so it cannot be used to host
// arbitrary text under simplearch.live. Rate limiting still belongs
// in a Cloudflare rate-limiting rule for POST /api/script: KV has no atomic
// create-if-absent, so in-function counters would be racy (TOCTOU) and would
// burn KV writes on every request.
export const onRequestPost = async (context: { request: Request; env: Env }) => {
  const { request, env } = context;
  const cors = corsHeaders(request);
  if (cors === null) {
    return jsonResponse({ error: "Origin not allowed." }, 403, {});
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
      return jsonResponse({ error: "Content-Type must be application/json." }, 415, cors);
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return jsonResponse({ error: "Request body too large." }, 413, cors);
    }

    let body: { manifest?: unknown };
    try {
      body = JSON.parse(rawBody) as { manifest?: unknown };
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400, cors);
    }

    const manifest = parseManifest(body.manifest);
    if (!manifest) {
      return jsonResponse({ error: "Missing or invalid 'manifest' field." }, 400, cors);
    }

    const url = new URL(request.url);
    const isLocalhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (!env.SIMPLEARCH_KV && !isLocalhost) {
      // Fail loud instead of pretending to store in per-isolate memory,
      // where the install link would 404 on the next isolate.
      console.error("SIMPLEARCH_KV binding is not configured");
      return jsonResponse({ error: "Script delivery is not configured." }, 503, cors);
    }

    const script = generateInstallScript({ manifest, catalog: getAllCategories() });
    const ttlSeconds = 86400; // 24 hours
    const expiresAt = Date.now() + ttlSeconds * 1000;

    // Collision check before put. KV has no atomic create-if-absent, so this
    // is check-then-write and therefore racy in principle; the 12-char slug
    // space is what makes a collision practically impossible.
    let slug: string | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateSlug();
      const existing = env.SIMPLEARCH_KV
        ? await env.SIMPLEARCH_KV.get(candidate)
        : memoryCache.get(candidate)?.script ?? null;
      if (existing === null) {
        slug = candidate;
        break;
      }
    }
    if (slug === null) {
      return jsonResponse({ error: "Could not allocate an install link. Retry." }, 503, cors);
    }

    if (env.SIMPLEARCH_KV) {
      await env.SIMPLEARCH_KV.put(slug, script, { expirationTtl: ttlSeconds });
    } else {
      memoryCache.set(slug, { script, expiresAt });
    }

    const installUrl = `${url.origin}/s/${slug}/install.sh`;
    return jsonResponse(
      {
        id: slug,
        url: installUrl,
        command: `curl -fsSL ${installUrl} | bash`,
        expiresAt,
        ttlHours: 24,
      },
      200,
      cors
    );
  } catch (err) {
    console.error("POST /api/script failed", err);
    return jsonResponse({ error: "Internal server error." }, 500, cors);
  }
};

export const onRequestOptions = async (context: { request: Request }) => {
  const cors = corsHeaders(context.request);
  if (cors === null) {
    return jsonResponse({ error: "Origin not allowed." }, 403, {});
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...cors,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
    },
  });
};
