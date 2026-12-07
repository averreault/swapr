/**
 * A small in-memory rate limit for the API routes that cost money or reach
 * people (photo checks, team notifications). Per server instance and per
 * client address; enough to stop a script hammering one instance. Behind
 * several instances, put a shared limiter (e.g. at the CDN) in front.
 */
import type { NextRequest } from "next/server";

const hits = new Map<string, number[]>();

export function clientKey(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "local").trim();
}

/** True if this client may make another call to `bucket` (at most `max` per `windowMs`). */
export function allow(req: NextRequest, bucket: string, max: number, windowMs: number): boolean {
  const key = `${bucket}:${clientKey(req)}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return true;
}

/** Rejects bodies over `maxBytes` before reading them (when the client says how big). */
export function tooLarge(req: NextRequest, maxBytes: number): boolean {
  const n = Number(req.headers.get("content-length"));
  return Number.isFinite(n) && n > maxBytes;
}

/** Reads a JSON body, refusing more than `maxBytes` even without a Content-Length. */
export async function readJson(req: NextRequest, maxBytes: number): Promise<unknown> {
  if (tooLarge(req, maxBytes)) throw new Error("too large");
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("too large");
  return JSON.parse(text);
}
