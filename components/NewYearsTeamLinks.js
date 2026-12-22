"use client";
import { useEffect } from "react";

// /newyears team cards are shared homepage markup. On phones the "View Zillow Reviews" band on each
// photo is hidden, so add a small text link under each person's contact icons (phones only, via CSS).
export default function NewYearsTeamLinks() {
  useEffect(() => {
    document.querySelectorAll(".ny .wl-team .agent").forEach((card) => {
      const photo = card.querySelector("a.agent-photo[href]");
      const meta = card.querySelector(".agent-meta");
      if (!photo || !meta || meta.querySelector(".ny-zr")) return;
      const a = document.createElement("a");
      a.className = "ny-zr";
      a.href = photo.href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "View Zillow Reviews \u2192";
      meta.appendChild(a);
    });
  }, []);
  return null;
}
