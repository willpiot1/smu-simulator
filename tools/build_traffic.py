#!/usr/bin/env python3
"""Build the driving network for simulated traffic (src/data/traffic.json).

Roads come from the OpenStreetMap extract (data/smu.osm): every drivable way is split
at intersections into a graph, with one-way flags, lane counts, speed limits, and the
OSM traffic signals and stop signs.

How busy each road is comes from TxDOT's Annual Average Daily Traffic (AADT) counts
(TxDOT Open Data, Transportation Planning & Programming). Each count station is matched
to the nearest road and spread along the rest of the street with the same name. Roads
without a station fall back to a typical volume for their class. The counts are cached in
data/txdot-aadt.json; delete that file to download fresh numbers.

Coordinates match tools/build_world.py: origin at Dallas Hall, +x east, +z south, metres.
"""
import json
import math
import os
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "smu.osm")
CACHE = os.path.join(ROOT, "data", "txdot-aadt.json")
OUT = os.path.join(ROOT, "src", "data", "traffic.json")

LAT0, LON0 = 32.84545, -96.78475  # Dallas Hall rotunda (same as build_world.py)
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0


def to_xy(lat, lon):
    return ((lon - LON0) * KX, -(lat - LAT0) * KZ)


TXDOT = "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services"
LAYERS = [
    # (service, value field, year field): newest counts win when a station is in both
    ("TxDOT_AADT_Annuals_(Public_View)", "AADT_RPT_QTY", "AADT_RPT_YEAR"),
    ("TxDOT_5_Year_Statewide_AADT_Traffic_Counts", "AADT_RPT_HIST_01_QTY", "LATEST_AADT_YR"),
]
BBOX = "-96.797,32.830,-96.770,32.857"

DRIVABLE = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link",
            "tertiary", "tertiary_link", "residential", "unclassified", "living_street", "service"}
SKIP_SERVICE = {"parking_aisle", "driveway", "drive-through", "emergency_access"}
RANK = {"motorway": 7, "trunk": 6, "primary": 5, "secondary": 4, "motorway_link": 4, "trunk_link": 4, "primary_link": 4,
        "secondary_link": 3, "tertiary": 3, "tertiary_link": 2, "unclassified": 2, "residential": 1, "living_street": 0, "service": 0}
# road widths used by build_world.py, for lane offsets
WIDTH = {"motorway": 14, "motorway_link": 7, "secondary": 13, "secondary_link": 7, "tertiary": 11, "tertiary_link": 6,
         "residential": 8.5, "unclassified": 8, "service": 5}
# typical daily two-way volume where TxDOT has no station on the street
DEFAULT_AADT = {"motorway": 200000, "trunk": 40000, "primary": 25000, "secondary": 18000, "tertiary": 6000,
                "motorway_link": 9000, "trunk_link": 6000, "primary_link": 5000, "secondary_link": 4000, "tertiary_link": 2500,
                "unclassified": 1500, "residential": 800, "living_street": 200, "service": 250}
SPEED_MPH = {"motorway": 65, "motorway_link": 40, "trunk": 50, "primary": 40, "secondary": 35, "secondary_link": 30,
             "tertiary": 30, "tertiary_link": 25, "unclassified": 25, "residential": 25, "living_street": 15, "service": 15}
DEFAULT_LANES = {"motorway": 4, "trunk": 2, "primary": 2, "secondary": 2}  # per direction


