"use client";
import { useEffect, useRef, useState } from "react";
import { setPains } from "../lib/sl-store";
import { SlForm } from "./SecondLook";

// Client pieces for /grade, the page behind the QR code on the report card mailer.
const KEY = "dd-grade-code";
const GRADES = ["A", "B", "C", "D", "F", "Not sure"];
let code = "";
const getCode = () => code;

function log(event) {
  try {
    fetch("/api/second-look/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(code ? { event, code } : { event }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

// Reads the letter code (?m=K7Q2), then takes it out of the address bar so it isn't passed to the
// Meta Pixel or copied when someone shares the link. The code says which letter, never who.
export function GradeTracker() {
  const sent = useRef(false);
  useEffect(() => {
    if (!sent.current) {
      sent.current = true;
      const url = new URL(window.location.href);
      try {
        code = url.searchParams.get("m") || sessionStorage.getItem(KEY) || "";
        if (code) sessionStorage.setItem(KEY, code);
      } catch {}
      if (url.searchParams.has("m")) {
        url.searchParams.delete("m");
        window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      }
      log("open");
    }
    const onClick = (e) => {
      if (e.target.closest && e.target.closest('a[href^="tel:"], a[href^="sms:"]')) log("call_tap");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}

// Same five questions, same order, as the printed card. Any grades they tap go along with the form.
export function GradeRows({ rows }) {
  const [grades, setGrades] = useState({});
  useEffect(() => {
    setPains(rows.filter((r) => grades[r.q]).map((r) => `${r.q} ${grades[r.q]}`));
  }, [grades, rows]);
  return (
    <ol className="gr-rows">
      {rows.map((r, i) => (
        <li className="gr-row" key={r.q}>
          <h2 className="gr-q" id={`gr-q-${i}`}><span>{i + 1}.</span> {r.q}</h2>
          <p className="gr-ours">{r.a}</p>
          <div className="gr-opts" role="radiogroup" aria-labelledby={`gr-q-${i}`}>
            {GRADES.map((g) => (
              <label className="gr-opt" key={g}>
                <input type="radio" name={`grade-${i}`} value={g} checked={grades[r.q] === g} onChange={() => setGrades({ ...grades, [r.q]: g })} />
                <span>{g}</span>
              </label>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function GradeForm(props) {
  return (
    <SlForm {...props} getCode={getCode} source="/grade (report card mailer)" metaName="Report Card Mailer Form"
      pickedLabel="Your grades for us (Nick and Jeff will see this)" doneMsg="Got it. We&rsquo;ll call you soon." />
  );
}
