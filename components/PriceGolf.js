"use client";
import { useEffect, useRef, useState } from "react";
import { buildRound, rngFromSeed, pctOff, strokesFor, TERMS, PAR, HOLES, COURSE_PAR, RULE_LINE, fmtVsPar, HOMES } from "../lib/price-golf";

const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
const monthYear = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });
const fullDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const SITE_URL = "https://www.dynamicduoli.com/games/price-golf";
const etDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

function HouseArt({ type }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" };
  if (type === "Condo" || type === "Co-op")
    return (<svg viewBox="0 0 120 90" className="pg-art" aria-hidden="true"><g {...common}><path d="M30 80V16h60v64M20 80h80"/><path d="M42 28h10M68 28h10M42 42h10M68 42h10M42 56h10M68 56h10M54 80V68h12v12"/></g></svg>);
  if (type === "Two-family")
    return (<svg viewBox="0 0 120 90" className="pg-art" aria-hidden="true"><g {...common}><path d="M14 80V40l26-20 26 20v40M66 80V40l26-20 26 20v40"/><path d="M8 80h112M30 80V62h12v18M80 80V62h12v18"/></g></svg>);
  return (<svg viewBox="0 0 120 90" className="pg-art" aria-hidden="true"><g {...common}><path d="M16 82V44L60 12l44 32v38M8 82h104"/><path d="M50 82V60h20v22M82 28V18h10v18M34 52h10v10H34zM76 52h10v10H76z"/></g></svg>);
}

function HomeCard({ h, reveal }) {
  const facts = [h.type, h.beds && `${h.beds} bed`, h.baths && `${h.baths % 1 ? h.baths : Math.round(h.baths)} bath`, h.sqft && `${h.sqft.toLocaleString("en-US")} sq ft`].filter(Boolean);
  return (
    <div className={`pg-home${h.photo ? " has-photo" : ""}${reveal ? " is-reveal" : ""}`}>
      {h.photo ? (
        <div className="pg-photo">
          <img src={`${h.photo}-sm.webp`} srcSet={`${h.photo}-sm.webp 480w, ${h.photo}.webp 1400w`} sizes="(max-width: 700px) 100vw, 520px" alt={`${h.town}, NY home`} decoding="async" />
          <span className="pg-ours">Sold with Team Dynamic</span>
        </div>
      ) : (
        <div className="pg-plate">
          <i className="pg-corner c1" /><i className="pg-corner c2" /><i className="pg-corner c3" /><i className="pg-corner c4" />
          <HouseArt type={h.type} />
          <div className="pg-town">{h.town}</div>
          <div className="pg-street">{h.street}</div>
        </div>
      )}
      {h.photo && <div className="pg-photo-town"><b>{h.town}, NY</b><span>{h.street}</span></div>}
      <ul className="pg-facts">{facts.map((f) => <li key={f}>{f}</li>)}<li>Sold {monthYear(h.date)}</li></ul>
    </div>
  );
}

function useCountUp(target, on, ms = 1300) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!on) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); return; }
    let raf, t0;
    const step = (t) => {
      t0 = t0 ?? t;
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 4)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    setV(0); raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, on, ms]);
  return v;
}

