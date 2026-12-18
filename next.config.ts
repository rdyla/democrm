import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {};

// Local bindings (D1, secrets from .dev.vars) persist under .wrangler/state —
// the same place `wrangler d1 migrations apply --local` writes to.
initOpenNextCloudflareForDev();

export default nextConfig;
