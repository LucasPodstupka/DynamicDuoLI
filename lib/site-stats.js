// Single source of truth for the team stat numbers shown across the site
// (homepage hero, /welcome, /newyears, /relist, /buy, /sell, the homepage reviews teaser)
// and served to other sites by /api/team-data.
//
// - Homes sold / sold volume (all-time since 2021, and last 12 months) are counted from
//   data/listings.json + data/past-sales.json through dealStats() in lib/listings.js, so every
//   newly closed deal added by the daily MLS refresh bumps the totals automatically.
//   Same rules as the rest of the site: no rentals, no 74 W Hoffman, NYC (Queens) sales left out.
// - Zillow review counts come from the per-agent "count" in data/reviews.json (the number Zillow
//   shows on each profile), so updating that count updates every page.
import { dealStats, shortMoney, isNYC, allDeals } from "./listings";
import { zillowReviewCounts } from "./review-counts";

export { zillowReviewCounts };

export function siteStats(now = new Date()) {
  const d = dealStats(now);
  const z = zillowReviewCounts();
  return {
    allTime: {
      count: d.allTime.count,
      volume: d.allTime.volume,
      volumeLabel: shortMoney(d.allTime.volume),
      since: d.allTime.since,
    },
    last12: {
      count: d.last12.count,
      volume: d.last12.volume,
      volumeLabel: shortMoney(d.last12.volume),
    },
    buyerSideAll: d.buyerSideAll,
    listingSideAll: d.listingSideAll,
    zillowReviews: z.total,
    zillowReviewsWithoutLucas: z.withoutLucas,
    zillowReviewsByAgent: z.byAgent,
  };
}

// Latest sold date in the data, used as a stable "data as of" stamp.
export function latestSoldDate() {
  return allDeals()
    .filter((l) => l.status === "Sold" && l.soldDate && !isNYC(l))
    .reduce((m, l) => (l.soldDate > m ? l.soldDate : m), "");
}
