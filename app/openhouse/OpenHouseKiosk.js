"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BUYER_TYPES, buyerTypeLabels, followupEmail, feedbackLink, mailtoHref } from "../../lib/openhouseFollowup";
import { TEAM_PUBLIC, memberById, cleanCohosts } from "../../lib/openhouseTeam";
import { easternDate, easternMs, fmtWindow, fmtTime } from "../../lib/openhouseSummary";

// iPad open house sign-in. The team picks the open house address once (saved on this iPad,
// locked behind a team PIN the team sets on the device), then visitors sign in one after another.
// Each sign-in is saved on the iPad first and sent to /api/openhouse (Google Sheet copy when
// OPEN_HOUSE_SHEET_WEBHOOK_URL is set). Unsent sheet copies retry automatically.
// The team is NOT emailed after each sign-in. Instead, the team sets the open house start and end
// time on setup, and after the end time the iPad asks /api/openhouse/summary to send ONE email
// listing everyone who signed in (see the summary section below).

const KEY = "ddli-openhouse-v1";
const LEADS = "ddli-openhouse-leads-v1";
const TSESS = "ddli-openhouse-team-session-v1";
const SUMS = "ddli-openhouse-summaries-v1"; // sessionId -> summary email status, saved on this iPad only
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); // signed-in team member + session token, saved on this iPad only
const OTHER = "__other";

const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

async function hashPin(pin) {
  const txt = "ddli-oh:" + pin;
  if (globalThis.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 5381; for (const c of txt) h = ((h << 5) + h + c.charCodeAt(0)) | 0; // non-HTTPS fallback (local testing)
  return "d" + (h >>> 0).toString(16);
}

function easternIso(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "longOffset" }).formatToParts(d).map((x) => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute + ":" + p.second + ((p.timeZoneName || "GMT-05:00").replace("GMT", "") || "+00:00");
}
const niceTime = (iso) => { try { return new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " ET"; } catch { return iso; } };
const digits = (s) => String(s || "").replace(/\D/g, "");
const emailOk = (s) => !s || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);

const COLS = [["at", "Signed in (ET)"], ["ohAddress", "Open house address"], ["ohTown", "Open house town"], ["mls", "MLS #"], ["name", "Name"], ["currentStreet", "Current street address"], ["currentTown", "Current town"], ["phone", "Phone"], ["email", "Email"], ["ownRent", "Own or rent"], ["agent", "Working with an agent"], ["agentName", "Agent name"], ["agentContact", "Agent phone / brokerage"], ["buyerTypes", "Buyer type"], ["summary", "Summary sent"], ["sheet", "Saved to sheet"], ["fuTemplate", "Follow-up email version"], ["fuLink", "Feedback link"], ["fuSent", "Follow-up marked sent"], ["fuSentVia", "Follow-up sent by"], ["host", "Host"], ["cohosts", "Co-hosts"]];

// Older sign-ins on the iPad stored one "currentAddress" ("street, town"). Split it for display.
const curStreet = (l) => (l.currentStreet != null ? l.currentStreet : String(l.currentAddress || "").split(",")[0].trim());
const curTown = (l) => (l.currentTown != null ? l.currentTown : String(l.currentAddress || "").split(",").slice(1).join(",").trim());
const buyerText = (l) => buyerTypeLabels(l.buyerTypes).join(", ");
const hostName = (id) => (memberById(id) ? memberById(id).name : "");
const cohostNames = (ids) => (Array.isArray(ids) ? ids : []).map(hostName).filter(Boolean).join(", ");
const cohostEmails = (ids, hostId) => cleanCohosts(ids, hostId).map((id) => memberById(id).email);
// Who the follow-up comes from: whoever is signed in now, else whoever hosted when the visitor signed in.
const senderFor = (l, team) => (team && team.member ? memberById(team.member.id) : null) || memberById(l.host) || null;
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

// Give up on a request that hangs (weak Wi-Fi at the house) so nothing waits on it forever.
async function fetchT(url, opts = {}, ms = 15000) {
  const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ac ? setTimeout(() => ac.abort(), ms) : null;
  try { return await fetch(url, ac ? { ...opts, signal: ac.signal } : opts); }
  finally { if (t) clearTimeout(t); }
}

async function sendSheet(lead) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "no";
  try {
    const res = await fetchT("/api/openhouse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) });
    const out = await res.json().catch(() => ({}));
    return out.ok ? (out.stored ? "yes" : "off") : "no";
  } catch { return "no"; }
}

// ---- offline Home Screen app -------------------------------------------------------------------
// Registers /openhouse-sw.js (scope /openhouse) and, once it controls the page, hands it every file
// this page loaded so the very first online visit is enough to work offline afterwards.
const SW_URL = "/openhouse-sw.js";
function collectAssetUrls() {
  const urls = new Set(["/openhouse", "/openhouse-manifest.json", "/logo.png", "/apple-touch-icon.png", "/icon-512.png"]);
  document.querySelectorAll("script[src]").forEach((e) => urls.add(e.src));
  document.querySelectorAll('link[rel="stylesheet"][href], link[rel="preload"][href], link[rel="manifest"][href], link[rel="apple-touch-icon"][href], link[rel="icon"][href]').forEach((e) => urls.add(e.href));
  document.querySelectorAll("img[src]").forEach((e) => { if (e.src && !e.src.startsWith("data:")) urls.add(e.src); });
  try { performance.getEntriesByType("resource").forEach((e) => { if (/\/_next\/static\/|\/listings\/|\/logo\.png/.test(e.name)) urls.add(e.name); }); } catch {}
  return [...urls].filter((u) => { try { const x = new URL(u, location.href); return x.origin === location.origin && !x.pathname.startsWith("/api/"); } catch { return false; } });
}
function warmOfflineCache() {
  const sw = navigator.serviceWorker.controller;
  if (!sw) return;
  const send = () => { try { sw.postMessage({ type: "CACHE_URLS", urls: collectAssetUrls() }); } catch {} };
  send();
  setTimeout(send, 2500); // fonts and lazy images can finish after hydration
}
function OfflineNote({ where, online, offlineReady }) {
  if (where === "setup") {
    return (
      <div className="ohk-offline" role="status">
        <p className="ohk-offline-tip">For no-Wi-Fi open houses on iPad: open in Safari on Wi-Fi, tap Share &rarr; Add to Home Screen.</p>
        {offlineReady && online && <span className="ohk-offline-badge ok">&#10003; Offline ready</span>}
        {!online && <span className="ohk-offline-badge off">Offline. Setup and sign-ins still work on this iPad.</span>}
      </div>
    );
  }
  return (
    <p className={"ohk-offline-team " + (!online ? "off" : offlineReady ? "ok" : "")} role="status">
      {!online ? "Offline. Sign-ins save on this iPad and sync when Wi-Fi returns."
        : offlineReady ? "\u2713 Offline ready. This iPad can run the sign-in with no Wi-Fi."
        : "Online. Saving for offline use\u2026"}
    </p>
  );
}
// ------------------------------------------------------------------------------------------------

// ---- soft sign-in chime (Web Audio, works offline) -------------------------------------------
// A gentle two-tone chime (G5 -> C6, soft sine with a little triangle) so an agent in another room
// hears that someone signed in. playSignInChime() must be called straight from a tap/submit
// (a user gesture) so iPad Safari allows the sound. It never throws: no audio = silent sign-in.
let audioCtx = null;
function getAudioCtx() {
  try {
    const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    if (!audioCtx || audioCtx.state === "closed") audioCtx = new AC();
    if (audioCtx.state === "suspended" && audioCtx.resume) { const r = audioCtx.resume(); if (r && r.catch) r.catch(() => {}); }
    return audioCtx;
  } catch { return null; }
}
function playSignInChime() {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return false;
    const t0 = ctx.currentTime + 0.01;
    [[784, 0], [1046.5, 0.14]].forEach(([freq, off]) => {
      const start = t0 + off, end = start + 0.24;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.22, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      g.connect(ctx.destination);
      [["sine", 1], ["triangle", 0.25]].forEach(([type, lvl]) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.setValueAtTime(freq, start);
        const gg = ctx.createGain(); gg.gain.setValueAtTime(lvl, start);
        o.connect(gg); gg.connect(g);
        o.start(start); o.stop(end + 0.02);
      });
    });
    try { window.__ohkChimes = (window.__ohkChimes || 0) + 1; } catch {}
    return true;
  } catch { return false; }
}
// Sign-ins for the current open house session (older leads without a sessionId count too).
const inSession = (l, cfg) => !l.sessionId || l.sessionId === cfg.sessionId;
// ------------------------------------------------------------------------------------------------

