// /second-look server helpers: code lookup (Google Sheet webhook first, then the JSON file),
// a lookup rate limiter, and event classification. Server-only: imported by the page (a server
// component) and the API routes, never by a client component, so the codes table never ships
// to the browser. No IP addresses are read or stored anywhere in this file.
import CODES from "../data/second-look-codes.json";

export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{4}$`);

export function normalizeCode(raw) {
  const c = String(Array.isArray(raw) ? raw[0] : raw || "").trim().toUpperCase();
  return CODE_RE.test(c) ? c : "";
}

const WEBHOOK = () => process.env.SECOND_LOOK_SHEET_WEBHOOK_URL || "";
const SECRET = () => process.env.SECOND_LOOK_SHEET_SECRET || "";

// ---- Rate limiting (global sliding windows, per server instance, no IPs) ----
// Code space is 31^4 = 923,521. Allowing at most MAX_MISSES unknown codes per minute
// (across everyone) makes walking through codes impractical, while real visitors with a
// valid code are almost never affected. When a window is full the page simply renders
// the generic version, with no error.
const WINDOW_MS = 60_000;
const MAX_LOOKUPS = 120;
const MAX_MISSES = 20;
const BURST_MS = 1_000;
const MAX_BURST = 10;
const lookups = [];
const misses = [];
const prune = (arr, now, ms) => { while (arr.length && now - arr[0] > ms) arr.shift(); };

export function lookupAllowed(now = Date.now()) {
  prune(lookups, now, WINDOW_MS);
  prune(misses, now, WINDOW_MS);
  const burst = lookups.filter((t) => now - t < BURST_MS).length;
  if (lookups.length >= MAX_LOOKUPS || misses.length >= MAX_MISSES || burst >= MAX_BURST) return false;
  lookups.push(now);
  return true;
}
const recordMiss = (now = Date.now()) => misses.push(now);

// Small cache of sheet hits so repeat opens don't wait on the sheet.
const cache = new Map();
const CACHE_MS = 5 * 60_000;

const clean = (s, max = 160) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const shape = (r, code) => (r && r.address ? { code, address: clean(r.address), firstName: clean(r.first_name, 60), town: clean(r.town, 60) } : null);

async function fromSheet(code) {
  const url = WEBHOOK();
  if (!url) return undefined;
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.row;
  try {
    const u = new URL(url);
    u.searchParams.set("action", "lookup");
    u.searchParams.set("code", code);
    if (SECRET()) u.searchParams.set("key", SECRET());
    const res = await fetch(u, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(1500) });
    if (!res.ok) return undefined;
    const out = await res.json();
    const row = out && out.found ? shape(out, code) : null;
    if (row) cache.set(code, { at: Date.now(), row });
    return row || undefined; // not in the sheet: still try the JSON file
  } catch {
    return undefined; // slow or down: fall back to the JSON file
  }
}

function fromFile(code) {
  return shape((CODES.codes || []).find((r) => String(r.code).toUpperCase() === code), code);
}

// Returns { code, address, firstName, town } for one valid code, or null. Never throws.
export async function lookupCode(raw) {
  const code = normalizeCode(raw);
  if (!code) return null;
  if (!lookupAllowed()) return null;
  const row = (await fromSheet(code)) || fromFile(code);
  if (!row) recordMiss();
  return row;
}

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

// Build one event row. Only code, time, device class and bot flag. No IP, no address, no name.
export function eventRow(event, code, headers) {
  const ua = headers.get("user-agent") || "";
  const prefetch = /prefetch|prerender/i.test(headers.get("purpose") || headers.get("sec-purpose") || "");
  return { type: "event", event, code: normalizeCode(code), timestamp: easternIso(), user_agent_class: uaClass(ua), bot: isBot(ua) || prefetch };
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
