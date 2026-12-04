import { it } from "vitest";
import { findTrades, projectCatalog } from "@qzips/core";
import { loadSeed, winePlugin } from "../src";

it.skipIf(!process.env.CALIB)("dump scores", () => {
  const s = loadSeed();
  for (const uid of ["1", "5"]) {
    console.log("USER", uid, s.itemsByUser.get(uid)!.map((i) => `${s.catalog.get(i.catalogId)!.name} x${i.size}`).join("; "));
    for (const mode of ["familiar", "discovery"] as const) {
      const t = findTrades({ mode, plugin: winePlugin, catalog: s.catalog, comps: s.comps, itemsByUser: s.itemsByUser, viewerId: uid, limit: 4 });
      for (const x of t)
        console.log(
          mode,
          `${x.me.gives.entry.name} x${x.me.gives.item.size} ($${x.me.givesValue.estimate}) -> ${x.them.gives.entry.name} x${x.them.gives.item.size} ($${x.them.givesValue.estimate}) cash ${x.suggestedCash} sim ${x.me.receivesScores.similarity.overall.toFixed(2)}`,
        );
    }
  }
  console.log(JSON.stringify(projectCatalog(winePlugin, s.entries).axes));
});
