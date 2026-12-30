// /relist server helpers: event classification and the Google Sheet forwarder, used by the
// /api/second-look/* routes. No personalization: the ?h=CODE lookup and the codes table were
// removed (Lucas, Dec 8). No IP addresses are read or stored anywhere in this file.

const WEBHOOK = () => process.env.SECOND_LOOK_SHEET_WEBHOOK_URL || "";
const SECRET = () => process.env.SECOND_LOOK_SHEET_SECRET || "";

const prune = (arr, now, ms) => { while (arr.length && now - arr[0] > ms) arr.shift(); };

// ---- Events ----
export const EVENTS = ["open", "call_tap", "form_started", "form_submitted"];

// ISO timestamp in Eastern time with its offset, e.g. 2026-12-02T16:20:00-05:00.
export function easternIso(d = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "longOffset",
  }).formatToParts(d).map((p) => [p.type, p.value]));
  const off = (parts.timeZoneName || "GMT-05:00").replace("GMT", "") || "+00:00";
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${off}`;
}

const BOT_RE = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|facebot|meta-external|twitterbot|linkedinbot|slackbot|slack-imgproxy|whatsapp|telegrambot|discordbot|skypeuripreview|applebot|googlebot|google-inspectiontool|googleother|adsbot|mediapartners|apis-google|feedfetcher|bingbot|bingpreview|yandex|baiduspider|duckduckbot|embedly|pinterest|redditbot|vkshare|curl|wget|python|httpx|aiohttp|node-fetch|undici|axios|go-http-client|java\/|okhttp|libwww|headless|phantomjs|puppeteer|playwright|selenium|lighthouse|chrome-lighthouse|vercel-screenshot|vercelbot/i;
export const isBot = (ua) => !ua || BOT_RE.test(ua);
export const uaClass = (ua) => (/iphone|ipod|android.*mobile|mobile safari|windows phone|blackberry|opera mini|ipad|android/i.test(ua || "") ? "phone" : "desktop");

// Forward a payload to the Google Sheet web app, if configured. Never throws.
export async function toSheet(payload) {
  const url = WEBHOOK();
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // Apps Script reads e.postData.contents
      body: JSON.stringify({ ...payload, key: SECRET() || undefined }),
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Letter code from the /grade mailer QR. Same 4 character format the sheet script (normCode_) accepts.
export function normCode(c) {
  const v = String(c || "").trim().toUpperCase();
  return /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/.test(v) ? v : "";
}

// Build one event row: event, time, device class, bot flag, and the letter code when there is one
// (/grade only). No IP, no address, no name.
export function eventRow(event, rawCode, headers) {
  const code = normCode(rawCode);
  const ua = headers.get("user-agent") || "";
  const prefetch = /prefetch|prerender/i.test(headers.get("purpose") || headers.get("sec-purpose") || "");
  return { type: "event", event, ...(code ? { code } : {}), timestamp: easternIso(), user_agent_class: uaClass(ua), bot: isBot(ua) || prefetch };
}

// Simple global burst limiter for the API routes (no IPs).
export function makeLimiter(max, ms) {
  const hits = [];
  return () => {
    const now = Date.now();
    prune(hits, now, ms);
    if (hits.length >= max) return false;
    hits.push(now);
    return true;
  };
}
