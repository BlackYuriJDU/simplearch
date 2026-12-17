interface Env {
  SIMPLEARCH_KV?: {
    get: (key: string) => Promise<string | null>;
  };
}

// Slugs are generated from this alphabet (see functions/api/script.ts).
// Legacy links were 5 chars; new links are 12. Anything else is rejected
// before the id is used anywhere, and the id is never interpolated into
// the error script, so a crafted path cannot inject shell commands.
const SLUG_PATTERN = /^[a-hj-km-np-z2-9]{5,32}$/;

function notFoundResponse(): Response {
  const errorBash = `#!/usr/bin/env bash
echo -e "\\033[0;31m[SimpleArch] Error: Installation script not found or has expired.\\033[0m"
echo "Quick installation links expire after 24 hours."
echo "Please re-generate your custom setup script at: https://simplearch.snowfox.live"
exit 1
`;
  return new Response(errorBash, {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export const onRequestGet = async (context: {
  params: { id: string };
  env: Env;
}) => {
  const { params, env } = context;
  const id = params.id;

  if (!SLUG_PATTERN.test(id) || !env.SIMPLEARCH_KV) {
    return notFoundResponse();
  }

  const script = await env.SIMPLEARCH_KV.get(id);
  if (!script) {
    return notFoundResponse();
  }

  return new Response(script, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="simplearch-install-${id}.sh"`,
      // A 24h-TTL object must not sit in a shared cache: no-store prevents
      // serving a script after expiry or overwrite.
      "Cache-Control": "no-store",
    },
  });
};
