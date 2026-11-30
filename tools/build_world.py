#!/usr/bin/env python3
"""Turn the raw OpenStreetMap extract (data/smu.osm) into a compact world file
(src/data/world.json, bundled into the game) in local meters.

Coordinates: origin at Dallas Hall, +x = east, +z = south (three.js convention,
north is -z).  All numbers are rounded to 0.1 m.

Re-download the source with:
  curl -A campus-sim-builder "https://api.openstreetmap.org/api/0.6/map?bbox=-96.7935,32.833,-96.7735,32.8535" -o data/smu.osm
"""
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "smu.osm")
OUT = os.path.join(ROOT, "src", "data", "world.json")

LAT0, LON0 = 32.84545, -96.78475  # Dallas Hall rotunda
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0


def to_xy(lat, lon):
    return ((lon - LON0) * KX, -(lat - LAT0) * KZ)


def r1(v):
    return round(v, 1)


def area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return a / 2.0


def centroid(pts):
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))


def simplify(pts, eps=0.25):
    """Drop near-duplicate and collinear points."""
    out = []
    for p in pts:
        if out and abs(out[-1][0] - p[0]) < eps and abs(out[-1][1] - p[1]) < eps:
            continue
        out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < eps and abs(out[0][1] - out[-1][1]) < eps:
        out.pop()
    return out


def flat(pts):
    f = []
    for x, z in pts:
        f.append(r1(x))
        f.append(r1(z))
    return f


def parse_float(s):
    if not s:
        return None
    try:
        return float(s.split(";")[0].replace("m", "").strip())
    except ValueError:
        return None


CAMPUS_KINDS = {"university", "school", "college", "dormitory", "chapel", "stadium"}

HEIGHT_BY_TYPE = {
    "dormitory": 15, "university": 14, "school": 12, "college": 14,
    "residential": 8, "house": 7, "detached": 7, "apartments": 13,
    "commercial": 7, "retail": 6, "office": 14, "hotel": 30,
    "garage": 3, "garages": 3, "shed": 3, "parking": 13,
    "church": 13, "chapel": 12, "stadium": 22, "warehouse": 8,
    "roof": 5, "industrial": 8, "carport": 3,
}

# Hand-tuned heights for SMU buildings OSM leaves untagged.
NAMED_HEIGHT = {
    "Dallas Hall": 17, "Fondren Library SMU": 16, "Fondren Library SMU": 16, "Perkins Chapel": 12,
    "Moody Coliseum": 20, "McFarlin Memorial Auditorium": 18,
    "Hughes-Trigg Student Center": 14, "Meadows Museum": 14,
    "George W. Bush Presidential Center": 16, "Owens Arts Center": 14,
    "Highland Park United Methodist Church": 16,
}


