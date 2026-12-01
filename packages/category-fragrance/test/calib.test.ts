import { it } from "vitest";
import { findTrades, projectCatalog } from "@qzips/core";
import { fragrancePlugin, loadSeed } from "../src";

it.skipIf(!process.env.CALIB)("dump scores", () => {
  const s = loadSeed();
  for (const uid of ["u-avery", "u-jordan", "u-sam"]) for (const mode of ["familiar", "balanced", "discovery"] as const) {
    const t = findTrades({ mode, plugin: fragrancePlugin, catalog: s.catalog, comps: s.comps, itemsByUser: s.itemsByUser, viewerId: uid, limit: 8 });
    console.log(uid, mode);
    for (const x of t) {
      const m = x.me.receivesScores;
      console.log(
        `${x.me.gives.entry.name} -> ${x.them.gives.entry.name} | mut ${x.mutualScore.toFixed(2)} rec ${m.recommendation.toFixed(2)} sim ${m.similarity.overall.toFixed(2)} aff ${m.affinity.toFixed(2)} nov ${m.novelty.toFixed(2)} ser ${m.serendipity.toFixed(2)} gap ${m.gapFill.toFixed(2)} ${m.certaintyGrade} | them ${x.them.receivesScores.recommendation.toFixed(2)} | $${x.me.givesValue.estimate}±${x.me.givesValue.margin} vs $${x.them.givesValue.estimate} cash ${x.suggestedCash}`,
      );
    }
  }
  console.log(JSON.stringify(projectCatalog(fragrancePlugin, s.entries).axes));
});
