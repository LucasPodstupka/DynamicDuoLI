// LI Price Golf: scoring + round building. Pure functions (no I/O), used by the client game.
import pool from "../data/price-golf-pool.json";

export const PAR = 4;
export const HOLES = 9;
export const COURSE_PAR = PAR * HOLES; // 36
export const MAX_STROKES = 8;

// Rule: within 2% off = 1 stroke (hole in one). Each further 5% off adds a stroke. Capped at 8.
//   <=2% 1 | <=7% 2 | <=12% 3 | <=17% 4 (par) | <=22% 5 | <=27% 6 | <=32% 7 | over 32% 8
export const RULE_LINE = "Within 2% is a hole in one. Every extra 5% off adds a stroke. Par is 4, so up to 17% off still makes par.";

export function pctOff(guess, actual) {
  return (Math.abs(guess - actual) / actual) * 100;
}
export function strokesFor(pct) {
  if (pct <= 2) return 1;
  return Math.min(MAX_STROKES, 1 + Math.ceil((pct - 2) / 5 - 1e-9));
}

export const TERMS = {
  1: { name: "Hole in one!", emoji: "⭐", tone: "ace" },
  2: { name: "Eagle", emoji: "🟦", tone: "eagle" },
  3: { name: "Birdie", emoji: "🟩", tone: "birdie" },
  4: { name: "Par", emoji: "🟨", tone: "par" },
  5: { name: "Bogey", emoji: "🟧", tone: "bogey" },
  6: { name: "Double bogey", emoji: "🟧", tone: "bogey" },
  7: { name: "Triple bogey", emoji: "🟥", tone: "dbl" },
  8: { name: "Snowman", emoji: "⛄", tone: "dbl" },
};
export const vsPar = (strokes, holes = 1) => strokes - PAR * holes;
export const fmtVsPar = (n) => (n === 0 ? "E" : n > 0 ? `+${n}` : `−${Math.abs(n)}`);

// ---- seeded random (daily mode: same 9 homes for everyone each day)
function hash(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
}
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const rngFromSeed = (seed) => mulberry32(hash(String(seed))());

const F = pool.f;
export const HOMES = pool.homes.map((r) => Object.fromEntries(F.map((k, i) => [k, r[i]])));

function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// 9 homes: up to 2 with our own photo (real team sales), the rest from the pool, no repeated town where possible.
export function buildRound(rnd) {
  const withPhoto = shuffle(HOMES.filter((h) => h.photo), rnd);
  const others = shuffle(HOMES.filter((h) => !h.photo), rnd);
  const picked = [], towns = new Set();
  const take = (list, n) => {
    for (const h of list) {
      if (picked.length >= n) break;
      if (!towns.has(h.town) && !picked.includes(h)) { picked.push(h); towns.add(h.town); }
    }
  };
  take(withPhoto, Math.min(2, withPhoto.length));
  take(others, HOLES);
  // fill if towns ran short
  for (const h of others) { if (picked.length >= HOLES) break; if (!picked.includes(h)) picked.push(h); }
  return shuffle(picked.slice(0, HOLES), rnd);
}
