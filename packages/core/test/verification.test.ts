import { describe, expect, it } from "vitest";
import { assessInspection, fillFromWeight, verifyListing, type PhotoCheck, type ValuationParams } from "../src";

const params: ValuationParams = { unit: "ml", noCompDiscount: 0.3, fillUncertainty: 0.05, minMargin: 0.1, ownerPriceWeight: 0.2, sizeElasticity: 0 };
const photo = (over: Partial<PhotoCheck> = {}): PhotoCheck => ({
  labelText: "", fillReasoning: "", authenticity: "no-concerns", flags: [], photoIssues: [], checkedAt: "2026-12-04T00:00:00Z", ...over,
});

describe("fillFromWeight", () => {
  it("turns gross minus empty weight into ml and fill", () => {
    const r = fillFromWeight({ grossG: 400, emptyG: 330, density: 0.875 }, 100);
    expect(r!.ml).toBeCloseTo(80);
    expect(r!.fill).toBeCloseTo(0.8);
  });
  it("never goes below empty or above full", () => {
    expect(fillFromWeight({ grossG: 300, emptyG: 330, density: 0.875 }, 100)!.fill).toBe(0);
    expect(fillFromWeight({ grossG: 500, emptyG: 330, density: 0.875 }, 100)!.fill).toBe(1);
  });
  it("needs every number", () => {
    expect(fillFromWeight({ grossG: 400, emptyG: 0, density: 0.875 }, 100)).toBeNull();
  });
});

describe("assessInspection", () => {
  it("passes a clean photo and a scale reading that matches", () => {
    expect(assessInspection(0.8, { photo: photo(), scaleFill: 0.79 }, params).recommendation).toBe("pass");
  });
  it("fails when the scale shows less than listed", () => {
    const a = assessInspection(0.8, { photo: photo(), scaleFill: 0.6 }, params);
    expect(a.recommendation).toBe("fail");
    expect(a.measuredBy).toBe("scale");
  });
  it("only asks for a closer look when the photo alone looks low", () => {
    expect(assessInspection(0.8, { photo: photo({ fillEstimate: 0.6 }) }, params).recommendation).toBe("look-closer");
  });
  it("prefers the scale over the photo estimate", () => {
    expect(assessInspection(0.8, { photo: photo({ fillEstimate: 0.5 }), scaleFill: 0.8 }, params).measuredFill).toBe(0.8);
  });
  it("fails on a serious flag even when the fill is right", () => {
    const a = assessInspection(0.8, { photo: photo({ flags: [{ issue: "Misspelled brand name", severity: "serious" }] }), scaleFill: 0.8 }, params);
    expect(a.recommendation).toBe("fail");
    expect(a.reasons[0]).toBe("Misspelled brand name");
  });
  it("asks for a closer look on warnings or unclear photos", () => {
    expect(assessInspection(0.8, { photo: photo({ flags: [{ issue: "Cap looks loose", severity: "warning" }] }), scaleFill: 0.8 }, params).recommendation).toBe("look-closer");
    expect(assessInspection(0.8, { photo: photo({ authenticity: "cannot-tell" }), scaleFill: 0.8 }, params).recommendation).toBe("look-closer");
    expect(assessInspection(0.8, { scaleFill: 0.8 }, params).recommendation).toBe("look-closer");
  });
});

describe("verifyListing", () => {
  const listing = { catalogId: "12", size: 100, fill: 0.8 };
  const scan = (over: Partial<PhotoCheck> = {}) => photo({ mode: "identify", catalogId: "12", matchConfidence: 0.95, sizeEstimate: 100, fillEstimate: 0.8, ...over });
  const opts = { checkSize: true };

  it("verifies the right item with the listed amount", () => {
    const v = verifyListing(listing, scan(), params, opts);
    expect(v.verdict).toBe("verified");
    expect(v.reasons).toEqual([]);
  });
  it("verifies an inspect check of the listed item", () => {
    expect(verifyListing(listing, scan({ mode: "inspect", catalogId: undefined }), params, opts).verdict).toBe("verified");
  });
  it("sends it for review without a check", () => {
    expect(verifyListing(listing, undefined, params).verdict).toBe("needs-review");
  });
  it("sends it for review when the scan matched another item or none", () => {
    expect(verifyListing(listing, scan({ catalogId: "13" }), params, opts).itemOk).toBe(false);
    expect(verifyListing(listing, scan({ catalogId: undefined }), params, opts).itemOk).toBe(false);
  });
  it("sends it for review when the match is unsure", () => {
    expect(verifyListing(listing, scan({ matchConfidence: 0.6 }), params, opts).verdict).toBe("needs-review");
  });
  it("sends it for review on any warning, concern or unclear authenticity", () => {
    expect(verifyListing(listing, scan({ flags: [{ issue: "Cap looks replaced", severity: "warning" }] }), params, opts).verdict).toBe("needs-review");
    expect(verifyListing(listing, scan({ authenticity: "concerns" }), params, opts).verdict).toBe("needs-review");
    expect(verifyListing(listing, scan({ authenticity: "cannot-tell" }), params, opts).verdict).toBe("needs-review");
  });
  it("sends it for review when less is left than listed", () => {
    const v = verifyListing(listing, scan({ fillEstimate: 0.6 }), params, opts);
    expect(v.amountOk).toBe(false);
    expect(v.reasons[0]).toMatch(/60%.*80%/);
  });
  it("allows the photo tolerance, and only notes when more is left", () => {
    expect(verifyListing(listing, scan({ fillEstimate: 0.72 }), params, opts).verdict).toBe("verified");
    const more = verifyListing(listing, scan({ fillEstimate: 1 }), params, opts);
    expect(more.verdict).toBe("verified");
    expect(more.notes).toHaveLength(1);
  });
  it("checks the label size only when asked", () => {
    expect(verifyListing(listing, scan({ sizeEstimate: 50 }), params, opts).amountOk).toBe(false);
    expect(verifyListing(listing, scan({ sizeEstimate: 50 }), params).amountOk).toBe(true);
  });
  it("needs a fill reading", () => {
    expect(verifyListing(listing, scan({ fillEstimate: undefined }), params, opts).verdict).toBe("needs-review");
  });
});