export default function PriceGolf() {
  const [mode, setMode] = useState(null); // null | "daily" | "practice"
  const [round, setRound] = useState([]);
  const [day, setDay] = useState("");
  const [i, setI] = useState(0);
  const [res, setRes] = useState([]); // [{guess, actual, pct, strokes}]
  const [text, setText] = useState("");
  const [phase, setPhase] = useState("guess"); // guess | reveal | end
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  const h = round[i];
  const last = res[i];
  const shown = useCountUp(last ? last.actual : 0, phase === "reveal" && !!last);
  const total = res.reduce((s, r) => s + r.strokes, 0);

  useEffect(() => { setDay(etDate()); }, []);

  function start(m) {
    const d = etDate();
    setDay(d); setMode(m); setText(""); setCopied(false);
    const rnd = m === "daily" ? rngFromSeed(`li-price-golf-${d}`) : Math.random;
    const r = buildRound(rnd);
    setRound(r);
    let saved = [];
    if (m === "daily") { try { saved = JSON.parse(localStorage.getItem(`pg-daily-${d}`) || "[]"); } catch (e) {} }
    saved = saved.slice(0, r.length);
    setRes(saved);
    if (saved.length >= r.length) { setI(r.length - 1); setPhase("end"); }
    else { setI(saved.length); setPhase("guess"); }
  }
  useEffect(() => { if (phase === "guess" && inputRef.current && mode) inputRef.current.focus({ preventScroll: true }); }, [phase, i, mode]);

  const onType = (e) => {
    const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 8);
    setText(digits ? Number(digits).toLocaleString("en-US") : "");
  };
  const guessNum = Number(text.replace(/,/g, ""));
  const canGuess = guessNum >= 1000;

  function submit(e) {
    e && e.preventDefault();
    if (!canGuess || phase !== "guess") return;
    const pct = pctOff(guessNum, h.price);
    const entry = { guess: guessNum, actual: h.price, pct, strokes: strokesFor(pct) };
    const next = [...res, entry];
    setRes(next); setPhase("reveal");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (mode === "daily") { try { localStorage.setItem(`pg-daily-${day}`, JSON.stringify(next)); } catch (e) {} }
  }
  function next() {
    if (i + 1 >= round.length) { setPhase("end"); return; }
    setI(i + 1); setText(""); setPhase("guess");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function shareText() {
    const term = fmtVsPar(total - PAR * res.length);
    const title = mode === "daily" ? `LI Price Golf ⛳ Daily ${fullDate(day)}` : "LI Price Golf ⛳ Practice round";
    const used = res.length;
    const note = round.length < HOLES ? ` (${used} holes)` : "";
    return `${title}\n${term} (${total} strokes, par ${PAR * used})${note}\n${res.map((r) => TERMS[r.strokes].emoji).join("")}\n${SITE_URL}`;
  }
  async function share() {
    const t = shareText();
    try { await navigator.clipboard.writeText(t); }
    catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_) {} ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2200);
  }

  // ---------- menu
  if (!mode) {
    return (
      <section className="pg-wrap pg-menu">
        <span className="eyebrow">LI Price Golf</span>
        <h1>Guess the sold price. <em>Lowest score wins.</em></h1>
        <p className="pg-lead">9 holes. Each one is a real Long Island home that sold in 2026. Type what you think it sold for. The closer you are, the fewer strokes you take.</p>
        <div className="pg-modes">
          <button className="pg-mode primary" onClick={() => start("daily")}>
            <b>Daily round</b>
            <span>Same 9 homes for everyone today{day ? ` · ${fullDate(day)}` : ""}</span>
          </button>
          <button className="pg-mode" onClick={() => start("practice")}>
            <b>Practice round</b>
            <span>9 random homes, as many times as you like</span>
          </button>
        </div>
        <ul className="pg-rules">
          <li><b>Par is 4</b> on every hole, par for the round is {COURSE_PAR}.</li>
          <li><b>Within 2%</b> of the real price is a hole in one.</li>
          <li><b>Every extra 5%</b> off adds a stroke. Worst you can take is 8.</li>
        </ul>
        <p className="pg-fine">{HOMES.length} real sales in the pool. Prices are recorded 2026 closed sales (OneKey MLS).</p>
      </section>
    );
  }

  // ---------- end
  if (phase === "end") {
    const diff = total - PAR * res.length;
    const verdict = diff <= -6 ? "Course record energy." : diff <= -1 ? "Under par. Nice." : diff === 0 ? "Right on par." : diff <= 6 ? "Respectable round." : diff <= 14 ? "Rough day on the course." : "The market humbled you.";
    return (
      <section className="pg-wrap pg-end">
        <span className="eyebrow">{mode === "daily" ? `Daily · ${fullDate(day)}` : "Practice round"}</span>
        <div className="pg-final"><b className={diff < 0 ? "under" : diff > 0 ? "over" : ""}>{fmtVsPar(diff)}</b><span>{total} strokes · par {PAR * res.length}</span></div>
        <p className="pg-verdict">{verdict}</p>
        <div className="pg-card" role="table" aria-label="Scorecard">
          {res.map((r, k) => (
            <div className={`pg-cell t-${TERMS[r.strokes].tone}`} key={k} role="row" title={`${round[k].addr}: sold ${money(r.actual)}, you said ${money(r.guess)}`}>
              <span className="n">{k + 1}</span><b>{r.strokes}</b><span className="e">{TERMS[r.strokes].emoji}</span>
            </div>
          ))}
        </div>
        <ol className="pg-recap">
          {res.map((r, k) => (
            <li key={k}>
              <span><b>{k + 1}.</b> {round[k].addr}, {round[k].town}</span>
              <span>{money(r.actual)} <i>you: {money(r.guess)} · {TERMS[r.strokes].name}</i></span>
            </li>
          ))}
        </ol>
        <div className="pg-actions">
          <button className="pg-btn primary" onClick={share}>{copied ? "Copied! Paste it anywhere" : "Share your score"}</button>
          <button className="pg-btn" onClick={() => start("practice")}>Play again</button>
          {mode === "daily" && <button className="pg-btn ghost" onClick={() => start("practice")}>Try a practice round</button>}
        </div>
        <pre className="pg-sharepreview" aria-label="Your share text">{shareText()}</pre>
        <a className="pg-cta" href="/sell#start">
          <span>Thinking of selling?</span>
          <b>See what your home could sell for &rarr;</b>
        </a>
        <button className="pg-link" onClick={() => { setMode(null); }}>Back to menu</button>
      </section>
    );
  }

  // ---------- hole
  const runningVs = (res.length ? total : 0) - PAR * res.length;
  const term = last ? TERMS[last.strokes] : null;
  const dir = last ? (last.guess > last.actual ? "over" : last.guess < last.actual ? "under" : "exact") : "";
  return (
    <section className="pg-wrap pg-play">
      <div className="pg-bar">
        <div className="pg-hole"><span>Hole</span><b>{i + 1}</b><span>of {round.length}</span></div>
        <div className="pg-pips" aria-hidden="true">
          {round.map((_, k) => <i key={k} className={k < res.length ? `done t-${TERMS[res[k].strokes].tone}` : k === i ? "now" : ""} />)}
        </div>
        <div className="pg-run"><span>Score</span><b className={runningVs < 0 ? "under" : runningVs > 0 ? "over" : ""}>{res.length ? fmtVsPar(runningVs) : "E"}</b></div>
      </div>

      <HomeCard h={h} reveal={phase === "reveal"} key={i} />

      {phase === "guess" ? (
        <form className="pg-guess" onSubmit={submit}>
          <label htmlFor="pg-input">What did it sell for?</label>
          <div className="pg-field"><span>$</span><input id="pg-input" ref={inputRef} inputMode="numeric" autoComplete="off" placeholder="750,000" value={text} onChange={onType} /></div>
          <button className="pg-btn primary" type="submit" disabled={!canGuess}>Lock in my guess</button>
          <p className="pg-rule">{RULE_LINE}</p>
        </form>
      ) : (
        <div className="pg-reveal" aria-live="polite">
          <div className="pg-sold-label">Sold for</div>
          <div className="pg-sold">{money(shown)}</div>
          <div className="pg-addr">{h.addr}, {h.town} · closed {fullDate(h.date)}</div>
          <div className={`pg-result t-${term.tone}`} style={{ animationDelay: "1.1s" }}>
            <div className="pg-term">{term.name}</div>
            <div className="pg-strokes"><b>{last.strokes}</b> {last.strokes === 1 ? "stroke" : "strokes"}</div>
          </div>
          <p className="pg-miss">
            You said {money(last.guess)}.{" "}
            {dir === "exact" ? "Dead on." : `${money(Math.abs(last.guess - last.actual))} ${dir} (${last.pct.toFixed(1)}% off).`}
          </p>
          <div className="pg-running">Through {res.length}: <b className={runningVs < 0 ? "under" : runningVs > 0 ? "over" : ""}>{fmtVsPar(runningVs)}</b> <span>({total} strokes)</span></div>
          <button className="pg-btn primary" onClick={next} autoFocus>{i + 1 >= round.length ? "See my scorecard" : "Next hole"} &rarr;</button>
        </div>
      )}
    </section>
  );
}
