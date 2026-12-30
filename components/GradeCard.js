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

// Same five lines, same order, as the printed card. Our answer always shows, so nobody has to grade twice.
export function GradeRows({ rows, extras }) {
  const [grades, setGrades] = useState({});
  const [checked, setChecked] = useState({});
  useEffect(() => {
    setPains([
      ...rows.filter((r) => grades[r.line]).map((r) => `${r.line}: ${grades[r.line]}`),
      ...extras.filter((x) => checked[x]),
    ]);
  }, [grades, checked, rows, extras]);
  return (
    <>
      <ol className="gr-rows">
        {rows.map((r, i) => (
          <li className="gr-row" key={r.line}>
            <fieldset>
              <legend>{r.line}</legend>
              <div className="gr-opts">
                {GRADES.map((g) => (
                  <label className="gr-opt" key={g}>
                    <input type="radio" name={`grade-${i}`} value={g} checked={grades[r.line] === g} onChange={() => setGrades({ ...grades, [r.line]: g })} />
                    <span>{g}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="gr-ours"><b>What we&rsquo;d do:</b> {r.ours}</p>
          </li>
        ))}
      </ol>
      <div className="gr-extras">
        {extras.map((x) => (
          <label key={x}>
            <input type="checkbox" checked={!!checked[x]} onChange={() => setChecked({ ...checked, [x]: !checked[x] })} />
            <span>{x}</span>
          </label>
        ))}
      </div>
    </>
  );
}

export function GradeForm(props) {
  return (
    <SlForm {...props} getCode={getCode} source="/grade (report card mailer)" metaName="Report Card Mailer Form"
      pickedLabel="Your grades (Nick and Jeff will see this)" doneMsg="Got it. We&rsquo;ll call you soon." />
  );
}
