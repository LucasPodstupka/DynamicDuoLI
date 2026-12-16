import FeedbackForm from "./FeedbackForm";
import { openHouseOptions } from "../../../lib/listings";
import { WEB3FORMS_KEY, TEAM_EMAILS } from "../../../lib/web3forms";
import "../openhouse.css";
import "./feedback.css";

// Public open house feedback page, linked from the follow-up emails the team sends by hand.
// No team PIN. Not linked from the nav, footer or sitemap, and kept out of search results
// (here and in middleware.js, which noindexes everything under /openhouse).
export const metadata = {
  title: "Open House Feedback | Dynamic Duo LI",
  description: "Tell us what you thought of the house.",
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  alternates: { canonical: "/openhouse/feedback" },
};
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#1d2a3a" };

const BLOCKED = /74\s+w(est)?\.?\s+hoffman/i; // buyer-side only, never published
const one = (v, max) => String(Array.isArray(v) ? v[0] : v || "").replace(/[<>]/g, "").trim().slice(0, max);

export default function FeedbackPage({ searchParams }) {
  const h = one(searchParams?.h, 40);
  const listing = h && h !== "o" ? openHouseOptions().find((o) => o.id === h) : null;
  let address = listing ? listing.address : one(searchParams?.a, 120);
  let town = listing ? listing.town : one(searchParams?.t, 80);
  if (BLOCKED.test(address)) { address = ""; town = ""; }
  const firstName = one(searchParams?.n, 40).split(/\s+/)[0];
  return <FeedbackForm h={listing ? h : h === "o" ? "o" : ""} address={address} town={town} firstName={firstName} accessKey={WEB3FORMS_KEY} teamEmails={TEAM_EMAILS} />;
}
