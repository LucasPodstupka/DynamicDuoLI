export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "894840983673149";

// Skip Meta Pixel on the offline iPad open-house sign-in kiosk so team devices do not pollute retargeting.
export function isPixelExcludedPath(pathname) {
  if (!pathname) return false;
  return pathname === "/openhouse" || pathname.startsWith("/openhouse/");
}

// High-intent seller, valuation, and listing pages fire ViewContent for warm retargeting audiences.
export function getViewContentPayload(pathname) {
  if (!pathname) return null;
  if (pathname === "/sell") {
    return { content_name: "Sell Your Home", content_category: "seller_valuation" };
  }
  if (pathname === "/relist") {
    return { content_name: "Relist Second Look", content_category: "seller_valuation" };
  }
  if (pathname === "/grade") {
    return { content_name: "Report Card Mailer", content_category: "seller_valuation" };
  }
  if (pathname === "/newyears") {
    return { content_name: "New Years Home Value", content_category: "seller_valuation" };
  }
  if (pathname === "/welcome") {
    return { content_name: "Welcome Seller Guide", content_category: "seller_valuation" };
  }
  if (pathname === "/listings") {
    return { content_name: "Long Island Listings", content_category: "listings" };
  }
  if (pathname.startsWith("/listings/")) {
    const slug = pathname.slice("/listings/".length).replace(/\/$/, "");
    return { content_name: slug || "Listing Detail", content_category: "listing_detail" };
  }
  return null;
}

export function trackMetaEvent(eventName, params) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  if (params) window.fbq("track", eventName, params);
  else window.fbq("track", eventName);
}
