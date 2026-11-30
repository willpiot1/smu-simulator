#!/usr/bin/env python3
"""Measure real building and tree heights from USGS 3DEP lidar (TX_Pecos_Dallas_B3_2018, public domain).

Reads the Entwine (EPT) point cloud on AWS for the map area, then for every building footprint in
src/data/world.json stores:
  lt  roof top   (95th percentile of returns inside the footprint)   local metres (0 = ground at Dallas Hall)
  le  eave       (low percentile of returns near the footprint edge) local metres
  lf  1 = flat roof, 0 = pitched (spread of heights across the roof)
and every tree gets a 4th value: measured height above ground.

  .venv/bin/python tools/build_lidar.py          (needs laspy, lazrs, numpy, scipy, pillow)
"""
import concurrent.futures as cf
import base64
import json
import math
import os
import urllib.request

import laspy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "data", "lidar-cache")
WORLD = os.path.join(ROOT, "src", "data", "world.json")
TERRAIN = os.path.join(ROOT, "src", "data", "terrain.json")
EPT = "https://s3-us-west-2.amazonaws.com/usgs-lidar-public/TX_Pecos_Dallas_B3_2018"
MAX_DEPTH = int(os.environ.get("LIDAR_DEPTH", "10"))  # ~1 point per m^2

LAT0, LON0 = 32.84545, -96.78475
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
R_EARTH = 6378137.0
X0, Z0, W_M, H_M = -820.0, -900.0, 1920.0, 2304.0
CELL = 1.0  # raster resolution (m)
DEBUG = {'Dallas Hall', 'Perkins Chapel', 'Armstrong Commons', 'Fondren Library SMU', 'Moody Coliseum', 'Hughes-Trigg Student Center'}


def to_merc(x, z):
    lon, lat = LON0 + x / KX, LAT0 - z / KZ
    return R_EARTH * math.radians(lon), R_EARTH * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def get(url, path=None):
    if path and os.path.exists(path):
        return open(path, "rb").read()
    for attempt in range(6):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "campus-sim-builder"}), timeout=180).read()
            break
        except Exception:  # noqa: BLE001 - flaky DNS / network: back off and retry
            if attempt == 5:
                raise
            __import__("time").sleep(2 * (attempt + 1))
    if path:
        open(path, "wb").write(data)
    return data