export default function OpenHouseKiosk({ options }) {
  const [ready, setReady] = useState(false);
  const [cfg, setCfg] = useState(null); // { id, label, photo, pinHash }
  const [leads, setLeads] = useState([]);
  const [view, setView] = useState("form"); // form | thanks | pin | team
  const [preselect, setPreselect] = useState("");
  const [pinNext, setPinNext] = useState("team"); // where the PIN modal goes once unlocked: team | pick
  const [pinBack, setPinBack] = useState("form"); // view to return to if the PIN modal is cancelled
  const [team, setTeam] = useState(null); // { token, member: { id, first, name, email }, exp }
  const [signinCfg, setSigninCfg] = useState("checking"); // checking | ready | not_setup | offline
  const [summaries, setSummaries] = useState({}); // sessionId -> { status: sending|sent|failed, ... }
  const [online, setOnline] = useState(true);
  const [offlineReady, setOfflineReady] = useState(false);
  const leadsRef = useRef([]);
  const cfgRef = useRef(null);
  const summariesRef = useRef({});
  const teamRef = useRef(null);
  cfgRef.current = cfg; teamRef.current = team;

  const setAllLeads = (next) => { leadsRef.current = next; setLeads(next); save(LEADS, next); };

  useEffect(() => {
    const q = new URLSearchParams(location.search).get("listing");
    if (q && options.some((o) => o.id === q)) setPreselect(q);
    let c = load(KEY, null);
    if (c && !c.address) c = { ...c, address: c.label || "", town: c.town || "" };
    if (c && !c.sessionId) { c = { ...c, sessionId: newId() }; save(KEY, c); }
    setCfg(c);
    // Older sign-ins (before sessions) belong to the open house that's set up now.
    const l = load(LEADS, []).map((x) => (c && !x.sessionId ? { ...x, sessionId: c.sessionId } : x)); leadsRef.current = l; setLeads(l);
    setSummaries(load(SUMS, {}));
    const t = load(TSESS, null);
    if (t && t.token && t.member && (!t.exp || t.exp * 1000 > Date.now())) setTeam(t);
    else if (t) localStorage.removeItem(TSESS);
    setReady(true);
  }, [options]);

  // Is team sign-in set up on the server, and is the saved sign-in still good?
  useEffect(() => {
    if (!ready) return;
    const t = load(TSESS, null);
    const check = () => fetchT("/api/openhouse/team", { headers: t && t.token ? { Authorization: "Bearer " + t.token } : {}, cache: "no-store" }, 8000)
      .then((r) => r.json())
      .then((o) => {
        if (!o.configured) return setSigninCfg("not_setup");
        if (t && t.token && o.signedIn === false) { localStorage.removeItem(TSESS); setTeam(null); }
        setSigninCfg("ready");
      })
      .catch(() => setSigninCfg("offline"));
    check();
    // Started offline: check again once Wi-Fi is back so team sign-in shows up.
    const on = () => setSigninCfg((s) => { if (s === "offline") check(); return s; });
    addEventListener("online", on);
    return () => removeEventListener("online", on);
  }, [ready]);
  const signOutTeam = () => { localStorage.removeItem(TSESS); setTeam(null); };

  // Retry anything that didn't reach the sheet (offline at the open house, etc.).
  const retrying = useRef(false);
  async function retryUnsent() {
    if (retrying.current) return;
    retrying.current = true;
    try {
      for (const lead of leadsRef.current.filter((x) => x.sheet === "no")) {
        const upd = { ...lead };
        upd.sheet = await sendSheet(upd);
        setAllLeads(leadsRef.current.map((x) => (x.id === upd.id ? upd : x)));
      }
    } finally { retrying.current = false; }
  }
  useEffect(() => {
    if (!ready) return;
    retryUnsent();
    const on = () => retryUnsent();
    const vis = () => { if (document.visibilityState === "visible") retryUnsent(); };
    addEventListener("online", on);
    document.addEventListener("visibilitychange", vis);
    const t = setInterval(on, 120000);
    return () => { removeEventListener("online", on); document.removeEventListener("visibilitychange", vis); clearInterval(t); };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Connection status + offline app setup.
  useEffect(() => {
    const upd = () => setOnline(navigator.onLine !== false);
    upd();
    addEventListener("online", upd); addEventListener("offline", upd);
    const onMsg = (e) => { if (e.data && e.data.type === "CACHED") setOfflineReady(!!e.data.ready); };
    let onCtl = null;
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.addEventListener("message", onMsg);
      navigator.serviceWorker.register(SW_URL, { scope: "/openhouse" }).then((reg) => {
        const warm = () => { if (navigator.serviceWorker.controller) warmOfflineCache(); };
        onCtl = warm;
        navigator.serviceWorker.addEventListener("controllerchange", onCtl);
        warm();
        if (reg.installing) reg.installing.addEventListener("statechange", warm);
      }).catch(() => {});
    }
    return () => {
      removeEventListener("online", upd); removeEventListener("offline", upd);
      if ("serviceWorker" in navigator) { navigator.serviceWorker.removeEventListener("message", onMsg); if (onCtl) navigator.serviceWorker.removeEventListener("controllerchange", onCtl); }
    };
  }, []);
  // Back online: refresh the saved copy of the page so new listings are there next time it's offline.
  useEffect(() => {
    if (!online || !("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return;
    warmOfflineCache();
  }, [online]);

  async function submitLead(fields) {
    const lead = { id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), at: easternIso(), sessionId: cfg.sessionId || "", ohAddress: cfg.address, ohTown: cfg.town, mls: cfg.id === OTHER ? "" : cfg.id, host: cfg.host || "", cohostIds: Array.isArray(cfg.cohostIds) ? cfg.cohostIds : [], ...fields, sheet: "no" };
    setAllLeads([...leadsRef.current, lead]); // saved on the iPad before anything is sent
    setView("thanks");
    const sheet = await sendSheet(lead);
    setAllLeads(leadsRef.current.map((x) => (x.id === lead.id ? { ...x, sheet } : x)));
  }

  // ---- end-of-open-house summary ----------------------------------------------------------------
  const sending = useRef(new Set());
  function setSummary(sid, v) {
    const stored = load(SUMS, {});
    const next = { ...stored, [sid]: { ...(stored[sid] || {}), ...v } };
    save(SUMS, next); summariesRef.current = next; setSummaries(next);
  }
  const sessionLeads = (sid) => leadsRef.current.filter((l) => !l.sessionId || l.sessionId === sid);

  async function sendSummary(sid, early) {
    const c = cfgRef.current;
    if (!c || c.sessionId !== sid || sending.current.has(sid)) return;
    const st = (load(SUMS, {})[sid] || {});
    if (st.status === "sent") return;
    sending.current.add(sid);
    const endedEarly = early || !!st.endedEarly;
    const endedAt = early ? easternIso() : st.endedAt || "";
    setSummary(sid, { status: "sending", endedEarly, endedAt, tries: (st.tries || 0) + 1, lastTry: Date.now() });
    const rows = sessionLeads(sid);
    const t = teamRef.current;
    // Signed-in host: sent through their Gmail to them (co-hosts cc'd) when their app password is set.
    // Nobody signed in, or Gmail not set up: the server falls back to the team inbox.
    let useToken = !!(t && t.token && c.host);
    try {
      const res = await fetchT("/api/openhouse/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(useToken ? { Authorization: "Bearer " + t.token } : {}) },
        body: JSON.stringify({
          sessionId: sid, ohAddress: c.address, ohTown: c.town || "", mls: c.id === OTHER ? "" : c.id,
          ohDate: c.ohDate || "", startTime: c.startTime || "", endTime: c.endTime || "",
          cohostIds: Array.isArray(c.cohostIds) ? c.cohostIds : [], endedEarly, endedAt,
          rows: rows.map((l) => ({ at: l.at, ohAddress: l.ohAddress, name: l.name, currentStreet: curStreet(l), currentTown: curTown(l), phone: l.phone, email: l.email, ownRent: l.ownRent, agent: l.agent, agentName: l.agentName, agentContact: l.agentContact, buyerTypes: l.buyerTypes || [] })),
        }),
      });
      let o = await res.json().catch(() => ({}));
      if (res.status === 401 && useToken) {
        // Team sign-in expired: still get the summary to the team inbox (Web3Forms fallback).
        useToken = false;
        const res2 = await fetchT("/api/openhouse/summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          sessionId: sid, ohAddress: c.address, ohTown: c.town || "", mls: c.id === OTHER ? "" : c.id,
          ohDate: c.ohDate || "", startTime: c.startTime || "", endTime: c.endTime || "",
          cohostIds: Array.isArray(c.cohostIds) ? c.cohostIds : [], endedEarly, endedAt,
          rows: rows.map((l) => ({ at: l.at, ohAddress: l.ohAddress, name: l.name, currentStreet: curStreet(l), currentTown: curTown(l), phone: l.phone, email: l.email, ownRent: l.ownRent, agent: l.agent, agentName: l.agentName, agentContact: l.agentContact, buyerTypes: l.buyerTypes || [] })),
        }) });
        o = await res2.json().catch(() => ({}));
      }
      if (o.ok) setSummary(sid, { status: "sent", at: easternIso(), via: o.via, to: o.to, cc: o.cc || [], count: rows.length });
      else setSummary(sid, { status: "failed", error: o.message || "Send failed" });
    } catch {
      setSummary(sid, { status: "failed", error: "Couldn't reach the site" });
    } finally { sending.current.delete(sid); }
  }

  function checkSummary() {
    const c = cfgRef.current;
    if (!c || !c.sessionId) return;
    const st = load(SUMS, {})[c.sessionId] || {};
    if (st.status === "sent" || sending.current.has(c.sessionId)) return;
    const endMs = easternMs(c.ohDate, c.endTime);
    const due = st.endedEarly || (!Number.isNaN(endMs) && Date.now() >= endMs);
    if (!due) return;
    // A "sending" left behind by a closed tab counts as failed after 2 minutes.
    if (st.status === "sending" && Date.now() - (st.lastTry || 0) < 120000) return;
    // Back off a little between retries after a failure.
    if (st.status === "failed" && Date.now() - (st.lastTry || 0) < 60000) return;
    sendSummary(c.sessionId, false);
  }
  useEffect(() => {
    if (!ready) return;
    checkSummary();
    const t = setInterval(checkSummary, 20000);
    const on = () => { if (document.visibilityState === "visible") checkSummary(); };
    const back = () => {
      const c = cfgRef.current;
      if (c && c.sessionId && (load(SUMS, {})[c.sessionId] || {}).status === "failed") setSummary(c.sessionId, { lastTry: 0 });
      checkSummary();
    };
    addEventListener("online", back);
    document.addEventListener("visibilitychange", on);
    return () => { clearInterval(t); removeEventListener("online", on); removeEventListener("online", back); document.removeEventListener("visibilitychange", on); };
  }, [ready, cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  const endNow = () => {
    const c = cfgRef.current;
    if (!c || !c.sessionId) return;
    const st = load(SUMS, {})[c.sessionId] || {};
    if (st.status === "sent") return;
    sendSummary(c.sessionId, true);
  };
  const retrySummary = () => {
    const c = cfgRef.current;
    if (!c || !c.sessionId) return;
    const st = load(SUMS, {})[c.sessionId] || {};
    if (st.status === "sent") return;
    setSummary(c.sessionId, { lastTry: 0 });
    sendSummary(c.sessionId, false);
  };
  // ------------------------------------------------------------------------------------------------

  if (!ready) return <main className="ohk"><div className="ohk-loading">Loading…</div></main>;
  const onSignedIn = (t) => { save(TSESS, t); setTeam(t); };
  if (!cfg) {
    // Fresh iPad: sign in as yourself first (unless team sign-in isn't set up on the server yet,
    // or the iPad is offline), then pick the address and co-hosts.
    if (!team && signinCfg === "checking") return <main className="ohk"><div className="ohk-loading">Loading…</div></main>;
    if (!team && signinCfg === "ready") return <TeamSignIn onDone={onSignedIn} />;
    return <Setup options={options} preselect={preselect} team={team} online={online} offlineReady={offlineReady} onDone={(c) => { save(KEY, c); setCfg(c); }} />;
  }

  return (
    <main className="ohk">
      {view !== "pick" && (
      <header className="ohk-top">
        <button type="button" className="ohk-logobtn" onClick={() => { setPinNext("pick"); setPinBack(view === "thanks" ? "thanks" : "form"); setView("pin"); }} aria-label="Pick a different open house">
          <img src="/logo.png" alt="" className="ohk-logo" />
          <span className="ohk-brand">Dynamic Duo LI<small>The Realty Advisors</small></span>
        </button>
        {(view === "form" || view === "thanks" || view === "pin") && (() => {
          const n = leads.filter((l) => inSession(l, cfg)).length;
          return <span className="ohk-count" role="status" aria-live="polite" aria-label={n + " sign-in" + (n === 1 ? "" : "s") + " at this open house"} title={n + " signed in at this open house"}><b>{n}</b><small>signed in</small></span>;
        })()}
        <button type="button" className="ohk-teambtn" onClick={() => { setPinNext("team"); setPinBack(view === "thanks" ? "thanks" : "form"); setView("pin"); }} aria-label="Team settings">Team</button>
      </header>
      )}
      {view === "pick" ? null : view === "thanks" ? <Thanks onDone={() => setView("form")} /> : (
        <SignIn cfg={cfg} onSubmit={submitLead} chime={cfg.chime !== false} />
      )}
      {view === "pin" && <Pin pinHash={cfg.pinHash} onCancel={() => setView(pinBack)} onOk={() => setView(pinNext)} />}
      {view === "pick" && (
        // Came back from the sign-in screen via the logo: pick a house again. The PIN, sign-ins,
        // summaries and team sign-in all stay as they are.
        <Setup embedded options={options} existing={cfg} team={team} online={online} offlineReady={offlineReady} onCancel={() => setView("form")}
          onDone={(c) => {
            const sent = (load(SUMS, {})[cfg.sessionId] || {}).status === "sent";
            const moved = c.address !== cfg.address || (c.town || "") !== (cfg.town || "");
            // A different house, or the same house after its summary already went out = a new open house.
            const n = moved || sent ? { ...cfg, ...c, sessionId: newId(), ohDate: easternDate() } : { ...cfg, ...c, sessionId: cfg.sessionId, ohDate: cfg.ohDate || easternDate() };
            save(KEY, n); setCfg(n); setView("form");
          }} />
      )}
      {view === "team" && (
        <Team cfg={cfg} options={options} leads={leads} team={team} signinCfg={signinCfg} summary={summaries[cfg.sessionId] || null} onChime={(on) => { const n = { ...cfgRef.current, chime: on }; save(KEY, n); setCfg(n); }} onEndNow={endNow} onRetrySummary={retrySummary} onSignedIn={onSignedIn} onSignOut={signOutTeam} onClose={() => setView("form")}
          onChange={(c) => {
            let n = { ...cfg, ...c };
            // A different address after this open house's summary already went out = a new open house.
            const sent = (load(SUMS, {})[cfg.sessionId] || {}).status === "sent";
            if (sent && c.address && (c.address !== cfg.address || (c.town || "") !== (cfg.town || ""))) n = { ...n, sessionId: newId(), ohDate: easternDate(), startTime: "", endTime: "" }; // new times needed
            save(KEY, n); setCfg(n); setView("form");
          }}
          onRetry={retryUnsent}
          onMarkSent={(id) => setAllLeads(leadsRef.current.map((x) => (x.id === id ? { ...x, fuSentAt: easternIso() } : x)))}
          onServiceSent={(ids) => setAllLeads(leadsRef.current.map((x) => (ids.includes(x.id) ? { ...x, fuServiceSentAt: easternIso() } : x)))}
          onClear={() => { setAllLeads([]); }}
          online={online} offlineReady={offlineReady} onReset={() => { localStorage.removeItem(KEY); localStorage.removeItem(TSESS); localStorage.removeItem(SUMS); summariesRef.current = {}; setSummaries({}); setTeam(null); setAllLeads([]); setCfg(null); setView("form"); }} />
      )}
    </main>
  );
}

function AddressPicker({ options, value, other, onValue, onOther, id = "ohk-listing" }) {
  // Custom dropdown so each option can show the street on one line and the town on the next
  // (a native <select> can't). Opens in place, big touch rows, scrolls if long.
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => [...new Set(options.map((o) => o.group))], [options]);
  const sel = options.find((o) => o.id === value);
  const pick = (v) => { onValue(v); setOpen(false); };
  const Two = ({ a, t }) => (<span className="ohk-two"><b>{a}</b>{t ? <small>{t}</small> : null}</span>);
  return (
    <>
      <span className="ohk-label" id={id + "-l"}>Open house address</span>
      <button type="button" id={id} className="ohk-input ohk-dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={id + "-l " + id} onClick={() => setOpen((o) => !o)}>
        {sel ? <Two a={sel.address} t={sel.town} /> : value === OTHER ? <Two a="Other address" t="Type it in below" /> : <span className="ohk-ph">Choose the address…</span>}
      </button>
      {open && (
        <div className="ohk-dd-list" role="listbox" aria-labelledby={id + "-l"}>
          {groups.map((g) => (
            <div key={g}>
              <div className="ohk-dd-group">{g}</div>
              {options.filter((o) => o.group === g).map((o) => (
                <button type="button" role="option" aria-selected={o.id === value} key={o.id} className={"ohk-dd-opt" + (o.id === value ? " on" : "")} onClick={() => pick(o.id)}><Two a={o.address} t={o.town} /></button>
              ))}
            </div>
          ))}
          <div className="ohk-dd-group">Not on the site</div>
          <button type="button" role="option" aria-selected={value === OTHER} className={"ohk-dd-opt" + (value === OTHER ? " on" : "")} onClick={() => pick(OTHER)}><Two a="Other address" t="Type the street and town" /></button>
        </div>
      )}
      {value === OTHER && (
        <div className="ohk-row2 ohk-other">
          <div><label className="ohk-label" htmlFor={id + "-st"}>Street address</label><input id={id + "-st"} className="ohk-input" value={other.street} onChange={(e) => onOther({ ...other, street: e.target.value })} autoCapitalize="words" /></div>
          <div><label className="ohk-label" htmlFor={id + "-tn"}>Town</label><input id={id + "-tn"} className="ohk-input" value={other.town} onChange={(e) => onOther({ ...other, town: e.target.value })} autoCapitalize="words" /></div>
        </div>
      )}
    </>
  );
}
const joinLabel = (a, t) => [a, t].filter(Boolean).join(", ");
const pickCfg = (options, value, other) => {
  if (value === OTHER) { const address = other.street.trim(), town = other.town.trim(); return { id: OTHER, address, town, label: address ? joinLabel(address, town) : "", photo: null }; }
  const o = options.find((x) => x.id === value);
  return o ? { id: o.id, address: o.address, town: o.town, label: o.label, photo: o.photo } : null;
};

