/**
 * The photo check's prompt and answer shape, shared by the server route
 * (/api/vision, Anthropic API) and the standalone artifact build (which asks
 * Claude from the page). No server-only imports here.
 */
import type { CatalogEntry, PhotoCheck } from "@qzips/core";
import { z } from "zod";
import type { CategoryId } from "@/lib/categories";
import { VERIFY_CONFIG } from "@/lib/verify-config";

/** What the task text needs to know about a request. */
export interface VisionTask {
  mode: "identify" | "inspect";
  stage: "listing" | "hub";
  declared?: { size: number; fill: number };
}

/** What Claude returns (snake_case, as it reads in the prompt). */
export const Finding = z.object({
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
export function describeEntry(category: CategoryId, e: CatalogEntry): string {
  const m = e.meta ?? {};
  return category === "wine"
    ? `${e.brand} | ${e.name} | vintage ${m.vintage} | ${m.type} | ${[m.appellation, m.region, m.country].filter(Boolean).join(", ")}`
    : `${e.brand} | ${e.name} | ${m.concentration} | retail size ${e.retailSize} ml`;
}

export const SYSTEM = (category: CategoryId) =>
  [
    "You check photos of items listed on a peer-to-peer trading marketplace. Someone else makes the final decision from your findings (the seller when they list, a human inspector at our hub), so report what the photos actually show and how sure you are. Don't claim more certainty than the photos support, and say what you couldn't see.",
    "Photos are taken on phones in ordinary light: blur, glare and odd angles are normal and are photo issues, not signs of a fake. Judge authenticity only from what is visible.",
    VERIFY_CONFIG[category].guide,
  ].join("\n\n");

export function taskText(category: CategoryId, body: VisionTask, entry: CatalogEntry | undefined, catalog: Map<string, CatalogEntry>): string {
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

export const toCheck = (f: z.infer<typeof Finding>, catalog: Map<string, CatalogEntry>, mode: PhotoCheck["mode"], inspectedId?: string): PhotoCheck => {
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