def main():
    os.makedirs(CACHE, exist_ok=True)
    meta = json.loads(get(EPT + "/ept.json", os.path.join(CACHE, "ept.json")))
    b = meta["bounds"]
    size = b[3] - b[0]
    mx0, my1 = to_merc(X0, Z0)  # north-west corner -> min x, max y
    mx1, my0 = to_merc(X0 + W_M, Z0 + H_M)
    q = (mx0, my0, mx1, my1)

    def node_bounds(key):
        d, x, y, z = map(int, key.split("-"))
        s = size / (2 ** d)
        return b[0] + x * s, b[1] + y * s, b[0] + (x + 1) * s, b[1] + (y + 1) * s

    def hits(key):
        x0, y0, x1, y1 = node_bounds(key)
        return not (x1 < q[0] or x0 > q[2] or y1 < q[1] or y0 > q[3])

    # walk the hierarchy (pages are fetched on demand)
    nodes = []
    pages = ["0-0-0-0"]
    while pages:
        page = pages.pop()
        h = json.loads(get(f"{EPT}/ept-hierarchy/{page}.json", os.path.join(CACHE, f"h-{page}.json")))
        for key, count in h.items():
            d = int(key.split("-")[0])
            if d > MAX_DEPTH or not hits(key):
                continue
            if count == -1:
                if key != page:
                    pages.append(key)
                continue
            if count > 0:
                nodes.append(key)
    nodes = sorted(set(nodes))
    print(f"{len(nodes)} lidar nodes to read (depth <= {MAX_DEPTH})")

    def load(key):
        raw = get(f"{EPT}/ept-data/{key}.laz", os.path.join(CACHE, f"{key}.laz"))
        las = laspy.read(__import__("io").BytesIO(raw))
        x, y, zz = np.asarray(las.x), np.asarray(las.y), np.asarray(las.z)
        cls = np.asarray(las.classification)
        m = (x >= q[0]) & (x <= q[2]) & (y >= q[1]) & (y <= q[3]) & (cls != 7) & (cls != 18)
        return x[m], y[m], zz[m], cls[m]

    xs, ys, zs, cs = [], [], [], []
    with cf.ThreadPoolExecutor(8) as ex:
        for i, (x, y, z, c) in enumerate(ex.map(load, nodes)):
            xs.append(x); ys.append(y); zs.append(z); cs.append(c)
    x = np.concatenate(xs); y = np.concatenate(ys); z = np.concatenate(zs); c = np.concatenate(cs)
    print(f"{len(x):,} points; classes {dict(zip(*np.unique(c, return_counts=True)))}")

    # mercator -> local metres
    lon = np.degrees(x / R_EARTH)
    lat = np.degrees(2 * np.arctan(np.exp(y / R_EARTH)) - math.pi / 2)
    lx = (lon - LON0) * KX
    lz = -(lat - LAT0) * KZ

    # terrain (same grid the game uses) -> height above ground
    t = json.load(open(TERRAIN))
    grid = np.frombuffer(base64.b64decode(t["cm"]), dtype="<i2").astype(np.float32).reshape(t["nz"], t["nx"]) / 100.0
    ref = t["ref"]
    gi = np.clip((lx - t["x0"]) / t["step"], 0, t["nx"] - 1.001)
    gj = np.clip((lz - t["z0"]) / t["step"], 0, t["nz"] - 1.001)
    i0, j0 = gi.astype(int), gj.astype(int)
    fx, fz = gi - i0, gj - j0
    g = (grid[j0, i0] * (1 - fx) + grid[j0, i0 + 1] * fx) * (1 - fz) + (grid[j0 + 1, i0] * (1 - fx) + grid[j0 + 1, i0 + 1] * fx) * fz
    zl = z - ref  # absolute height in the game's frame
    ground_ok = np.median((zl - g)[c == 2]) if (c == 2).any() else 0.0
    print(f"lidar ground vs DEM median offset: {ground_ok:.2f} m")
    zl = zl - ground_ok
    hag = zl - g

    # 1 m surface raster: highest return per cell
    W, H = int(W_M / CELL), int(H_M / CELL)
    ci = np.clip(((lx - X0) / CELL).astype(int), 0, W - 1)
    cj = np.clip(((lz - Z0) / CELL).astype(int), 0, H - 1)
    dsm = np.full((H, W), -np.inf, np.float32)
    np.maximum.at(dsm, (cj, ci), zl.astype(np.float32))
    hmax = np.full((H, W), -np.inf, np.float32)
    np.maximum.at(hmax, (cj, ci), hag.astype(np.float32))

    world = json.load(open(WORLD))
    to_px = lambda px, pz: ((px - X0) / CELL, (pz - Z0) / CELL)
    measured = 0
    for bd in world["buildings"]:
        for k in ("lt", "le", "lf", "lp"):
            bd.pop(k, None)
        pts = [to_px(bd["p"][i], bd["p"][i + 1]) for i in range(0, len(bd["p"]), 2)]
        xs_, ys_ = [p[0] for p in pts], [p[1] for p in pts]
        bx0, by0 = max(0, int(min(xs_)) - 2), max(0, int(min(ys_)) - 2)
        bx1, by1 = min(W, int(max(xs_)) + 3), min(H, int(max(ys_)) + 3)
        if bx1 - bx0 < 3 or by1 - by0 < 3:
            continue
        m = Image.new("L", (bx1 - bx0, by1 - by0), 0)
        ImageDraw.Draw(m).polygon([(px - bx0, py - by0) for px, py in pts], fill=255)
        m = np.asarray(m) > 0
        inner = ndimage.binary_erosion(m, iterations=1)
        if inner.sum() < 6:
            inner = m
        sub_z = dsm[by0:by1, bx0:bx1]
        sub_h = hmax[by0:by1, bx0:bx1]
        vals = sub_z[inner]
        hv = sub_h[inner]
        ok = np.isfinite(vals)
        if ok.sum() < max(6, inner.sum() * 0.35):
            continue
        vals, hv = vals[ok], hv[ok]
        # a footprint with mostly ground-level returns wasn't built yet in 2018 (or is a canopy)
        if np.percentile(hv, 75) < 2.2:
            continue
        # Fit the roof as height = eave + pitch * (distance from the outline). A hip/gable roof rises
        # steadily inward; flat or multi-level roofs don't. Domes and lanterns are trimmed as outliers.
        dist = ndimage.distance_transform_edt(m) * CELL
        sel = inner & np.isfinite(sub_z) & (sub_h > 1.8)
        if sel.sum() < 6:
            continue
        zz_, dd_ = sub_z[sel], dist[sel]
        lo, hi = np.percentile(zz_, 3), np.percentile(zz_, 96)
        keep = (zz_ >= lo) & (zz_ <= hi)
        zz_, dd_ = zz_[keep], dd_[keep]
        p5, p15, p40, p75, p92 = (float(np.percentile(zz_, q)) for q in (5, 15, 40, 75, 92))
        spread = p92 - p15
        corr, slope, icpt = 0.0, 0.0, p15
        if zz_.size >= 10 and dd_.std() > 0.5:
            corr = float(np.corrcoef(dd_, zz_)[0, 1])
            slope, icpt = (float(v) for v in np.polyfit(dd_, zz_, 1))
        maxd = float(dist[m].max())
        # rising inward = pitched; a big height spread without that trend is a multi-level flat roof
        pitched = (corr > 0.3 and slope > 0.1) or (spread > 2.2 and corr > 0.15)
        if pitched:
            flat = 0
            top = p92
            eave = min(max(icpt, p5), p40) if corr > 0.3 else p15
            pitch = slope if (corr > 0.3 and 0.15 < slope < 1.6) else (top - eave) / max(1.0, 0.85 * maxd)
            bd["lp"] = round(float(min(1.4, max(0.2, pitch))), 2)
        else:
            flat = 1
            top = p75
            eave = top
            bd.pop("lp", None)
        if bd.get("n") in DEBUG:
            print(f"    {bd['n']}: cells {zz_.size} spread {spread:.1f} corr {corr:.2f} slope {slope:.2f} icpt {icpt:.1f} p5 {p5:.1f} p40 {p40:.1f} p92 {p92:.1f} maxd {maxd:.1f}")
        bd["lt"], bd["le"], bd["lf"] = round(top, 2), round(eave, 2), flat
        measured += 1
    print(f"buildings measured: {measured} / {len(world['buildings'])}")

    # trees: height of the canopy over each detected crown
    tr = world["trees"]
    step = 4 if world.get("treeFormat") == "x,z,r,h" else 3
    out = []
    for i in range(0, len(tr), step):
        tx, tz, r = tr[i], tr[i + 1], tr[i + 2]
        px, py = to_px(tx, tz)
        rr = max(1, int(r * 0.6 / CELL))
        x0_, x1_ = max(0, int(px) - rr), min(W, int(px) + rr + 1)
        y0_, y1_ = max(0, int(py) - rr), min(H, int(py) + rr + 1)
        win = hmax[y0_:y1_, x0_:x1_]
        win = win[np.isfinite(win)]
        h = float(np.percentile(win, 90)) if win.size else 0.0
        if not (2.5 <= h <= 35):
            h = 0.0  # unknown -> game estimates from crown size
        out += [tx, tz, r, round(h, 1)]
    world["trees"] = out
    world["treeFormat"] = "x,z,r,h"
    print(f"trees with measured height: {sum(1 for i in range(3, len(out), 4) if out[i] > 0)} / {len(out) // 4}")
    json.dump(world, open(WORLD, "w"), separators=(",", ":"))

    # spot checks
    for bd in world["buildings"]:
        if bd.get("n") in ("Dallas Hall", "Fondren Library SMU", "Moody Coliseum", "McFarlin Memorial Auditorium", "Perkins Chapel",
                           "George W. Bush Presidential Center", "Hughes-Trigg Student Center", "Armstrong Commons"):
            print(f"  {bd['n']}: top {bd.get('lt')} eave {bd.get('le')} flat {bd.get('lf')} pitch {bd.get('lp')} (old estimate {bd['h']} m above ground)")
    print(f"pitched {sum(1 for bd in world['buildings'] if bd.get('lf') == 0)}, flat {sum(1 for bd in world['buildings'] if bd.get('lf') == 1)}")


if __name__ == "__main__":
    main()
