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
import type { CatalogEntry, PhotoCheck } from "@qzips/core";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isCategoryId, type CategoryId } from "@/lib/categories";
import { allow, readJson } from "@/lib/rate-limit";
import { catalogFor } from "@/lib/server-catalog";
import { supabaseServer } from "@/lib/supabase-server";
import { VERIFY_CONFIG } from "@/lib/verify-config";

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

/** What Claude returns (snake_case, as it reads in the prompt). */
const Finding = z.object({
  match_id: z.string().nullable().describe("Catalog id of the item in the photos, or null if none matches confidently. Always null in inspect mode."),
  match_confidence: z.number().describe("0 to 1: how sure the match (identify) or the listing match (inspect) is."),
  label_text: z.string().describe("Text legible on the label, bottle or box, verbatim. Empty if none."),
  batch_code: z.string().nullable().describe("Batch or lot code if one is visible."),
  size_estimate: z.number().nullable().describe("Size read from the label, or estimated."),
  fill_estimate: z.number().nullable().describe("0 to 1, see the task. Null if the photos don't show it."),
  fill_reasoning: z.string().describe("One or two sentences on how you judged the fill."),
  authenticity: z.enum(["no_concerns", "concerns", "cannot_tell"]),
  flags: z
    .array(z.object({ issue: z.string().describe("One short sentence a non-expert understands."), severity: z.enum(["info", "warning", "serious"]) }))
    .describe("Anything an inspector should look at: counterfeit signs, damage, a mismatch with the listing. serious = likely fake or not the listed item."),
  photo_issues: z.array(z.string()).describe("What the photos don't show well enough, e.g. 'batch code not visible'."),
});


/** One line per entry, for the identify prompt and the listing description. */
function describeEntry(category: CategoryId, e: CatalogEntry): string {
  const m = e.meta ?? {};
  return category === "wine"
    ? `${e.brand} | ${e.name} | vintage ${m.vintage} | ${m.type} | ${[m.appellation, m.region, m.country].filter(Boolean).join(", ")}`
    : `${e.brand} | ${e.name} | ${m.concentration} | retail size ${e.retailSize} ml`;
}

const SYSTEM = (category: CategoryId) =>
  [
    "You check photos of items listed on a peer-to-peer trading marketplace. Someone else makes the final decision from your findings (the seller when they list, a human inspector at our hub), so report what the photos actually show and how sure you are. Don't claim more certainty than the photos support, and say what you couldn't see.",
    "Photos are taken on phones in ordinary light: blur, glare and odd angles are normal and are photo issues, not signs of a fake. Judge authenticity only from what is visible.",
    VERIFY_CONFIG[category].guide,
  ].join("\n\n");

function taskText(category: CategoryId, body: z.infer<typeof Body>, entry: CatalogEntry | undefined, catalog: Map<string, CatalogEntry>): string {
  const cfg = VERIFY_CONFIG[category];
  const fill = `fill_estimate is the ${cfg.fillMeaning}. size_estimate is in ${cfg.sizeUnit}.`;
  if (body.mode === "identify") {
    const lines = [...catalog.values()].map((e) => `${e.id} | ${describeEntry(category, e)}`).join("\n");
    return [
      "A collector is adding this item to their collection. Identify which catalog entry the photos show, and check it the same way you would at listing time.",
      `Catalog (id | ${category === "wine" ? "producer | wine | vintage | type | region" : "brand | name | concentration | size"}):\n${lines}`,
      "Set match_id to the matching id only when the brand and name (and the vintage, for wine) are legible or unmistakable; otherwise null. A different concentration or vintage is a different entry.",
      category === "wine" ? "For size_estimate, count the bottles of this wine visible in the photos." : "For size_estimate, read the size from the label; null if it isn't legible.",
      fill,
    ].join("\n\n");
  }
  const where = body.stage === "hub" ? "at our inspection hub, on arrival" : "by the seller, when listing it";
  // The seller's own claim is left out of their pre-check, so it can't anchor
  // the estimate the app then compares with that claim. The hub sees it.
  const declared = body.declared && body.stage === "hub"
    ? `Listed size: ${body.declared.size} ${category === "wine" ? "bottles" : "ml"}. Listed ${category === "wine" ? "condition" : "fill"}: ${Math.round(body.declared.fill * 100)}%.`
    : "";
  return [
    `These photos were taken ${where}. The listing says the item is: ${entry ? describeEntry(category, entry) : "unknown"}. ${declared}`,
    `Check that the photos show that exact item, look for signs it isn't genuine, and estimate how much is left (or its condition) from what you see. Flag any mismatch with the listing.${category === "wine" ? " Count the bottles of this wine visible in the photos for size_estimate." : " Read the size from the label for size_estimate."}`,
    fill,
    "Set match_id to null.",
  ].join("\n\n");
}

const toCheck = (f: z.infer<typeof Finding>, catalog: Map<string, CatalogEntry>, mode: PhotoCheck["mode"], inspectedId?: string): PhotoCheck => {
  const clamp = (x: number | null) => (x == null || !Number.isFinite(x) ? undefined : Math.max(0, Math.min(1, x)));
  return {
    mode,
    // identify: what the model matched. inspect: the listing it was checked against.
    catalogId: mode === "identify" ? (f.match_id && catalog.has(f.match_id) ? f.match_id : undefined) : inspectedId,
    matchConfidence: clamp(f.match_confidence),
    labelText: f.label_text,
    batchCode: f.batch_code ?? undefined,
    sizeEstimate: f.size_estimate != null && f.size_estimate > 0 ? f.size_estimate : undefined,
    fillEstimate: clamp(f.fill_estimate),
    fillReasoning: f.fill_reasoning,
    authenticity: f.authenticity === "no_concerns" ? "no-concerns" : f.authenticity === "concerns" ? "concerns" : "cannot-tell",
    flags: f.flags,
    photoIssues: f.photo_issues,
    checkedAt: new Date().toISOString(),
  };
};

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
