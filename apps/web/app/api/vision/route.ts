/**
 * Photo check with Claude's vision.
 *
 * POST { category, mode, photos, catalogId?, declared?, stage }
 * - mode "identify": which catalog item is this? (scan-to-add on My shelf)
 * - mode "inspect": does this item match its listing? (seller pre-check, hub)
 *
 * Returns a PhotoCheck. It is advice only: the seller confirms what it found,
 * and at the hub an inspector makes the pass / fail call.
 *
 * Needs ANTHROPIC_API_KEY on the server. Without it the route answers 503 and
 * the screens fall back to entering everything by hand.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isCategoryId, type CategoryId } from "@/lib/categories";
import { allow, readJson } from "@/lib/rate-limit";
import { catalogFor } from "@/lib/server-catalog";
import { supabaseServer } from "@/lib/supabase-server";
import { Finding, SYSTEM, taskText, toCheck } from "@/lib/vision-prompt";

export const runtime = "nodejs";
// Fits the free hosting plan's limit (a check usually takes 15–40 s).
export const maxDuration = 60;

const MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const MAX_PHOTOS = 4;
// The browser sends JPEGs scaled to 1568 px (well under 1 MB). 3M base64
// chars is ~2.2 MB: room to spare, and under the API's 5 MB per image.
const MAX_PHOTO_CHARS = 3_000_000;
const MAX_BODY = MAX_PHOTOS * MAX_PHOTO_CHARS + 10_000;
/** Per client: photo checks are a paid model call. */
const RATE = { max: 12, windowMs: 10 * 60_000 };

/** First bytes of each image type, as base64. */
const MAGIC: Record<(typeof MEDIA)[number], string[]> = {
  "image/jpeg": ["/9j/"],
  "image/png": ["iVBORw0KGgo"],
  "image/webp": ["UklGR"],
  "image/gif": ["R0lGODdh", "R0lGODlh"],
};

const Body = z.object({
  category: z.string(),
  mode: z.enum(["identify", "inspect"]),
  stage: z.enum(["listing", "hub"]).default("listing"),
  catalogId: z.string().optional(),
  declared: z.object({ size: z.number(), fill: z.number() }).optional(),
  photos: z
    .array(z.object({ mediaType: z.enum(MEDIA), data: z.string().min(1).max(MAX_PHOTO_CHARS) }))
    .min(1)
    .max(MAX_PHOTOS),
});

export async function POST(req: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ error: "Photo checks aren't set up on this server (no ANTHROPIC_API_KEY)", configured: false }, { status: 503 });
  }
  // Optional shared code, so a public demo link doesn't spend the key for anyone.
  const code = process.env.VISION_ACCESS_CODE;
  if (code && req.headers.get("x-access-code") !== code) {
    return NextResponse.json({ error: "Photo checks need the access code", needsCode: true }, { status: 401 });
  }
  let raw: unknown;
  try {
    raw = await readJson(req, MAX_BODY);
  } catch {
    return NextResponse.json({ error: "Those photos are too large. Try fewer or smaller photos." }, { status: 413 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Bad request: " + parsed.error.issues[0]?.message }, { status: 400 });
  const body = parsed.data;
  if (body.photos.some((p) => !MAGIC[p.mediaType].some((m) => p.data.startsWith(m))))
    return NextResponse.json({ error: "One of the photos isn't a JPEG, PNG, WebP or GIF image" }, { status: 400 });
  if (body.declared && !(body.declared.size > 0 && body.declared.fill >= 0 && body.declared.fill <= 1))
    return NextResponse.json({ error: "Bad request: declared size and fill" }, { status: 400 });
  if (!allow(req, "vision", RATE.max, RATE.windowMs))
    return NextResponse.json({ error: "Too many photo checks from here. Try again in a few minutes." }, { status: 429 });
  if (!isCategoryId(body.category)) return NextResponse.json({ error: "unknown category" }, { status: 400 });
  const category = body.category;
  const catalog = catalogFor(category);
  const entry = body.catalogId ? catalog.get(body.catalogId) : undefined;
  if (body.mode === "inspect" && !entry) return NextResponse.json({ error: "inspect needs a known catalogId" }, { status: 400 });

  const client = new Anthropic();
  try {
    const msg = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      // If a safety classifier declines, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Finding) },
      system: SYSTEM(category),
      messages: [
        {
          role: "user",
          content: [
            ...body.photos.map((p) => ({ type: "image" as const, source: { type: "base64" as const, media_type: p.mediaType, data: p.data } })),
            { type: "text" as const, text: taskText(category, body, entry, catalog) },
          ],
        },
      ],
    });
    if (msg.stop_reason === "refusal") return NextResponse.json({ error: "The photo check declined these photos" }, { status: 422 });
    if (msg.stop_reason === "max_tokens" || !msg.parsed_output) return NextResponse.json({ error: "The photo check didn't return a usable answer. Try again." }, { status: 502 });
    const check = toCheck(msg.parsed_output, catalog, body.mode, entry?.id);
    // Save it where the other side of a trade and the hub can see it; the
    // browser attaches it to a bottle by id (/api/checks), never by sending findings.
    const db = supabaseServer();
    if (db) {
      check.id = crypto.randomUUID();
      const { error } = await db.from("photo_checks").insert({ check_id: check.id, category, stage: body.stage, mode: body.mode, data: check, created_at: check.checkedAt });
      if (error) return NextResponse.json({ error: "Couldn't save the photo check" }, { status: 500 });
    }
    return NextResponse.json(check);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return NextResponse.json({ error: "The server's Anthropic API key was rejected" }, { status: 503 });
    if (e instanceof Anthropic.RateLimitError) return NextResponse.json({ error: "Too many photo checks right now. Try again in a minute." }, { status: 429 });
    if (e instanceof Anthropic.BadRequestError) return NextResponse.json({ error: "The photo check couldn't read these photos. Try other photos." }, { status: 400 });
    if (e instanceof Anthropic.APIConnectionError) return NextResponse.json({ error: "Couldn't reach the photo check service" }, { status: 502 });
    if (e instanceof Anthropic.APIError) return NextResponse.json({ error: `Photo check failed (${e.status})` }, { status: 502 });
    // e.g. an answer that couldn't be parsed.
    if (e instanceof Anthropic.AnthropicError) return NextResponse.json({ error: "The photo check didn't return a usable answer. Try again." }, { status: 502 });
    throw e;
  }
}
