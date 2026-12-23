import { siteStats, latestSoldDate } from "../../../lib/site-stats";
import { publicWalkthroughs } from "../../../lib/walkthroughs";
import { publicListings, listingSlug, sideLabel } from "../../../lib/listings";

// Public, read-only feed of the shared site data: team stats, walkthrough videos and listings.
// Any site Lucas or Nick build can fetch https://www.dynamicduoli.com/api/team-data.
// Uses the same filtered helpers as the site, so 74 W Hoffman, rentals/leases and sold homes
// older than 12 months are never included. Only public listing fields are returned
// (no agent names, descriptions or other internal fields).
export const revalidate = 3600;

const SITE = "https://www.dynamicduoli.com";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

const abs = (p) => (p ? (p.startsWith("http") ? p : SITE + p) : null);

function publicListing(l) {
  const photos = (l.photos || []).map((p) => abs(p + ".webp"));
  return {
    mls: String(l.mls),
    slug: listingSlug(l),
    url: `${SITE}/listings/${listingSlug(l)}`,
    address: l.address,
    town: l.town || "",
    county: l.county || null,
    status: l.status,
    side: l.side || null,
    sideLabel: l.side ? sideLabel(l.side) : null,
    listPrice: l.listPrice ?? null,
    soldPrice: l.status === "Sold" ? l.soldPrice ?? null : null,
    soldDate: l.status === "Sold" ? l.soldDate ?? null : null,
    beds: l.beds ?? null,
    baths: l.baths ?? null,
    photos,
    thumbnail: photos.length ? abs(l.photos[0] + "-sm.webp") : null,
    instagramUrl: l.instagramUrl || null,
  };
}

export async function GET() {
  const now = new Date();
  const s = siteStats(now);
  const list = publicListings(now).map(publicListing);
  const by = (st) => list.filter((l) => l.status === st);
  const sold = by("Sold").sort((a, b) => String(b.soldDate || "").localeCompare(String(a.soldDate || "")));
  const body = {
    updatedAt: now.toISOString(),
    dataAsOf: latestSoldDate() || null,
    source: SITE,
    stats: {
      allTime: s.allTime,
      last12: s.last12,
      buyerSideAll: s.buyerSideAll,
      listingSideAll: s.listingSideAll,
      zillowReviews: s.zillowReviews,
      zillowReviewsByAgent: s.zillowReviewsByAgent,
    },
    walkthroughs: publicWalkthroughs().map((w) => ({ ...w, thumbnail: abs(w.thumbnail) })),
    listings: { active: by("Active"), pending: by("Pending"), sold },
  };
  return Response.json(body, { headers: CORS });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
