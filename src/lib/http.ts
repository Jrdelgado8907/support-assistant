import crypto from "node:crypto";
import { cfg } from "./config";

/**
 * Admin routes need the x-admin-token header when ADMIN_TOKEN is set.
 * In production without ADMIN_TOKEN they are closed, never open by accident.
 */
export function adminDenied(req: Request): Response | null {
  const { adminToken, isProduction } = cfg();
  if (!adminToken) {
    return isProduction ? Response.json({ error: "ADMIN_TOKEN not configured" }, { status: 503 }) : null;
  }
  const got = Buffer.from(req.headers.get("x-admin-token") ?? "");
  const want = Buffer.from(adminToken);
  const ok = got.length === want.length && crypto.timingSafeEqual(got, want);
  return ok ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}

const hits = new Map<string, number[]>();

/** Small in-memory limiter for the public endpoint (per server process). */
export function rateLimited(key: string, max = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

export function clientKey(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}