// Team member sign-in: pick your email, enter your password. The server checks it and returns a
// signed session token that stays on this iPad (30 days) and is needed to send follow-ups.
function TeamSignIn({ onDone, onCancel, title = "Team sign-in", sub = "Sign in with your team email. Follow-ups to visitors will come from you." }) {
  const [email, setEmail] = useState(TEAM_PUBLIC[0].email);
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault();
    if (!pw) return setErr("Enter your password.");
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/openhouse/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
      const o = await r.json().catch(() => ({}));
      if (o.ok && o.token && o.member) { onDone({ token: o.token, member: o.member, exp: o.exp }); return; }
      setErr(o.message || "Couldn't sign in. Try again.");
    } catch { setErr("Can't reach the site right now. Check the internet and try again."); }
    setBusy(false);
  }
  return (
    <main className="ohk ohk-setup">
      <form className="ohk-card ohk-signin" onSubmit={go} noValidate>
        <div className="ohk-card-head">
          <span className="ohk-eyebrow">Team only</span>
          <h1 className="ohk-h1">{title}</h1>
          <p className="ohk-sub">{sub}</p>
        </div>
        <div className="ohk-body">
          <span className="ohk-label" id="ohk-team-email-l">Your email</span>
          <div className="ohk-teamlist" role="radiogroup" aria-labelledby="ohk-team-email-l">
            {TEAM_PUBLIC.map((m) => (
              <button type="button" role="radio" aria-checked={email === m.email} key={m.id} className={"ohk-teamopt" + (email === m.email ? " on" : "")} onClick={() => setEmail(m.email)}>
                <b>{m.name}</b><small>{m.email}</small>
              </button>
            ))}
          </div>
          <label className="ohk-label" htmlFor="ohk-team-pw">Password</label>
          <input id="ohk-team-pw" className="ohk-input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          {err && <p className="ohk-err" role="alert">{err}</p>}
          <div className="ohk-sa-actions ohk-signin-actions">
            {onCancel && <button type="button" className="ohk-ghost" onClick={onCancel}>Cancel</button>}
            <button className="ohk-submit ohk-sa-btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          </div>
          <p className="ohk-fine">You stay signed in on this iPad for 30 days.</p>
        </div>
      </form>
    </main>
  );
}

