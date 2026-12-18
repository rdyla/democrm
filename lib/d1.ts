import { getCloudflareContext } from "@opennextjs/cloudflare";

export function db(): D1Database {
  return getCloudflareContext().env.DB;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}
