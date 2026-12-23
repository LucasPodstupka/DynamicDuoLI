// /newyears mailer helpers shared by the server page and the client components.

// Keep only simple characters so a tampered QR link can't inject anything into the email or the Calendly link.
export const cleanBucket = (v) => String(v || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20);

// "Book a 10 Minute Call" Calendly link with mailer tracking tags, so Calendly bookings can be tied
// back to the New Year's letter and its bucket (?bucket=1|2|3 on the QR code).
const CALENDLY_URL = "https://calendly.com/nickbarberio-therealtyadvisors/seller-intro-consultation";
export function calendlyHref(bucket) {
  const b = cleanBucket(bucket);
  const tags = "utm_source=ny_mailer&utm_campaign=meta_2027";
  return `${CALENDLY_URL}?${tags}${b ? `&utm_content=bucket${b}` : ""}`;
}