def fetch_counts():
    if os.path.exists(CACHE):
        with open(CACHE) as f:
            return json.load(f)
    stations = {}
    for service, field, yfield in LAYERS:
        q = urllib.parse.urlencode({
            "where": "1=1", "geometry": BBOX, "geometryType": "esriGeometryEnvelope", "inSR": 4326, "outSR": 4326,
            "spatialRel": "esriSpatialRelIntersects", "outFields": "*", "returnGeometry": "true", "f": "json"})
        url = f"{TXDOT}/{urllib.parse.quote(service)}/FeatureServer/0/query?{q}"
        req = urllib.request.Request(url, headers={"User-Agent": "campus-sim-builder"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.load(r)
        if "error" in data:
            raise SystemExit(f"TxDOT {service}: {data['error']}")
        for feat in data["features"]:
            a, g = feat["attributes"], feat["geometry"]
            qty, year = a.get(field), a.get(yfield)
            sid = a["TRFC_STATN_ID"]
            if not qty or (sid in stations and stations[sid]["year"] >= year):
                continue
            stations[sid] = {"id": sid, "aadt": qty, "year": year, "road": (a.get("ON_ROAD") or "").strip(),
                             "lat": round(g["y"], 6), "lon": round(g["x"], 6)}
    out = sorted(stations.values(), key=lambda s: s["id"])
    with open(CACHE, "w") as f:
        json.dump(out, f, indent=1)
    print(f"downloaded {len(out)} TxDOT count stations -> {CACHE}")
    return out


def parse_mph(v):
    if not v:
        return None
    try:
        n = float(v.split()[0])
    except ValueError:
        return None
    return n if "mph" in v else n * 0.621371


def simplify(pts, eps=0.3):
    if len(pts) < 3:
        return pts
    (ax, az), (bx, bz) = pts[0], pts[-1]
    dx, dz = bx - ax, bz - az
    L = math.hypot(dx, dz) or 1e-9
    best, bi = -1, 0
    for i in range(1, len(pts) - 1):
        d = abs((pts[i][0] - ax) * dz - (pts[i][1] - az) * dx) / L
        if d > best:
            best, bi = d, i
    if best <= eps:
        return [pts[0], pts[-1]]
    return simplify(pts[: bi + 1], eps)[:-1] + simplify(pts[bi:], eps)


def seg_dist(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    l2 = dx * dx + dz * dz
    t = 0 if l2 == 0 else max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / l2))
    return math.hypot(px - ax - dx * t, pz - az - dz * t)


def main():
    root = ET.parse(SRC).getroot()
    nodes, signals, stops = {}, set(), set()
    for n in root.iter("node"):
        nid = n.get("id")
        nodes[nid] = to_xy(float(n.get("lat")), float(n.get("lon")))
        for t in n.iter("tag"):
            if t.get("k") == "highway" and t.get("v") == "traffic_signals":
                signals.add(nid)
            if t.get("k") == "highway" and t.get("v") == "stop":
                stops.add(nid)

    ways = []
    for w in root.iter("way"):
        tags = {t.get("k"): t.get("v") for t in w.iter("tag")}
        hw = tags.get("highway")
        if hw not in DRIVABLE or tags.get("area") == "yes":
            continue
        if hw == "service" and tags.get("service") in SKIP_SERVICE:
            continue
        if tags.get("access") in ("no", "private") or tags.get("motor_vehicle") == "no":
            continue
        if tags.get("layer", "0").startswith("-") or tags.get("tunnel") == "yes":
            continue  # not drawn by build_world.py either
        refs = [r.get("ref") for r in w.iter("nd") if r.get("ref") in nodes]
        if len(refs) >= 2:
            ways.append((tags, refs))

    use = {}
    for _, refs in ways:
        for i, r in enumerate(refs):
            use[r] = use.get(r, 0) + (2 if i in (0, len(refs) - 1) else 1)
    vid = {}

    def vertex(r):
        if r not in vid:
            vid[r] = len(vid)
        return vid[r]

    edges = []
    for tags, refs in ways:
        hw = tags["highway"]
        ow = tags.get("oneway")
        oneway = 1 if ow in ("yes", "1", "true") or hw in ("motorway", "motorway_link") or tags.get("junction") == "roundabout" else 0
        if ow == "-1":
            refs, oneway = refs[::-1], 1
        lanes = int(tags["lanes"]) if tags.get("lanes", "").isdigit() else 0
        fwd = int(tags["lanes:forward"]) if tags.get("lanes:forward", "").isdigit() else 0
        bwd = int(tags["lanes:backward"]) if tags.get("lanes:backward", "").isdigit() else 0
        if oneway:
            lf, lb = max(1, lanes or DEFAULT_LANES.get(hw, 1)), 0
        else:
            lf = fwd or max(1, lanes // 2 if lanes else DEFAULT_LANES.get(hw, 1))
            lb = bwd or max(1, (lanes - lf) if lanes else DEFAULT_LANES.get(hw, 1))
        lf, lb = min(lf, 5), min(lb, 5)
        mph = parse_mph(tags.get("maxspeed")) or SPEED_MPH.get(hw, 25)
        start = 0
        for i in range(1, len(refs)):
            if i < len(refs) - 1 and use.get(refs[i], 0) < 2:
                continue
            seg = refs[start: i + 1]
            pts = simplify([nodes[r] for r in seg])
            L = sum(math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]) for k in range(1, len(pts)))
            if L > 0.5:
                e = {"a": vertex(seg[0]), "b": vertex(seg[-1]), "pts": pts, "L": L, "k": hw, "o": oneway, "l": [lf, lb],
                     "v": round(mph * 0.44704, 1), "n": tags.get("name", ""), "w": WIDTH.get(hw, 5), "refs": seg}
                # stop signs on this stretch: the car stops at whichever end the sign is nearer
                for k, r in enumerate(seg):
                    if r in stops and 0 < k < len(seg) - 1 or (r in stops and use.get(r, 0) < 3):
                        e["sb" if k >= len(seg) / 2 else "sa"] = 1
                edges.append(e)
            start = i

    verts = [None] * len(vid)
    for r, i in vid.items():
        verts[i] = nodes[r]

    # ---- signals: intersections with a traffic_signals node within 22 m, grouped so a divided road's
    # pair of crossings shares one controller
    sig_pts = [nodes[s] for s in signals]
    degree = [0] * len(verts)
    for e in edges:
        degree[e["a"]] += 1
        degree[e["b"]] += 1
    signal_of = [-1] * len(verts)
    for i, (x, z) in enumerate(verts):
        if degree[i] >= 3 and any(math.hypot(x - sx, z - sz) < 22 for sx, sz in sig_pts):
            signal_of[i] = i
    changed = True
    while changed:  # union nearby signalised vertices
        changed = False
        for i in range(len(verts)):
            if signal_of[i] < 0:
                continue
            for j in range(len(verts)):
                if j != i and signal_of[j] >= 0 and signal_of[j] != signal_of[i] and math.hypot(verts[i][0] - verts[j][0], verts[i][1] - verts[j][1]) < 40:
                    m = min(signal_of[i], signal_of[j])
                    if signal_of[i] != m or signal_of[j] != m:
                        signal_of[i] = signal_of[j] = m
                        changed = True
    ids = {s: k for k, s in enumerate(sorted({s for s in signal_of if s >= 0}))}
    signal_of = [ids[s] if s >= 0 else -1 for s in signal_of]

    # ---- TxDOT counts -> roads
    stations = fetch_counts()
    road_key = lambda e: (e["n"] or f"#{id(e)}", e["k"] == "motorway")
    for s in stations:
        s["x"], s["z"] = to_xy(s["lat"], s["lon"])
    by_name = {}
    matched = []
    for s in stations:
        best, bd = None, 20.0
        # a US-75 station is on the main lanes unless it is a frontage-road (service road, "SR") count
        want_motorway = s["road"].startswith("US") and not s["id"].endswith("SR")
        for e in edges:
            if e["k"] == "service" or (want_motorway and e["k"] != "motorway") or (not want_motorway and e["k"] == "motorway"):
                continue
            p = e["pts"]
            d = min(seg_dist(s["x"], s["z"], *p[k - 1], *p[k]) for k in range(1, len(p)))
            if d < bd:
                best, bd = e, d
        if want_motorway and not best:  # the US-75 station sits just past the map edge
            best = next((e for e in edges if e["k"] == "motorway"), None)
            bd = 0
        if best:
            key = road_key(best)
            by_name.setdefault(key, []).append(s)
            matched.append((s, best, bd))
    for e in edges:
        cands = by_name.get(road_key(e), [])
        one_way_count = False
        if e["k"] in ("motorway",) and not cands:
            cands = [s for s in stations if s["road"].startswith("US") and not s["id"].endswith("SR")]
        elif e["n"] == "North Central Expressway" and not cands:
            # US-75 frontage roads: TxDOT counts each one-way service road separately (NBSR / SBSR)
            cands = [s for s in stations if s["id"].endswith("SR")]
            one_way_count = True
        if cands:
            mx = sum(p[0] for p in e["pts"]) / len(e["pts"])
            mz = sum(p[1] for p in e["pts"]) / len(e["pts"])
            s = min(cands, key=lambda c: math.hypot(c["x"] - mx, c["z"] - mz))
            daily = s["aadt"]
        else:
            daily = DEFAULT_AADT.get(e["k"], 500)
        # "d" is vehicles per day in each direction of travel. AADT counts both directions, so a two-way
        # road or one carriageway of a divided road gets half; a one-way ramp carries all of its own count.
        e["d"] = round(daily if one_way_count or (e["k"].endswith("_link") and e["o"]) else daily / 2)

    out = {
        "source": "OpenStreetMap contributors (ODbL); traffic volumes: TxDOT AADT counts (TxDOT Open Data)",
        "v": [[round(x, 1), round(z, 1), signal_of[i]] for i, (x, z) in enumerate(verts)],
        "e": [],
        "stations": [{"id": s["id"], "road": s["road"], "aadt": s["aadt"], "year": s["year"], "x": round(s["x"], 1), "z": round(s["z"], 1)} for s in stations],
    }
    for e in edges:
        rec = {"a": e["a"], "b": e["b"], "p": [round(c, 1) for pt in e["pts"] for c in pt], "k": e["k"], "r": RANK.get(e["k"], 0),
               "o": e["o"], "l": e["l"], "v": e["v"], "d": e["d"], "w": e["w"]}
        if e["n"]:
            rec["n"] = e["n"]
        for k in ("sa", "sb"):
            if e.get(k):
                rec[k] = 1
        out["e"].append(rec)
    with open(OUT, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    nsig = len(ids)
    print(f"traffic: {len(verts)} intersections, {len(edges)} road segments, {nsig} signalised junctions, "
          f"{sum(1 for e in edges if e.get('sa') or e.get('sb'))} stop-sign approaches, {len(matched)}/{len(stations)} TxDOT stations matched")
    for s, e, d in sorted(matched, key=lambda m: -m[0]["aadt"]):
        print(f"  {s['id']:>12} {s['aadt']:>7,}/day ({s['year']})  -> {e['n'] or e['k']} ({d:.0f} m)")


if __name__ == "__main__":
    main()
