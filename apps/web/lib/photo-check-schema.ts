/**
 * Shape check for a PhotoCheck that arrives from a browser (inside a team
 * review), so a malformed one can't break the screens that show it.
 */
import type { PhotoCheck } from "@qzips/core";
import { z } from "zod";

const str = (max: number) => z.string().max(max);
const unit = z.number().min(0).max(1);

export const PhotoCheckSchema = z.object({
  id: str(100).optional(),
  mode: z.enum(["identify", "inspect"]).optional(),
  catalogId: str(50).optional(),
  matchConfidence: unit.optional(),
  labelText: str(2000),
  batchCode: str(200).optional(),
  sizeEstimate: z.number().positive().max(10_000).optional(),
  fillEstimate: unit.optional(),
  fillReasoning: str(2000),
  authenticity: z.enum(["no-concerns", "concerns", "cannot-tell"]),
  flags: z.array(z.object({ issue: str(500), severity: z.enum(["info", "warning", "serious"]) })).max(30),
  photoIssues: z.array(str(500)).max(30),
  checkedAt: z.iso.datetime(),
}) satisfies z.ZodType<PhotoCheck>;
