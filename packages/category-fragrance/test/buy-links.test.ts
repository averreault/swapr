import { describe, expect, it } from "vitest";
import { loadSeed } from "../src";

const seed = loadSeed();
const brandDomain = new Map(seed.rows.brands.map((b) => [b.brand_name, (b.brand_domain ?? "").replace(/^www\./, "")]));
const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

describe("buy-new links (data/buy_links.csv)", () => {
  const links = seed.rows.buyLinks;

  it("every link belongs to a real fragrance and is https", () => {
    for (const l of links) {
      expect(seed.catalog.has(l.fragrance_id), l.fragrance_id).toBe(true);
      expect(new URL(l.url).protocol, l.url).toBe("https:");
    }
  });

  it("each link points at the store it claims to be", () => {
    for (const l of links) {
      if (l.retailer === "Jomashop") expect(host(l.url), l.url).toBe("jomashop.com");
      else if (l.retailer === "FragranceNet") expect(new URL(l.url).hostname, l.url).toBe("www.fragrancenet.com");
      else {
        expect(l.kind, l.url).toBe("brand");
        const domain = brandDomain.get(l.retailer);
        expect(domain, `unknown brand ${l.retailer}`).toBeTruthy();
        expect(host(l.url).endsWith(domain!), `${l.url} is not on ${domain}`).toBe(true);
      }
    }
  });

  it("has no duplicate store for the same fragrance", () => {
    const seen = new Set<string>();
    for (const l of links) {
      const k = `${l.fragrance_id}|${l.retailer}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });

  it("lists discounters before the brand's own store on each entry", () => {
    for (const e of seed.entries) {
      const kinds = (e.buyNew ?? []).map((l) => l.kind);
      const firstBrand = kinds.indexOf("brand");
      if (firstBrand >= 0) expect(kinds.slice(firstBrand).every((k) => k === "brand"), e.name).toBe(true);
    }
  });
});
