/**
 * The photo check without a server: the artifact asks Claude from the page
 * (the viewer's own Claude account, with their consent), using the same
 * prompt and answer shape as /api/vision.
 */
import { z } from "zod";
import { isCategoryId } from "@/lib/categories";
import { catalogFor } from "@/lib/server-catalog";
import { Finding, SYSTEM, taskText, toCheck } from "@/lib/vision-prompt";

type Sample = ((input: string, opts?: object) => Promise<{ text: string }>) & {
  json: <T>(input: string, opts?: object) => Promise<T>;
  limits: () => Promise<{ images?: { maxCount: number } }>;
};
declare global {
  interface Window {
    claude?: { use: (name: string) => Promise<unknown> };
  }
}

const Body = z.object({
  category: z.string(),
  mode: z.enum(["identify", "inspect"]),
  stage: z.enum(["listing", "hub"]).default("listing"),
  catalogId: z.string().optional(),
  declared: z.object({ size: z.number(), fill: z.number() }).optional(),
  photos: z.array(z.object({ mediaType: z.string(), data: z.string().min(1) })).min(1).max(4),
});

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** 503 = the scan can't run here, so the app offers entering it by hand. */
const unavailable = (why: string) => reply(503, { error: why, configured: false });

let samplePromise: Promise<Sample | null> | null = null;
const getSample = () =>
  (samplePromise ??= (async () => {
    if (!window.claude?.use) return null;
    try {
      return (await window.claude.use("sample")) as Sample | null;
    } catch {
      return null;
    }
  })());
// Start the runtime handshake early; it can take a few seconds.
if (typeof window !== "undefined") void getSample();

const toBlob = (p: { mediaType: string; data: string }) => {
  const bin = atob(p.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: p.mediaType });
};

const FORMAT = JSON.stringify(z.toJSONSchema(Finding));

export async function localVision(init?: RequestInit): Promise<Response> {
  const parsed = Body.safeParse(JSON.parse(String(init?.body ?? "{}")));
  if (!parsed.success || !isCategoryId(parsed.data.category)) return reply(400, { error: "Bad request" });
  const body = parsed.data;
  const category = parsed.data.category;
  const catalog = catalogFor(category);
  const entry = body.catalogId ? catalog.get(body.catalogId) : undefined;
  if (body.mode === "inspect" && !entry) return reply(400, { error: "inspect needs a known catalogId" });

  const sample = await getSample();
  if (!sample) return unavailable("Photo checks need Claude, which isn't available in this view");
  const limits = await sample.limits().catch(() => null);
  if (!limits?.images) return unavailable("Photo checks can't send images to Claude in this view");

  const prompt = [
    SYSTEM(category),
    `The ${Math.min(body.photos.length, limits.images.maxCount)} attached image(s) are the photos.`,
    taskText(category, body, entry, catalog),
    `Reply with only one JSON object matching this JSON Schema:\n${FORMAT}`,
  ].join("\n\n");
  try {
    const raw = await sample.json<unknown>(prompt, { images: body.photos.slice(0, limits.images.maxCount).map(toBlob), cache: false });
    const f = Finding.safeParse(raw);
    if (!f.success) return reply(502, { error: "The photo check didn't return a usable answer. Try again." });
    return reply(200, toCheck(f.data, catalog, body.mode, entry?.id));
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "not_granted" || code === "sampling_disabled" || code === "not_declared" || code === "capability_disabled" || code === "images_unavailable")
      return unavailable("Photo checks need permission to ask Claude");
    if (code === "rate_limited") return reply(429, { error: "Too many photo checks right now. Try again in a minute." });
    if (code === "refused") return reply(422, { error: "The photo check declined these photos" });
    if (code === "image_rejected") return reply(400, { error: "The photo check couldn't read these photos. Try other photos." });
    return reply(502, { error: "The photo check didn't return a usable answer. Try again." });
  }
}