function CohostPicker({ host, value, onChange }) {
  const others = TEAM_PUBLIC.filter((m) => m.id !== host);
  return (
    <fieldset className="ohk-full ohk-fs ohk-cohosts">
      <legend className="ohk-label">Who else is running it with you? <span className="ohk-opt">(optional, they get cc&rsquo;d on the follow-ups)</span></legend>
      <div className="ohk-types">
        {others.map((m) => {
          const on = value.includes(m.id);
          return (
            <label key={m.id} className={"ohk-check ohk-type" + (on ? " on" : "")}>
              <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])} />
              <span className="ohk-box" aria-hidden="true" />
              <span>{m.name}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

// Required start + end time for today's open house. <input type="time"> uses the iPad's clock.
function TimeFields({ start, end, onStart, onEnd, id = "ohk" }) {
  return (
    <div className="ohk-row2 ohk-times">
      <div><label className="ohk-label" htmlFor={id + "-start"}>Open house starts <em>*</em></label><input id={id + "-start"} className="ohk-input" type="time" value={start} onChange={(e) => onStart(e.target.value)} /></div>
      <div><label className="ohk-label" htmlFor={id + "-end"}>Open house ends <em>*</em></label><input id={id + "-end"} className="ohk-input" type="time" value={end} onChange={(e) => onEnd(e.target.value)} /></div>
    </div>
  );
}
const timeError = (start, end) => (!start || !end ? "Set the open house start and end time." : end <= start ? "The end time has to be after the start time." : "");

function Setup({ options, preselect, team, online = true, offlineReady = false, onDone, existing = null, embedded = false, onCancel = null }) {
  // existing: an open house is already set up on this iPad and the team came back to pick a house.
  // The address, times and co-hosts start filled in, and the saved team PIN is kept.
  const again = !!existing;
  const known = again && options.some((o) => o.id === existing.id);
  const [value, setValue] = useState(again ? (known ? existing.id : existing.id === OTHER ? OTHER : "") : preselect || "");
  const [other, setOther] = useState(again && existing.id === OTHER ? { street: existing.address || "", town: existing.town || "" } : { street: "", town: "" });
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [cohosts, setCohosts] = useState(() => (again ? cleanCohosts(existing.cohostIds, team && team.member ? team.member.id : existing.host) : []));
  const [start, setStart] = useState(again ? existing.startTime || "" : "");
  const [end, setEnd] = useState(again ? existing.endTime || "" : "");
  const [newPin, setNewPin] = useState(false); // "change PIN" on the pick-again screen
  const askPin = !again || newPin;
  const [err, setErr] = useState("");
  const host = team && team.member ? team.member.id : again ? existing.host || "" : "";
  async function go(e) {
    e.preventDefault();
    const c = pickCfg(options, value, other);
    if (!c || !c.label) return setErr("Pick the open house address.");
    const te = timeError(start, end);
    if (te) return setErr(te);
    if (askPin) {
      if (!/^\d{4,8}$/.test(pin)) return setErr("Set a team PIN of 4 to 8 digits.");
      if (pin !== pin2) return setErr("The two PINs don't match.");
    }
    const pinHash = askPin ? await hashPin(pin) : existing.pinHash;
    onDone({ ...c, host, cohostIds: cleanCohosts(cohosts, host), pinHash, setAt: new Date().toISOString(), sessionId: newId(), ohDate: easternDate(), startTime: start, endTime: end });
  }
  const body = (
    <>
      <form className="ohk-card" onSubmit={go} noValidate>
        <div className="ohk-card-head">
          <span className="ohk-eyebrow">Team setup</span>
          <h1 className="ohk-h1">{again ? "Pick an open house" : "Open house sign-in"}</h1>
          <p className="ohk-sub">{again ? "Pick the address and times, then tap Start sign-in. Your team PIN stays the same, and sign-ins already saved on this iPad are kept." : "Pick the address and times for today, then set a team PIN. Visitors can't change the address or see sign-ins without the PIN."}</p>
        </div>
        <div className="ohk-body">
          {team && team.member && <p className="ohk-signedas">Signed in as <b>{team.member.name}</b> · {team.member.email}</p>}
          <AddressPicker options={options} value={value} other={other} onValue={setValue} onOther={setOther} />
          {host && <CohostPicker host={host} value={cohosts} onChange={setCohosts} />}
          <TimeFields start={start} end={end} onStart={(v) => { setStart(v); setErr(""); }} onEnd={(v) => { setEnd(v); setErr(""); }} />
          <p className="ohk-note ohk-time-note">After the end time, one email with everyone who signed in goes to {host ? "you" + (cohosts.length ? " (co-hosts cc'd)" : "") : "the team inbox"}. No emails go out after each sign-in.</p>
          {again && !newPin && (
            <p className="ohk-note ohk-pin-kept">Team PIN: saved on this iPad. <button type="button" className="ohk-linkbtn" onClick={() => setNewPin(true)}>Change PIN</button></p>
          )}
          {askPin && (
          <div className="ohk-row2">
            <div><label className="ohk-label" htmlFor="ohk-pin">Team PIN</label><input id="ohk-pin" className="ohk-input" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value).slice(0, 8))} /></div>
            <div><label className="ohk-label" htmlFor="ohk-pin2">Repeat PIN</label><input id="ohk-pin2" className="ohk-input" type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={(e) => setPin2(digits(e.target.value).slice(0, 8))} /></div>
          </div>
          )}
          {err && <p className="ohk-err" role="alert">{err}</p>}
          <button className="ohk-submit" type="submit">Start sign-in</button>
          <p className="ohk-fine">The address and PIN are saved on this iPad only.</p>
          <OfflineNote where="setup" online={online} offlineReady={offlineReady} />
        </div>
      </form>
    </>
  );
  if (embedded) {
    return (
      <div className="ohk-setup ohk-repick">
        <header className="ohk-top">
          <img src="/logo.png" alt="Dynamic Duo LI" className="ohk-logo" />
          <span className="ohk-brand">Dynamic Duo LI<small>The Realty Advisors</small></span>
          {onCancel && <button type="button" className="ohk-teambtn ohk-backbtn" onClick={onCancel}>Back to sign-in</button>}
        </header>
        {body}
      </div>
    );
  }
  return <main className="ohk ohk-setup">{body}</main>;
}

