import OpenHouseKiosk from "./OpenHouseKiosk";
import { openHouseOptions } from "../../lib/listings";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../lib/web3forms";
import "./openhouse.css";

// Team-only open house sign-in for the iPad. Not linked from the nav, footer or sitemap,
// and kept out of search results (here and in middleware.js).
export const metadata = {
  title: "Open House Sign-In | Dynamic Duo LI",
  description: "Open house sign-in.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/openhouse" },
};
export const viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, themeColor: "#1d2a3a" };

export default function OpenHousePage() {
  return <OpenHouseKiosk options={openHouseOptions()} accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} />;
}
