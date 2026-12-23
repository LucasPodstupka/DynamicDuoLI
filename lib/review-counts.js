// Zillow review counts from data/reviews.json. Uses each agent's "count" (the number Zillow shows
// on their profile), not the number of review texts copied into the file.
// Kept separate from lib/site-stats.js so client components can use it without bundling listing data.
import REV from "../data/reviews.json";

export const zillowReviewCounts = () => {
  const byAgent = Object.fromEntries(REV.agents.map((a) => [a.key, a.count]));
  const total = REV.agents.reduce((n, a) => n + (a.count || 0), 0);
  // /welcome and /relist intentionally leave Lucas's reviews out for now (see lib/proof-blocks.js).
  const withoutLucas = REV.agents.filter((a) => a.key !== "lucas").reduce((n, a) => n + (a.count || 0), 0);
  return { total, withoutLucas, byAgent };
};
