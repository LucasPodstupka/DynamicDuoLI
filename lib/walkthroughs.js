// Walkthrough videos: one shared list in data/walkthroughs.json.
// The homepage Instagram section (Walkthroughs tab) is rendered from it, and /welcome,
// /relist and /newyears reuse that same section via lib/proof-blocks.js.
// To add a walkthrough, add an entry at the top of data/walkthroughs.json.
import data from "../data/walkthroughs.json";

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const walkthroughs = () => data.walkthroughs;

// Public shape for /api/team-data.
export const publicWalkthroughs = () =>
  data.walkthroughs.map((w) => ({
    mls: w.mls || null,
    title: w.title,
    town: w.town,
    url: w.url,
    thumbnail: w.thumbnail,
  }));

const PLAY = '<span class="ig-play"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg></span>';

// Same tile markup the homepage used when the tiles were hardcoded.
export function walkthroughTile(w) {
  const label = `${w.title}, ${w.town}`;
  return `<a class="ig-tile reveal" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(w.ariaLabel || `Watch the ${label} walkthrough on Instagram`)}"><img src="${esc(w.thumbnail)}" alt="${esc(w.alt || label)}" loading="lazy" decoding="async">${PLAY}<span class="ig-cap"><b>${esc(w.title)}</b>${esc(w.town)}</span></a>`;
}

export const walkthroughTilesHtml = () => data.walkthroughs.map(walkthroughTile).join("");

export const WALKTHROUGHS_MARKER = "<!--WALKTHROUGHS-->";
export const fillWalkthroughs = (html) => html.split(WALKTHROUGHS_MARKER).join(walkthroughTilesHtml());
