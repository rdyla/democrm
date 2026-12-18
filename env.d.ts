// Worker secrets aren't in wrangler.toml, so `wrangler types` doesn't emit
// them. Declared here so cloudflare-env.d.ts can stay generated.
declare namespace Cloudflare {
  interface Env {
    /** API key for /api/v1. Local: .dev.vars. Prod: `wrangler secret put EHR_API_KEY`. */
    EHR_API_KEY?: string;
  }
}
