#!/usr/bin/env python3
"""Builds data/price-golf-pool.json for /games/price-golf from real OneKey MLS closed-sale exports.
Usage: python3 scripts/build-price-golf-pool.py [DOWNLOADS_DIR]   (default ~/Downloads)
Inputs (Dec 8 2026 exports): relist-check-2026-12-08-{a,b,c}-*.csv (Status/price/date/type) joined by MLS #
with the matching "Expireds (2|3|4).csv" exports (beds, baths, tax-record living area).
Output rows are compact arrays: [street, town, price, closeDate, type, beds, baths, sqft, team, photo].
Never stored: agent/office names, MLS numbers of other brokers' listings, other brokers' photos.
Team's own listing-side deals (data/listings.json) get their own photo from /public/listings/<mls>/.
"""
import csv, json, os, re, sys, random, glob
dl = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else "~/Downloads")
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = [("relist-check-2026-12-08-a-res-8zips.csv", "Expireds (2).csv"),
       ("relist-check-2026-12-08-b-res-8zips.csv", "Expireds (3).csv"),
       ("relist-check-2026-12-08-c-resincome.csv", "Expireds (4).csv")]
TYPES = {"Single Family Residence": "Single family", "Condominium": "Condo", "Stock Cooperative": "Co-op", "Duplex": "Two-family"}
BLOCK = re.compile(r"74\s+w(est)?\.?\s+hoffman", re.I)
SKIP_TEAM = {"1034887", "815799"}  # 24 Peters Dr (rental question), 37 Hubbard Unit#85 (hidden / odd)
num = lambda s: float(str(s).replace(",", "")) if str(s).strip() not in ("", "None") else 0.0

team = {l["mls"]: l for l in json.load(open(os.path.join(root, "data/listings.json")))["listings"]}
rows, seen = [], set()
for a, b in SRC:
    det = {r["MLS #"]: r for r in csv.DictReader(open(os.path.join(dl, b), encoding="utf-8-sig"))}
    for r in csv.DictReader(open(os.path.join(dl, a), encoding="utf-8-sig")):
        if r["Status"] not in ("Sold", "Closed") or not r["Close Price"] or not r["Close Date"]: continue
        if not r["Close Date"].startswith("2026") or BLOCK.search(r["Address"]): continue
        typ = TYPES.get(r["Property Sub Type"]);
        if not typ: continue
        price, lp = int(num(r["Close Price"])), num(r["List Price"])
        if price < 100000 or (lp and not (0.6 <= price / lp <= 1.5)): continue
        m = re.match(r"^(\d+[A-Za-z]?(?:-\d+)?)\s+(.+?)(?:\s+Unit#.*)?$", r["Address"].strip())
        if not m: continue
        d = det.get(r["Listing #"], {})
        beds = int(num(d.get("Bedrooms Total"))) or None
        baths = (num(d.get("Bathrooms Full")) + 0.5 * num(d.get("Bathrooms Half"))) or None
        sq = int(num(d.get("Taxable Living Area (GLA)")))
        sq = sq if 300 <= sq <= 12000 else None
        if beds and not (1 <= beds <= 12): beds = None
        mls = r["Listing #"]
        t = team.get(mls)
        photo = None
        if t and t.get("side") in ("listing", "both") and t.get("photos") and os.path.exists(os.path.join(root, "public" + t["photos"][0] + ".webp")): photo = t["photos"][0]
        if mls in SKIP_TEAM: continue
        key = (r["Address"].lower(), r["Close Date"])
        if key in seen: continue
        seen.add(key)
        rows.append(dict(street=m.group(2) if not m.group(2).lower().startswith("unit") else r["Address"], addr=r["Address"].strip().replace("Unit#", "Unit "), town=r["Postal City"].strip(), price=price, date=r["Close Date"], type=typ, beds=beds, baths=baths, sqft=sq, team=1 if t else 0, photo=photo))
# team sold deals in site data that are not in the exports (closed 2026, real sold price)
for mls, t in team.items():
    if t["status"] != "Sold" or mls in SKIP_TEAM or not t.get("soldPrice") or t["soldPrice"] < 100000 or not (t.get("soldDate") or "").startswith("2026") or BLOCK.search(t["address"]): continue
    if (t["address"].lower(), t["soldDate"]) in seen: continue
    m = re.match(r"^(\d+[A-Za-z]?)\s+(.+?)(?:\s+Unit#.*)?$", t["address"])
    if not m: continue
    photo = t["photos"][0] if t.get("side") in ("listing", "both") and t.get("photos") and os.path.exists(os.path.join(root, "public" + t["photos"][0] + ".webp")) else None
    rows.append(dict(street=m.group(2), addr=t["address"].replace("Unit#", "Unit "), town=t["town"], price=t["soldPrice"], date=t["soldDate"], type="Single family", beds=t.get("beds"), baths=t.get("baths"), sqft=None, team=1, photo=photo))
print("qualifying:", len(rows), "team:", sum(r["team"] for r in rows), "team w/ photo:", sum(1 for r in rows if r["photo"]))
# keep file light: all team deals + a seeded sample of the rest, preferring rows that have beds/baths
rnd = random.Random(2026)
rest = [r for r in rows if not r["team"]]
rnd.shuffle(rest); rest.sort(key=lambda r: 0 if (r["beds"] and r["baths"]) else 1)
pool = [r for r in rows if r["team"]] + rest[:800]
rnd.shuffle(pool)
out = [[r["street"], r["addr"], r["town"], r["price"], r["date"], r["type"], r["beds"], r["baths"], r["sqft"], r["team"], r["photo"]] for r in pool]
json.dump({"v": 1, "src": "OneKey MLS closed sales, 2026 (exported Dec 8 2026)", "f": ["street", "addr", "town", "price", "date", "type", "beds", "baths", "sqft", "team", "photo"], "homes": out}, open(os.path.join(root, "data/price-golf-pool.json"), "w"), separators=(",", ":"))
print("pool:", len(out), "bytes:", os.path.getsize(os.path.join(root, "data/price-golf-pool.json")), "no-detail:", sum(1 for r in pool if not r["beds"]))