const EMPTY = { name: "", currentStreet: "", currentTown: "", phone: "", email: "", ownRent: "", agent: false, agentName: "", agentContact: "", buyerTypes: [], website: "" };

function SignIn({ cfg, onSubmit, chime = true }) {
  const [f, setF] = useState(EMPTY);
  const [bad, setBad] = useState({});
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e && e.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e }));
  function go(e) {
    e.preventDefault();
    if (f.website) { setF(EMPTY); return; } // honeypot
    const b = {};
    if (!f.name.trim()) b.name = 1;
    if (digits(f.phone).length < 10) b.phone = 1;
    if (!emailOk(f.email.trim())) b.email = 1;
    if (f.agent && !f.agentName.trim()) b.agentName = 1;
    if (f.agent && !f.agentContact.trim()) b.agentContact = 1;
    setBad(b);
    if (Object.keys(b).length) {
      setErr(b.agentName || b.agentContact ? "Please add your agent's info." : "Please fill in the highlighted fields.");
      return;
    }
    setErr("");
    if (chime) playSignInChime(); // straight from the submit tap so iPad Safari plays it
    onSubmit({
      name: f.name.trim(), currentStreet: f.currentStreet.trim(), currentTown: f.currentTown.trim(), phone: f.phone.trim(), email: f.email.trim(),
      ownRent: f.ownRent, agent: f.agent ? "Yes" : "No",
      agentName: f.agent ? f.agentName.trim() : "", agentContact: f.agent ? f.agentContact.trim() : "",
      buyerTypes: BUYER_TYPES.filter(([k]) => f.buyerTypes.includes(k)).map(([k]) => k),
    });
    setF(EMPTY); setBad({});
  }
  const cls = (k) => "ohk-input" + (bad[k] ? " invalid" : "");
  return (
    <section className="ohk-stage">
      <div className="ohk-hero">
        {cfg.photo && <img className="ohk-hero-img" src={cfg.photo} alt="" />}
        <div className="ohk-hero-txt">
          <span className="ohk-eyebrow">Welcome to the open house</span>
          <h1 className="ohk-h1">{cfg.address}</h1>
          {cfg.town && <p className="ohk-town">{cfg.town}</p>}
          <p className="ohk-sub">Please sign in before you take a look around.</p>
        </div>
      </div>
      <form className="ohk-card ohk-form" onSubmit={go} noValidate autoComplete="off">
        <input type="text" name="website" value={f.website} onChange={set("website")} className="ohk-hp" tabIndex={-1} aria-hidden="true" />
        <div className="ohk-body">
          <div className="ohk-grid">
            <div className="ohk-full"><label className="ohk-label" htmlFor="ohk-name">Name <em>*</em></label><input id="ohk-name" className={cls("name")} value={f.name} onChange={set("name")} autoCapitalize="words" enterKeyHint="next" /></div>
            <div><label className="ohk-label" htmlFor="ohk-addr">Current street address</label><input id="ohk-addr" className="ohk-input" value={f.currentStreet} onChange={set("currentStreet")} autoCapitalize="words" autoComplete="off" /></div>
            <div><label className="ohk-label" htmlFor="ohk-curtown">Current town</label><input id="ohk-curtown" className="ohk-input" value={f.currentTown} onChange={set("currentTown")} autoCapitalize="words" autoComplete="off" /></div>
            <div><label className="ohk-label" htmlFor="ohk-phone">Phone number <em>*</em></label><input id="ohk-phone" className={cls("phone")} type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} /></div>
            <div><label className="ohk-label" htmlFor="ohk-email">Email</label><input id="ohk-email" className={cls("email")} type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" value={f.email} onChange={set("email")} /></div>
            <fieldset className="ohk-full ohk-fs">
              <legend className="ohk-label">Do you own or rent?</legend>
              <div className="ohk-choices">
                {["Own", "Rent"].map((v) => (
                  <button key={v} type="button" className={"ohk-choice" + (f.ownRent === v ? " on" : "")} aria-pressed={f.ownRent === v} onClick={() => setF((p) => ({ ...p, ownRent: p.ownRent === v ? "" : v }))}>{v}</button>
                ))}
              </div>
            </fieldset>
            <label className="ohk-full ohk-check">
              <input type="checkbox" checked={f.agent} onChange={set("agent")} />
              <span className="ohk-box" aria-hidden="true" />
              <span>I&rsquo;m working with an agent</span>
            </label>
            {f.agent && (
              <>
                <div><label className="ohk-label" htmlFor="ohk-aname">Agent&rsquo;s name <em>*</em></label><input id="ohk-aname" className={cls("agentName")} value={f.agentName} onChange={set("agentName")} autoCapitalize="words" /></div>
                <div><label className="ohk-label" htmlFor="ohk-acontact">Agent&rsquo;s phone or brokerage <em>*</em></label><input id="ohk-acontact" className={cls("agentContact")} value={f.agentContact} onChange={set("agentContact")} /></div>
              </>
            )}
            <fieldset className="ohk-full ohk-fs">
              <legend className="ohk-label">Which of these fits you? <span className="ohk-opt">(optional, check any)</span></legend>
              <div className="ohk-types">
                {BUYER_TYPES.map(([k, label]) => {
                  const on = f.buyerTypes.includes(k);
                  return (
                    <label key={k} className={"ohk-check ohk-type" + (on ? " on" : "")}>
                      <input type="checkbox" checked={on} onChange={() => setF((p) => ({ ...p, buyerTypes: on ? p.buyerTypes.filter((x) => x !== k) : [...p.buyerTypes, k] }))} />
                      <span className="ohk-box" aria-hidden="true" />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
          {err && <p className="ohk-err" role="alert">{err}</p>}
          <button className="ohk-submit" type="submit">Sign in</button>
          <p className="ohk-fine">We&rsquo;ll only use this to follow up about homes. We never sell your info.</p>
        </div>
      </form>
    </section>
  );
}

function Thanks({ onDone }) {
  // Stays up until the visitor taps Continue, so the agent can see from across the room that they signed in.
  return (
    <section className="ohk-stage ohk-thanks">
      <div className="ohk-check-big" aria-hidden="true">✓</div>
      <h1 className="ohk-h1">Thanks for signing in!</h1>
      <p className="ohk-sub">Enjoy the tour. Let us know if you have any questions.</p>
      <p className="ohk-thanks-note">Please grab a copy of the listing and a business card on your way in.</p>
      <button type="button" className="ohk-submit ohk-continue" onClick={onDone}>Continue</button>
    </section>
  );
}

function Pin({ pinHash, onOk, onCancel }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  async function go(e) { e.preventDefault(); if ((await hashPin(pin)) === pinHash) onOk(); else { setErr("Wrong PIN."); setPin(""); } }
  return (
    <div className="ohk-modal" role="dialog" aria-modal="true" aria-label="Team PIN">
      <form className="ohk-card ohk-pin" onSubmit={go}>
        <div className="ohk-body">
          <label className="ohk-label" htmlFor="ohk-pinin">Team PIN</label>
          <input id="ohk-pinin" className="ohk-input" type="password" inputMode="numeric" autoFocus autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value).slice(0, 8))} />
          {err && <p className="ohk-err" role="alert">{err}</p>}
          <div className="ohk-row2"><button type="button" className="ohk-ghost" onClick={onCancel}>Cancel</button><button className="ohk-submit" type="submit">Unlock</button></div>
        </div>
      </form>
    </div>
  );
}