def main():
    if not os.path.exists(SRC):
        sys.exit(f"missing {SRC}")
    root = ET.parse(SRC).getroot()

    nodes = {}
    node_tags = []
    for n in root.iter("node"):
        nid = n.get("id")
        lat, lon = float(n.get("lat")), float(n.get("lon"))
        nodes[nid] = (lat, lon)
        tags = {t.get("k"): t.get("v") for t in n.iter("tag")}
        if tags:
            node_tags.append((tags, lat, lon))

    ways = {}
    for w in root.iter("way"):
        tags = {t.get("k"): t.get("v") for t in w.iter("tag")}
        refs = [nd.get("ref") for nd in w.iter("nd")]
        ways[w.get("id")] = (tags, refs)

    def way_pts(refs):
        return [to_xy(*nodes[r]) for r in refs if r in nodes]

    buildings = []
    roads = []
    areas = []
    trees = []
    pois = []
    campus = None

    def add_building(tags, pts):
        pts = simplify(pts)
        if len(pts) < 3:
            return
        a = area(pts)
        if abs(a) < 12:
            return
        if a < 0:  # make CCW in x/z (consistent winding)
            pts = pts[::-1]
        btype = tags.get("building", "yes")
        name = tags.get("name", "")
        if name == "Dallas Hall":
            # OSM traces the south portico as part of the outline; cut it back to the facade
            # so the game can model the open, columned portico in front of it.
            pts = [p for p in pts if not (p[1] > 31.7 and -27.0 < p[0] < -2.7)]
        h = parse_float(tags.get("height")) or NAMED_HEIGHT.get(name)
        if h is None:
            lv = parse_float(tags.get("building:levels"))
            if lv:
                h = lv * 3.6 + 1.0
        if h is None:
            h = NAMED_HEIGHT.get(name)
        if h is None:
            h = HEIGHT_BY_TYPE.get(btype)
        if h is None:
            h = 12 if abs(a) > 1500 else (9 if abs(a) > 400 else 7)
        if btype == "stadium":
            kind = "stadium"
        elif btype == "roof":
            kind = "roof"
        elif btype in ("parking", "garage") and abs(a) > 800:
            kind = "parking"
        elif btype in CAMPUS_KINDS or tags.get("operator", "").startswith("Southern Meth"):
            kind = "campus"
        elif btype in ("house", "detached", "residential") and abs(a) < 700:
            kind = "house"
        else:
            kind = "other"
        b = {"p": flat(pts), "h": r1(h), "k": kind}
        if name:
            b["n"] = name
        buildings.append(b)

    for wid, (tags, refs) in ways.items():
        pts = way_pts(refs)
        if len(pts) < 2:
            continue
        closed = len(refs) > 3 and refs[0] == refs[-1]
        if "building" in tags and closed:
            add_building(tags, pts)
            continue
        if tags.get("amenity") == "university" and tags.get("short_name") == "SMU":
            campus = flat(simplify(pts))
            continue
        hw = tags.get("highway")
        if hw:
            if hw in ("construction", "platform", "proposed"):
                continue
            width = {
                "motorway": 14, "motorway_link": 7, "secondary": 13, "secondary_link": 7,
                "tertiary": 11, "tertiary_link": 6, "residential": 8.5, "unclassified": 8,
                "service": 5, "pedestrian": 7, "footway": 2.6, "path": 2.2, "cycleway": 3,
                "steps": 2.6,
            }.get(hw, 5)
            if tags.get("area") == "yes" and closed:
                areas.append({"t": "plaza", "p": flat(simplify(pts))})
                continue
            kind = "foot" if hw in ("footway", "path", "cycleway", "steps", "pedestrian") else "road"
            road = {"t": kind, "w": width, "p": flat(simplify(pts, 0.1))}
            if hw == "steps":
                road["s"] = 1
            if tags.get("name"):
                road["n"] = tags["name"]
            if tags.get("layer", "0").startswith("-") or tags.get("tunnel") == "yes":
                continue
            roads.append(road)
            continue
        if not closed:
            continue
        t = None
        lei, lu, nat, am = tags.get("leisure"), tags.get("landuse"), tags.get("natural"), tags.get("amenity")
        if nat == "water" or lei == "swimming_pool" or am == "fountain":
            t = "water"
        elif lei == "pitch" or lei == "track":
            t = "pitch"
        elif lei == "stadium":
            t = "stadium"
        elif lei in ("park", "garden", "playground") or lu in ("grass", "recreation_ground", "cemetery") or nat in ("grassland", "scrub", "wood"):
            t = "grass"
        elif am == "parking":
            t = "parking"
        if t:
            ar = {"t": t, "p": flat(simplify(pts))}
            if tags.get("name"):
                ar["n"] = tags["name"]
            if tags.get("sport"):
                ar["s"] = tags["sport"]
            areas.append(ar)

    # Building multipolygons: use outer rings.
    for rel in root.iter("relation"):
        tags = {t.get("k"): t.get("v") for t in rel.iter("tag")}
        if "building" not in tags:
            continue
        for m in rel.iter("member"):
            if m.get("type") == "way" and m.get("role") == "outer" and m.get("ref") in ways:
                wt, refs = ways[m.get("ref")]
                if len(refs) > 3 and refs[0] == refs[-1]:
                    merged = dict(tags)
                    merged.update({k: v for k, v in wt.items() if k != "building"})
                    add_building(merged, way_pts(refs))

    for tags, lat, lon in node_tags:
        x, z = to_xy(lat, lon)
        if tags.get("natural") == "tree":
            trees += [r1(x), r1(z)]
        elif tags.get("amenity") == "fountain":
            pois.append({"t": "fountain", "x": r1(x), "z": r1(z), "n": tags.get("name", "Fountain")})
        elif tags.get("tourism") == "artwork":
            pois.append({"t": "art", "x": r1(x), "z": r1(z), "n": tags.get("name", "Sculpture"), "s": tags.get("artist_name", "")})
        elif "entrance" in tags:
            pois.append({"t": "entrance", "x": r1(x), "z": r1(z), "n": tags.get("name", ""), "m": 1 if tags.get("entrance") == "main" else 0})
        elif tags.get("man_made") == "flagpole":
            pois.append({"t": "flagpole", "x": r1(x), "z": r1(z), "n": "Flagpole"})

    # Named fountains drawn as areas also become POIs.
    for a in areas:
        if a["t"] == "water" and a.get("n"):
            pts = list(zip(a["p"][0::2], a["p"][1::2]))
            cx, cz = centroid(pts)
            pois.append({"t": "fountain", "x": r1(cx), "z": r1(cz), "n": a["n"]})

    xs = [b["p"][i] for b in buildings for i in range(0, len(b["p"]), 2)]
    zs = [b["p"][i] for b in buildings for i in range(1, len(b["p"]), 2)]
    world = {
        "origin": {"lat": LAT0, "lon": LON0},
        "bounds": [r1(min(xs)), r1(min(zs)), r1(max(xs)), r1(max(zs))],
        "campus": campus,
        "buildings": buildings,
        "roads": roads,
        "areas": areas,
        "trees": trees,
        "pois": pois,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(world, f, separators=(",", ":"))
    print(f"buildings={len(buildings)} roads={len(roads)} areas={len(areas)} trees={len(trees)//2} pois={len(pois)}")
    print(f"wrote {OUT} ({os.path.getsize(OUT)//1024} KB)")

    # Print anchor positions for hand-placed landmarks.
    for b in buildings:
        if b.get("n") in ("Dallas Hall", "Perkins Chapel", "Fondren Library SMU", "Hughes-Trigg Student Center",
                          "Moody Coliseum", "McFarlin Memorial Auditorium", "Meadows Museum",
                          "George W. Bush Presidential Center", "Dedman Center for Lifetime Sports", "Owens Arts Center"):
            pts = list(zip(b["p"][0::2], b["p"][1::2]))
            cx, cz = centroid(pts)
            print(f"  {b['n']}: ({cx:.0f}, {cz:.0f}) h={b['h']}")
    for a in areas:
        if a["t"] in ("stadium",) or a.get("n") in ("Westcott Field",):
            pts = list(zip(a["p"][0::2], a["p"][1::2]))
            cx, cz = centroid(pts)
            print(f"  area {a.get('n')}: ({cx:.0f}, {cz:.0f}) n={len(pts)}")
    for p in pois:
        if p["t"] in ("flagpole", "fountain"):
            print(f"  poi {p['n']}: ({p['x']}, {p['z']})")
    for r in roads:
        if r.get("n") in ("Bishop Boulevard", "Mustang Mall", "Doak Walker Plaza"):
            print(f"  road {r['n']}: {r['p'][:2]} -> {r['p'][-2:]}")


if __name__ == "__main__":
    main()
