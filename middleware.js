import { NextResponse } from "next/server";

// Keep preview / *.vercel.app hosts out of search results; www.dynamicduoli.com is canonical.
export function middleware(req) {
  const res = NextResponse.next();
  const host = (req.headers.get("host") || "").split(":")[0];
  if (host.endsWith(".vercel.app")) res.headers.set("X-Robots-Tag", "noindex");
  // Hidden client page (sent by link only): never indexed on any host.
  if (req.nextUrl.pathname.startsWith("/welcome")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Hidden expired-listing page (sent by link only): never indexed on any host.
  if (req.nextUrl.pathname.startsWith("/relist") || req.nextUrl.pathname.startsWith("/second-look")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // New Year's mailer page (QR code on letters): keep out of search results.
  if (req.nextUrl.pathname.startsWith("/newyears")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Report card mailer page (QR code on expired-listing cards): keep out of search results.
  if (req.nextUrl.pathname.startsWith("/grade")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // Team-only open house sign-in (iPad): never indexed on any host.
  if (req.nextUrl.pathname.startsWith("/openhouse")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: "/:path*" };