function Team({ cfg, options, leads, team, online = true, offlineReady = false, signinCfg, summary, onChime, onEndNow, onRetrySummary, onSignedIn, onSignOut, onClose, onChange, onRetry, onClear, onReset, onMarkSent, onServiceSent }) {
  const [value, setValue] = useState(cfg.id);
  const [other, setOther] = useState(cfg.id === OTHER ? { street: cfg.address, town: cfg.town } : { street: "", town: "" });
  const me = team && team.member ? team.member : null;
  const [cohosts, setCohosts] = useState(() => cleanCohosts(cfg.cohostIds, me ? me.id : cfg.host));
  const [signingIn, setSigningIn] = useState(false);
  const hasTimes = !!(cfg.startTime && cfg.endTime && cfg.ohDate);
  const [tStart, setTStart] = useState(cfg.startTime || "");
  const [tEnd, setTEnd] = useState(cfg.endTime || "");
  const [tErr, setTErr] = useState("");
  const sheetUnsent = leads.filter((l) => l.sheet === "no").length;
  const sessLeads = leads.filter((l) => !l.sessionId || l.sessionId === cfg.sessionId);
  const sumSent = !!(summary && summary.status === "sent");
  const endMs = easternMs(cfg.ohDate, cfg.endTime);
  const endPassed = !Number.isNaN(endMs) && Date.now() >= endMs;
  function saveTimes() {
    const te = timeError(tStart, tEnd);
    if (te) return setTErr(te);
    setTErr("");
    onChange({ startTime: tStart, endTime: tEnd, ohDate: cfg.ohDate || easternDate() });
  }
  const ccList = (summary && Array.isArray(summary.cc) ? summary.cc : []).join(", ");
  let sumText;
  if (!summary || !summary.status) {
    sumText = !hasTimes ? "Set the open house times below so the summary can go out."
      : "Summary goes out after " + fmtTime(cfg.endTime) + " with everyone who signed in (" + sessLeads.length + " so far). The sign-in page needs to be open on this iPad at some point after the end time.";
  } else if (summary.status === "sending") sumText = "Sending the summary…";
  else if (summary.status === "sent") sumText = "Summary sent to " + (summary.to || "the team") + (ccList ? " (cc " + ccList + ")" : "") + " at " + niceTime(summary.at).replace(/^.*?, /, "") + " · " + (summary.count || 0) + " sign-in" + (summary.count === 1 ? "" : "s");
  else if (!online) sumText = "Summary will send automatically when Wi-Fi is back (" + sessLeads.length + " sign-in" + (sessLeads.length === 1 ? "" : "s") + " so far).";
  else sumText = "Summary failed, retry" + (summary.error ? " (" + summary.error + ")" : "") + ". It also retries by itself while this page is open.";
  function download() {
    const rows = [COLS.map((c) => c[1]), ...leads.map((l) => COLS.map(([k]) => (k === "currentStreet" ? curStreet(l) : k === "currentTown" ? curTown(l) : k === "buyerTypes" ? buyerText(l) : k === "fuTemplate" ? (l.email ? followupEmail(l).templateName : "") : k === "fuLink" ? (l.email ? feedbackLink(l) : "") : k === "fuSent" ? (l.email ? (l.fuServiceSentAt || l.fuSentAt ? "Yes" : "No") : "") : k === "fuSentVia" ? (l.email ? (l.fuServiceSentAt ? "Send all" : l.fuSentAt ? "By hand" : "") : "") : k === "host" ? hostName(l.host) : k === "cohosts" ? cohostNames(l.cohostIds) : k === "summary" ? (sumSent && (!l.sessionId || l.sessionId === cfg.sessionId) ? "Yes" : "Not yet") : k === "sheet" ? (l.sheet === "yes" ? "Yes" : l.sheet === "off" ? "Sheet not set up" : "Not yet") : k === "at" ? niceTime(l.at) : l[k])))];
    const blob = new Blob([rows.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "open-house-signins-" + new Date().toISOString().slice(0, 10) + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <div className="ohk-modal" role="dialog" aria-modal="true" aria-label="Team settings">
      <div className="ohk-card ohk-team">
        <div className="ohk-card-head ohk-team-head">
          <div><span className="ohk-eyebrow">Team only</span><h2 className="ohk-h2">Open house settings</h2></div>
          <button type="button" className="ohk-ghost" onClick={onClose}>Done</button>
        </div>
        <div className="ohk-body">
          <OfflineNote where="team" online={online} offlineReady={offlineReady} />
          <AddressPicker id="ohk-listing2" options={options} value={value} other={other} onValue={setValue} onOther={setOther} />
          {me ? (
            <>
              <div className="ohk-signedas ohk-signedas-row"><span>Signed in as <b>{me.name}</b> · {me.email}{cfg.host && cfg.host !== me.id ? " · this open house was set up by " + hostName(cfg.host) : ""}</span><button type="button" className="ohk-ghost ohk-signout" onClick={onSignOut}>Sign out</button></div>
              <CohostPicker host={me.id} value={cohosts} onChange={setCohosts} />
            </>
          ) : signinCfg === "ready" ? (
            signingIn ? <div className="ohk-inline-signin"><TeamSignIn title="Sign in to send follow-ups" onCancel={() => setSigningIn(false)} onDone={(t) => { onSignedIn(t); setSigningIn(false); setCohosts(cleanCohosts(cfg.cohostIds, t.member.id)); }} /></div>
              : <div className="ohk-signedas ohk-signedas-row"><span>Not signed in. Sign in with your team email so follow-ups come from you.</span><button type="button" className="ohk-ghost ohk-signout" onClick={() => setSigningIn(true)}>Sign in</button></div>
          ) : null}
          <button type="button" className="ohk-submit ohk-submit-sm" onClick={() => { const c = pickCfg(options, value, other); if (c && c.label) onChange(me ? { ...c, host: me.id, cohostIds: cleanCohosts(cohosts, me.id) } : { ...c, host: cfg.host || "", cohostIds: cfg.cohostIds || [] }); }}>Save address{me ? " & co-hosts" : ""}</button>

          <div className="ohk-summary">
            <div className="ohk-leadhead ohk-summary-head">
              <h3 className="ohk-h3">{hasTimes ? "Open house " + fmtWindow(cfg.startTime, cfg.endTime) : "Open house times not set"}</h3>
            </div>
            <p className={"ohk-sumstatus" + (summary && summary.status === "sent" ? " ok" : summary && summary.status === "failed" && online ? " bad" : "")} role="status">{sumText}</p>
            {(!hasTimes || !sumSent) && (
              <>
                <TimeFields id="ohk-t" start={tStart} end={tEnd} onStart={setTStart} onEnd={setTEnd} />
                {tErr && <p className="ohk-err" role="alert">{tErr}</p>}
              </>
            )}
            <div className="ohk-actions ohk-summary-actions">
              {(!hasTimes || !sumSent) && (tStart !== (cfg.startTime || "") || tEnd !== (cfg.endTime || "")) && <button type="button" className="ohk-ghost" onClick={saveTimes}>Save times</button>}
              {!sumSent && summary && summary.status === "failed" && <button type="button" className="ohk-submit ohk-submit-sm ohk-sa-btn" onClick={onRetrySummary}>Retry summary</button>}
              {!sumSent && hasTimes && !(summary && summary.status === "sending") && !endPassed && !(summary && summary.endedEarly) && (
                <button type="button" className="ohk-ghost" onClick={() => { if (confirm("End the open house now and email the summary of everyone who signed in (" + sessLeads.length + ")?")) onEndNow(); }}>End open house now</button>
              )}
            </div>
          </div>

          <div className="ohk-chime">
            <label className="ohk-check ohk-chime-toggle">
              <input type="checkbox" checked={cfg.chime !== false} onChange={(e) => onChime(e.target.checked)} />
              <span className="ohk-box" aria-hidden="true" />
              <span>Sign-in chime<small>Plays a soft chime on this iPad each time a visitor signs in.</small></span>
            </label>
            <button type="button" className="ohk-ghost ohk-chime-test" onClick={() => playSignInChime()}>Test chime</button>
          </div>

          <div className="ohk-leadhead">
            <h3 className="ohk-h3">Sign-ins on this iPad ({leads.length})</h3>
            <div className="ohk-actions">
              {sheetUnsent > 0 && <button type="button" className="ohk-ghost" onClick={onRetry}>Retry {sheetUnsent} not saved to sheet</button>}
              <button type="button" className="ohk-ghost" onClick={download} disabled={!leads.length}>Download CSV</button>
            </div>
          </div>
          <div className="ohk-tablewrap">
            <table className="ohk-table">
              <thead><tr><th>Time</th><th>Open house</th><th>Name</th><th>Phone</th><th>Email</th><th>Current street</th><th>Current town</th><th>Own/Rent</th><th>Agent</th><th>Buyer type</th></tr></thead>
              <tbody>
                {[...leads].reverse().map((l) => (
                  <tr key={l.id}>
                    <td>{niceTime(l.at)}</td><td className="ohk-twocell"><b>{l.ohAddress}</b>{l.ohTown && <span>{l.ohTown}</span>}</td><td>{l.name}</td><td>{l.phone}</td><td>{l.email}</td><td>{curStreet(l)}</td><td>{curTown(l)}</td><td>{l.ownRent}</td>
                    <td className="ohk-agentcell">{l.agent === "Yes" ? (l.agentName + (l.agentContact ? " · " + l.agentContact : "")) : "No"}</td>
                    <td>{buyerText(l)}</td>
                  </tr>
                ))}
                {!leads.length && <tr><td colSpan={11} className="ohk-empty">No sign-ins yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <FollowUps leads={leads} cfg={cfg} team={team} onSignedIn={onSignedIn} onMarkSent={onMarkSent} onServiceSent={onServiceSent} />
          <div className="ohk-danger">
            <button type="button" className="ohk-ghost" onClick={() => { if (confirm(!sumSent && leads.length ? "The summary email for this open house hasn't gone out yet. Clear the sign-in list anyway?" : "Clear the sign-in list from this iPad?")) onClear(); }}>Clear list from this iPad</button>
            <button type="button" className="ohk-ghost" onClick={() => { if (confirm("Reset this iPad? This removes the address, the PIN, your team sign-in and the sign-in list.")) onReset(); }}>Reset iPad</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Follow-up emails after the open house. Nothing is sent from here: each button opens a prefilled
// email in the team's own mail app (mailto:), or copies the text so they can paste it.
function FollowUps({ leads, cfg, team, onSignedIn, onMarkSent, onServiceSent }) {
  const [sendFail, setSendFail] = useState({});
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState("");
  const withEmail = [...leads].reverse().filter((l) => l.email);
  const noEmail = leads.filter((l) => !l.email).length;
  const ccFor = (l) => cohostEmails(l.cohostIds && l.cohostIds.length ? l.cohostIds : cfg.cohostIds, (senderFor(l, team) || {}).id);
  async function copy(l) {
    const snd = senderFor(l, team);
    const { subject, body } = followupEmail(l, snd ? snd.first : "");
    const cc = ccFor(l);
    const txt = "To: " + l.email + "\n" + (cc.length ? "Cc: " + cc.join(", ") + "\n" : "") + "Subject: " + subject + "\n\n" + body;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch {}
    if (!ok) { // older iPad Safari / non-HTTPS fallback
      try { const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); } catch {}
    }
    setCopied(ok ? l.id : "fail-" + l.id);
    if (ok) onMarkSent(l.id);
    setTimeout(() => setCopied(""), 2500);
  }
  return (
    <div className="ohk-follow">
      <div className="ohk-leadhead">
        <h3 className="ohk-h3">Follow-up emails ({withEmail.length})</h3>
      </div>
      <p className="ohk-note">Nothing is sent automatically. <b>Send all follow-ups</b> emails everyone below who hasn't gotten theirs yet, after you confirm. Or tap <b>Open email</b> to open a ready-to-send email in your mail app, look it over, and hit send. The email version follows what they checked (one box = that version, none or more than one = General).{noEmail ? " " + noEmail + " sign-in" + (noEmail > 1 ? "s" : "") + " left no email." : ""}</p>
      <SendAll leads={leads} cfg={cfg} team={team} onSignedIn={onSignedIn} onServiceSent={onServiceSent} onFailures={setSendFail} />
      {!withEmail.length && <p className="ohk-empty ohk-fu-empty">No sign-ins with an email yet.</p>}
      {withEmail.map((l) => {
        const snd = senderFor(l, team);
        const fu = followupEmail(l, snd ? snd.first : "");
        const cc = ccFor(l);
        return (
          <div className="ohk-fu" key={l.id}>
            <div className="ohk-fu-main">
              <div className="ohk-fu-who"><b>{l.name}</b><span>{l.email}</span><span className="ohk-fu-oh">{[l.ohAddress, l.ohTown].filter(Boolean).join(", ")}</span></div>
              <div className="ohk-fu-meta">
                <span className="ohk-tag">{fu.templateName}</span>
                {buyerText(l) && <span className="ohk-fu-types">Checked: {buyerText(l)}</span>}
                {l.fuServiceSentAt ? <span className="ohk-tag ok">Sent</span> : l.fuSentAt && <span className="ohk-tag ok">Marked sent</span>}
                {!isSent(l) && sendFail[l.id] && <span className="ohk-tag bad">Not sent: {sendFail[l.id]}</span>}
              </div>
            </div>
            <div className="ohk-fu-actions">
              <a className="ohk-submit ohk-fu-btn" href={mailtoHref(l, snd ? snd.first : "", cc)} onClick={() => onMarkSent(l.id)}>Open email</a>
              <button type="button" className="ohk-ghost" onClick={() => copy(l)}>{copied === l.id ? "Copied" : copied === "fail-" + l.id ? "Copy failed" : "Copy email"}</button>
              <button type="button" className="ohk-ghost" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)}>{open === l.id ? "Hide" : "Preview"}</button>
            </div>
            {open === l.id && (
              <div className="ohk-fu-preview">
                <div><b>To:</b> {l.email}</div>
                {snd && <div><b>From:</b> {snd.name} &lt;{snd.email}&gt;</div>}
                {cc.length > 0 && <div><b>Cc:</b> {cc.join(", ")}</div>}
                <div><b>Subject:</b> {fu.subject}</div>
                <pre>{fu.body}</pre>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const isSent = (l) => !!(l.fuSentAt || l.fuServiceSentAt);

// "Send all follow-ups": sends through /api/openhouse/followups (the host's Gmail) only after the signed-in
// team member confirms. Emails come from whoever is signed in, cc the co-hosts. Open email /
// Copy email stay as the fallback.
function SendAll({ leads, cfg, team, onSignedIn, onServiceSent, onFailures }) {
  const pending = leads.filter((l) => l.email && !isSent(l));
  const [cfgState, setCfgState] = useState("checking"); // checking | ready | not_setup | offline
  const [step, setStep] = useState("idle"); // idle | signin | confirm | sending | results | not_setup
  const [queue, setQueue] = useState([]);
  const [results, setResults] = useState([]);
  const [msg, setMsg] = useState("");
  const [notSetupText, setNotSetupText] = useState("");
  const me = team && team.member ? memberById(team.member.id) : null;

  useEffect(() => {
    fetch("/api/openhouse/followups", { headers: team && team.token ? { Authorization: "Bearer " + team.token } : {}, cache: "no-store" })
      .then((r) => r.json())
      .then((o) => { setNotSetupText(o.message || ""); setCfgState(o.configured ? "ready" : "not_setup"); })
      .catch(() => setCfgState("offline"));
  }, [team]);

  const coOf = (l) => cleanCohosts(l.cohostIds && l.cohostIds.length ? l.cohostIds : cfg.cohostIds, me ? me.id : "");

  function start() {
    setMsg("");
    if (cfgState === "not_setup") { setStep("not_setup"); return; }
    if (cfgState === "offline") { setMsg("Can't reach the site right now. Check the internet, or use Open email."); return; }
    setQueue(pending.slice(0, 50));
    setStep(me ? "confirm" : "signin");
  }
  async function send(list) {
    setStep("sending");
    let out = [];
    try {
      const r = await fetch("/api/openhouse/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + (team ? team.token : "") },
        // structured fields only; the server rebuilds the email, From and Cc itself
        body: JSON.stringify({ recipients: list.map((l) => ({ id: l.id, name: l.name, email: l.email, buyerTypes: l.buyerTypes || [], mls: l.mls || "", ohAddress: l.ohAddress, ohTown: l.ohTown || "", cohostIds: coOf(l) })) }),
      });
      const o = await r.json().catch(() => ({}));
      if (r.status === 503 || o.error === "not_setup") { setNotSetupText(o.message ? o.message.replace(/\. Use Open email.*$/, "") : ""); setCfgState("not_setup"); setStep("not_setup"); return; }
      if (r.status === 401) { setStep("signin"); return; }
      if (!o.ok || !Array.isArray(o.results)) out = list.map((l) => ({ id: l.id, ok: false, message: o.message || "Send failed" }));
      else out = o.results;
    } catch { out = list.map((l) => ({ id: l.id, ok: false, message: "Couldn't reach the site" })); }
    const okIds = out.filter((x) => x.ok).map((x) => x.id);
    if (okIds.length) onServiceSent(okIds);
    const res = list.map((l) => ({ lead: l, ...(out.find((x) => x.id === l.id) || { ok: false, message: "No result" }) }));
    onFailures((prev) => { const n = { ...prev }; for (const r of res) { if (r.ok) delete n[r.lead.id]; else n[r.lead.id] = r.message || "failed"; } return n; });
    setResults(res);
    setStep("results");
  }
  const failed = results.filter((r) => !r.ok);
  const sentN = results.filter((r) => r.ok).length;
  const ccNames = [...new Set(queue.flatMap((l) => coOf(l)))].map((id) => memberById(id).name);

  return (
    <div className="ohk-sendall">
      {step === "idle" && (
        <div className="ohk-sa-row">
          <button type="button" className="ohk-submit ohk-sa-btn" onClick={start} disabled={!pending.length || cfgState === "checking"}>
            {pending.length ? "Send all follow-ups (" + pending.length + ")" : "All follow-ups sent"}
          </button>
          {cfgState === "not_setup" && <span className="ohk-sa-hint">{notSetupText || "Sending isn't set up yet"}. Use Open email or Copy email for now.</span>}
        </div>
      )}
      {msg && <p className="ohk-err" role="alert">{msg}</p>}
      {step === "not_setup" && (
        <div className="ohk-sa-box" role="status">
          <b>{notSetupText || "Sending isn't set up yet"}.</b>
          <p>Follow-ups can't be sent from the site until {notSetupText && me ? me.first + "'s Gmail app password is added" : "sending is connected"}. For now, use <b>Open email</b> or <b>Copy email</b> on each person below.</p>
          <button type="button" className="ohk-ghost" onClick={() => setStep("idle")}>OK</button>
        </div>
      )}
      {step === "signin" && (
        <div className="ohk-inline-signin">
          <TeamSignIn title="Sign in to send follow-ups" sub="Sign in with your team email. The follow-ups will come from you." onCancel={() => setStep("idle")} onDone={(t) => { onSignedIn(t); setStep("confirm"); }} />
        </div>
      )}
      {step === "confirm" && me && (
        <div className="ohk-sa-box" role="dialog" aria-label="Confirm sending follow-ups">
          <b>Send {queue.length} follow-up email{queue.length === 1 ? "" : "s"}?</b>
          <p className="ohk-sa-from">From <b>{me.name}</b> &lt;{me.email}&gt;{ccNames.length ? " · cc " + ccNames.join(", ") : ""} · signed "Thanks, {me.first}"</p>
          <ul className="ohk-sa-list">
            {queue.map((l) => <li key={l.id}><span>{l.name}</span><small>{l.email} · {followupEmail(l).templateName} · {[l.ohAddress, l.ohTown].filter(Boolean).join(", ")}</small></li>)}
          </ul>
          {pending.length > queue.length && <p>{pending.length - queue.length} more can be sent after this (up to 50 at a time).</p>}
          <p>Each person gets the email version shown. This can't be undone.</p>
          <div className="ohk-sa-actions"><button type="button" className="ohk-ghost" onClick={() => setStep("idle")}>Cancel</button><button type="button" className="ohk-submit ohk-sa-btn" onClick={() => send(queue)}>Send {queue.length} email{queue.length === 1 ? "" : "s"}</button></div>
        </div>
      )}
      {step === "sending" && <div className="ohk-sa-box" role="status"><b>Sending {queue.length} follow-up email{queue.length === 1 ? "" : "s"}…</b><p>Keep this open until it's done.</p></div>}
      {step === "results" && (
        <div className="ohk-sa-box" role="status">
          <b>{sentN} of {results.length} follow-up email{results.length === 1 ? "" : "s"} sent{failed.length ? ", " + failed.length + " not sent" : ""}</b>
          <ul className="ohk-sa-list">
            {results.map((r) => (
              <li key={r.lead.id} className={r.ok ? "ok" : "bad"}><span>{r.lead.name}</span><small>{r.lead.email}</small><em>{r.ok ? "Sent" : "Not sent: " + (r.message || "failed")}</em></li>
            ))}
          </ul>
          {failed.length > 0 && <p>The ones that weren't sent can be retried, or sent with Open email below.</p>}
          <div className="ohk-sa-actions">
            <button type="button" className="ohk-ghost" onClick={() => setStep("idle")}>Done</button>
            {failed.length > 0 && <button type="button" className="ohk-submit ohk-sa-btn" onClick={() => { const f = failed.map((r) => r.lead); setQueue(f); send(f); }}>Retry {failed.length} failed</button>}
          </div>
        </div>
      )}
    </div>
  );
}
