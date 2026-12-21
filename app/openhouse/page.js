import OpenHouseKiosk from "./OpenHouseKiosk";
import { openHouseOptions } from "../../lib/listings";
import "./openhouse.css";

// Team-only open house sign-in for the iPad. Not linked from the nav, footer or sitemap,
// and kept out of search results (here and in middleware.js).
export const metadata = {
  title: "Open House Sign-In | Dynamic Duo LI",
  description: "Open house sign-in.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/openhouse" },
  // Home Screen app (iPad): only this page links the manifest, so the rest of the site is unchanged.
  manifest: "/openhouse-manifest.json",
  appleWebApp: { capable: true, title: "Open House", statusBarStyle: "black-translucent" },
};
export const viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, themeColor: "#1d2a3a" };

export default function OpenHousePage() {
  return <OpenHouseKiosk options={openHouseOptions()} />;
}
