"use client";
import { useEffect, useMemo, useRef, useState } from "react";

// iPad open house sign-in. The team picks the open house address once (saved on this iPad,
// locked behind a team PIN the team sets on the device), then visitors sign in one after another.
// Each sign-in is saved on the iPad first, then emailed to the team inboxes through the same
// Web3Forms pipeline as the site's other lead forms, and sent to /api/openhouse (Google Sheet
// copy when OPEN_HOUSE_SHEET_WEBHOOK_URL is set). Unsent sign-ins retry automatically.

const KEY = "ddli-openhouse-v1";
const LEADS = "ddli-openhouse-leads-v1";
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

const COLS = [["at", "Signed in (ET)"], ["openHouse", "Open house"], ["mls", "MLS #"], ["name", "Name"], ["currentAddress", "Current address"], ["phone", "Phone"], ["email", "Email"], ["ownRent", "Own or rent"], ["agent", "Working with an agent"], ["agentName", "Agent name"], ["agentContact", "Agent phone / brokerage"], ["emailed", "Emailed to team"], ["sheet", "Saved to sheet"]];
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

async function sendEmail(lead, accessKey, teamEmails) {
  if (!accessKey) return false;
  const lines = [
    "Open house: " + lead.openHouse,
    "Signed in: " + niceTime(lead.at),
    "",
    "Name: " + lead.name,
    "Phone: " + lead.phone,
    "Email: " + (lead.email || "Not given"),
    "Current address: " + (lead.currentAddress || "Not given"),
    "Own or rent: " + (lead.ownRent || "Not given"),
    "Working with an agent: " + lead.agent,
    ...(lead.agent === "Yes" ? ["Agent: " + lead.agentName, "Agent phone / brokerage: " + lead.agentContact] : []),
  ].join("\n");
  const res = await fetch("https://api.web3forms.com/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      access_key: accessKey,
      subject: "Open House Sign-In — " + lead.openHouse,
      from_name: "DynamicDuoLI Open House",
      cc: teamEmails.join(","),
      replyto: lead.email || "",
      botcheck: false,
      "Lead Type": "Open House Sign-In",
      "Open House": lead.openHouse,
      "Signed In": niceTime(lead.at),
      Name: lead.name,
      Phone: lead.phone,
      Email: lead.email,
      "Current Address": lead.currentAddress,
      "Own or Rent": lead.ownRent,
      "Working With Agent": lead.agent,
      "Agent Name": lead.agentName,
      "Agent Phone / Brokerage": lead.agentContact,
      message: "New open house sign-in:\n\n" + lines,
    }),
  });
  const out = await res.json().catch(() => ({}));
  return !!out.success;
}
async function sendSheet(lead) {
  try {
    const res = await fetch("/api/openhouse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(lead) });
    const out = await res.json().catch(() => ({}));
    return out.ok ? (out.stored ? "yes" : "off") : "no";
  } catch { return "no"; }
}

export default function OpenHouseKiosk({ options, accessKey, teamEmails }) {
  const [ready, setReady] = useState(false);
  const [cfg, setCfg] = useState(null); // { id, label, photo, pinHash }
  const [leads, setLeads] = useState([]);
  const [view, setView] = useState("form"); // form | thanks | pin | team
  const [preselect, setPreselect] = useState("");
  const leadsRef = useRef([]);

  const setAllLeads = (next) => { leadsRef.current = next; setLeads(next); save(LEADS, next); };

  useEffect(() => {
    setCfg(load(KEY, null));
    const l = load(LEADS, []); leadsRef.current = l; setLeads(l);
    const q = new URLSearchParams(location.search).get("listing");
    if (q && options.some((o) => o.id === q)) setPreselect(q);
    setReady(true);
  }, [options]);

  // Retry anything that didn't reach the team inbox / sheet (offline at the open house, etc.).
  const retrying = useRef(false);
  async function retryUnsent() {
    if (retrying.current) return;
    retrying.current = true;
    try {
      for (const lead of leadsRef.current.filter((x) => !x.emailed || x.sheet === "no")) {
        const upd = { ...lead };
        if (!upd.emailed) upd.emailed = await sendEmail(upd, accessKey, teamEmails).catch(() => false);
        if (upd.sheet === "no") upd.sheet = await sendSheet(upd);
        setAllLeads(leadsRef.current.map((x) => (x.id === upd.id ? upd : x)));
      }
    } finally { retrying.current = false; }
  }
  useEffect(() => {
    if (!ready) return;
    retryUnsent();
    const on = () => retryUnsent();
    addEventListener("online", on);
    const t = setInterval(on, 120000);
    return () => { removeEventListener("online", on); clearInterval(t); };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submitLead(fields) {
    const lead = { id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), at: easternIso(), openHouse: cfg.label, mls: cfg.id === OTHER ? "" : cfg.id, ...fields, emailed: false, sheet: "no" };
    setAllLeads([...leadsRef.current, lead]); // saved on the iPad before anything is sent
    setView("thanks");
    const [emailed, sheet] = await Promise.all([sendEmail(lead, accessKey, teamEmails).catch(() => false), sendSheet(lead)]);
    setAllLeads(leadsRef.current.map((x) => (x.id === lead.id ? { ...x, emailed, sheet } : x)));
  }

  if (!ready) return <main className="ohk"><div className="ohk-loading">Loading…</div></main>;
  if (!cfg) return <Setup options={options} preselect={preselect} onDone={(c) => { save(KEY, c); setCfg(c); }} />;

  return (
    <main className="ohk">
      <header className="ohk-top">
        <img src="/logo.png" alt="Dynamic Duo LI" className="ohk-logo" />
        <span className="ohk-brand">Dynamic Duo LI<small>The Realty Advisors</small></span>
        <button type="button" className="ohk-teambtn" onClick={() => setView("pin")} aria-label="Team settings">Team</button>
      </header>
      {view === "thanks" ? <Thanks onDone={() => setView("form")} /> : (
        <SignIn cfg={cfg} onSubmit={submitLead} />
      )}
      {view === "pin" && <Pin pinHash={cfg.pinHash} onCancel={() => setView("form")} onOk={() => setView("team")} />}
      {view === "team" && (
        <Team cfg={cfg} options={options} leads={leads} onClose={() => setView("form")}
          onChange={(c) => { const n = { ...cfg, ...c }; save(KEY, n); setCfg(n); setView("form"); }}
          onRetry={retryUnsent}
          onClear={() => { setAllLeads([]); }}
          onReset={() => { localStorage.removeItem(KEY); setAllLeads([]); setCfg(null); setView("form"); }} />
      )}
    </main>
  );
}

function AddressPicker({ options, value, other, onValue, onOther, id = "ohk-listing" }) {
  const groups = useMemo(() => [...new Set(options.map((o) => o.group))], [options]);
  return (
    <>
      <label className="ohk-label" htmlFor={id}>Open house address</label>
      <select id={id} className="ohk-input ohk-select" value={value} onChange={(e) => onValue(e.target.value)}>
        <option value="">Choose the address…</option>
        {groups.map((g) => (
          <optgroup key={g} label={g}>
            {options.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </optgroup>
        ))}
        <option value={OTHER}>Other address (type it in)</option>
      </select>
      {value === OTHER && (
        <input className="ohk-input" placeholder="Street, town" value={other} onChange={(e) => onOther(e.target.value)} aria-label="Other open house address" />
      )}
    </>
  );
}
const pickCfg = (options, value, other) => {
  if (value === OTHER) return { id: OTHER, label: other.trim(), photo: null };
  const o = options.find((x) => x.id === value);
  return o ? { id: o.id, label: o.label, photo: o.photo } : null;
};

function Setup({ options, preselect, onDone }) {
  const [value, setValue] = useState(preselect || "");
  const [other, setOther] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [err, setErr] = useState("");
  async function go(e) {
    e.preventDefault();
    const c = pickCfg(options, value, other);
    if (!c || !c.label) return setErr("Pick the open house address.");
    if (!/^\d{4,8}$/.test(pin)) return setErr("Set a team PIN of 4 to 8 digits.");
    if (pin !== pin2) return setErr("The two PINs don't match.");
    onDone({ ...c, pinHash: await hashPin(pin), setAt: new Date().toISOString() });
  }
  return (
    <main className="ohk ohk-setup">
      <form className="ohk-card" onSubmit={go} noValidate>
        <div className="ohk-card-head">
          <span className="ohk-eyebrow">Team setup</span>
          <h1 className="ohk-h1">Open house sign-in</h1>
          <p className="ohk-sub">Pick the address for today, then set a team PIN. Visitors can't change the address or see sign-ins without the PIN.</p>
        </div>
        <div className="ohk-body">
          <AddressPicker options={options} value={value} other={other} onValue={setValue} onOther={setOther} />
          <div className="ohk-row2">
            <div><label className="ohk-label" htmlFor="ohk-pin">Team PIN</label><input id="ohk-pin" className="ohk-input" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(digits(e.target.value).slice(0, 8))} /></div>
            <div><label className="ohk-label" htmlFor="ohk-pin2">Repeat PIN</label><input id="ohk-pin2" className="ohk-input" type="password" inputMode="numeric" autoComplete="off" value={pin2} onChange={(e) => setPin2(digits(e.target.value).slice(0, 8))} /></div>
          </div>
          {err && <p className="ohk-err" role="alert">{err}</p>}
          <button className="ohk-submit" type="submit">Start sign-in</button>
          <p className="ohk-fine">The address and PIN are saved on this iPad only.</p>
        </div>
      </form>
    </main>
  );
}

const EMPTY = { name: "", currentAddress: "", phone: "", email: "", ownRent: "", agent: false, agentName: "", agentContact: "", website: "" };

function SignIn({ cfg, onSubmit }) {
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
    onSubmit({
      name: f.name.trim(), currentAddress: f.currentAddress.trim(), phone: f.phone.trim(), email: f.email.trim(),
      ownRent: f.ownRent, agent: f.agent ? "Yes" : "No",
      agentName: f.agent ? f.agentName.trim() : "", agentContact: f.agent ? f.agentContact.trim() : "",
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
          <h1 className="ohk-h1">{cfg.label}</h1>
          <p className="ohk-sub">Please sign in before you take a look around.</p>
        </div>
      </div>
      <form className="ohk-card ohk-form" onSubmit={go} noValidate autoComplete="off">
        <input type="text" name="website" value={f.website} onChange={set("website")} className="ohk-hp" tabIndex={-1} aria-hidden="true" />
        <div className="ohk-body">
          <div className="ohk-grid">
            <div className="ohk-full"><label className="ohk-label" htmlFor="ohk-name">Name <em>*</em></label><input id="ohk-name" className={cls("name")} value={f.name} onChange={set("name")} autoCapitalize="words" enterKeyHint="next" /></div>
            <div className="ohk-full"><label className="ohk-label" htmlFor="ohk-addr">Current address</label><input id="ohk-addr" className="ohk-input" value={f.currentAddress} onChange={set("currentAddress")} autoCapitalize="words" placeholder="Street, town" /></div>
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
  useEffect(() => { const t = setTimeout(onDone, 4000); return () => clearTimeout(t); }, [onDone]);
  return (
    <section className="ohk-stage ohk-thanks" onClick={onDone}>
      <div className="ohk-check-big" aria-hidden="true">✓</div>
      <h1 className="ohk-h1">Thanks for signing in!</h1>
      <p className="ohk-sub">Enjoy the tour. Let us know if you have any questions.</p>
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

function Team({ cfg, options, leads, onClose, onChange, onRetry, onClear, onReset }) {
  const [value, setValue] = useState(cfg.id);
  const [other, setOther] = useState(cfg.id === OTHER ? cfg.label : "");
  const unsent = leads.filter((l) => !l.emailed).length;
  function download() {
    const rows = [COLS.map((c) => c[1]), ...leads.map((l) => COLS.map(([k]) => (k === "emailed" ? (l.emailed ? "Yes" : "Not yet") : k === "sheet" ? (l.sheet === "yes" ? "Yes" : l.sheet === "off" ? "Sheet not set up" : "Not yet") : k === "at" ? niceTime(l.at) : l[k])))];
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
          <AddressPicker id="ohk-listing2" options={options} value={value} other={other} onValue={setValue} onOther={setOther} />
          <button type="button" className="ohk-submit ohk-submit-sm" onClick={() => { const c = pickCfg(options, value, other); if (c && c.label) onChange(c); }}>Save address</button>

          <div className="ohk-leadhead">
            <h3 className="ohk-h3">Sign-ins on this iPad ({leads.length})</h3>
            <div className="ohk-actions">
              {unsent > 0 && <button type="button" className="ohk-ghost" onClick={onRetry}>Resend {unsent} unsent</button>}
              <button type="button" className="ohk-ghost" onClick={download} disabled={!leads.length}>Download CSV</button>
            </div>
          </div>
          <div className="ohk-tablewrap">
            <table className="ohk-table">
              <thead><tr><th>Time</th><th>Open house</th><th>Name</th><th>Phone</th><th>Email</th><th>Current address</th><th>Own/Rent</th><th>Agent</th><th>Sent</th></tr></thead>
              <tbody>
                {[...leads].reverse().map((l) => (
                  <tr key={l.id}>
                    <td>{niceTime(l.at)}</td><td>{l.openHouse}</td><td>{l.name}</td><td>{l.phone}</td><td>{l.email}</td><td>{l.currentAddress}</td><td>{l.ownRent}</td>
                    <td>{l.agent === "Yes" ? (l.agentName + (l.agentContact ? " · " + l.agentContact : "")) : "No"}</td>
                    <td>{l.emailed ? "Emailed" : "Not yet"}</td>
                  </tr>
                ))}
                {!leads.length && <tr><td colSpan={9} className="ohk-empty">No sign-ins yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="ohk-danger">
            <button type="button" className="ohk-ghost" onClick={() => { if (confirm(unsent ? unsent + " sign-in(s) haven't been emailed yet. Clear anyway?" : "Clear the sign-in list from this iPad? (Emailed copies stay in your inbox.)")) onClear(); }}>Clear list from this iPad</button>
            <button type="button" className="ohk-ghost" onClick={() => { if (confirm("Reset this iPad? This removes the address, the PIN and the sign-in list.")) onReset(); }}>Reset iPad</button>
          </div>
        </div>
      </div>
    </div>
  );
}
