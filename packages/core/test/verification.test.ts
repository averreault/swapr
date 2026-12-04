import { describe, expect, it } from "vitest";
import { assessInspection, fillFromWeight, type PhotoCheck, type ValuationParams } from "../src";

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
