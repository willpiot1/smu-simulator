#!/usr/bin/env python3
"""Download public-domain USGS NAIP aerial imagery for the map and derive data from it.

Outputs
  src/data/imagery/*.webp   ground photo tiles (sharper over campus)
  src/data/imagery.json     tile placement in local meters
  src/data/world.json       updated in place with:
                              trees    -> [x, z, crownRadius, ...] detected from tree canopy in the photo
                              roof colour "rc" (hex) and "flat" flag for every building

Run with the project venv (numpy, pillow, scipy):
  .venv/bin/python tools/build_imagery.py
Imagery: USGS / USDA NAIP via The National Map (public domain).
"""
import concurrent.futures as cf
import io
import json
import math
import os
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "data", "imagery-cache")
OUT_DIR = os.path.join(ROOT, "src", "data", "imagery")
WORLD = os.path.join(ROOT, "src", "data", "world.json")

LAT0, LON0 = 32.84545, -96.78475
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
X0, Z0 = -820.0, -900.0  # north-west corner of the imaged area (local meters)
TILE = 384.0
COLS, ROWS = 5, 6
HI_PX, LO_PX = 1280, 640  # ~0.3 m/px on campus, 0.6 m/px elsewhere
ANALYSIS = 0.5  # m/px of the analysis mosaic

SERVICE = "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage"


def lonlat(x, z):
    return LON0 + x / KX, LAT0 - z / KZ


def fetch(x0, z0, px):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"{int(x0)}_{int(z0)}_{px}.png")
    if os.path.exists(path):
        return Image.open(path).convert("RGB")
    w, n = lonlat(x0, z0)
    e, s = lonlat(x0 + TILE, z0 + TILE)
    q = urllib.parse.urlencode({
        "bbox": f"{w},{s},{e},{n}", "bboxSR": 4326, "imageSR": 4326, "size": f"{px},{px}",
        "format": "png", "interpolation": "RSP_BilinearInterpolation", "f": "image",
    })
    req = urllib.request.Request(f"{SERVICE}?{q}", headers={"User-Agent": "campus-sim-builder"})
    for attempt in range(4):
        try:
            data = urllib.request.urlopen(req, timeout=120).read()
            img = Image.open(io.BytesIO(data)).convert("RGB")
            img.save(path)
            return img
        except Exception as ex:  # noqa: BLE001
            print("  retry", attempt + 1, ex)
    raise RuntimeError(f"failed tile {x0},{z0}")


def point_in_poly(x, z, pts):
    inside = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, zi = pts[i]
        xj, zj = pts[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            inside = not inside
        j = i
    return inside


def main():
    world = json.load(open(WORLD))
    campus = list(zip(world["campus"][0::2], world["campus"][1::2]))

    def is_campus_tile(c, r):
        x0, z0 = X0 + c * TILE, Z0 + r * TILE
        for fx in (0.1, 0.5, 0.9):
            for fz in (0.1, 0.5, 0.9):
                if point_in_poly(x0 + fx * TILE, z0 + fz * TILE, campus):
                    return True
        return False

    jobs = [(c, r, HI_PX if is_campus_tile(c, r) else LO_PX) for r in range(ROWS) for c in range(COLS)]
    print(f"downloading {len(jobs)} tiles ({sum(1 for j in jobs if j[2] == HI_PX)} high-res)")
    with cf.ThreadPoolExecutor(4) as ex:
        imgs = dict(zip([(c, r) for c, r, _ in jobs], ex.map(lambda j: fetch(X0 + j[0] * TILE, Z0 + j[1] * TILE, j[2]), jobs)))

    os.makedirs(OUT_DIR, exist_ok=True)
    for f in os.listdir(OUT_DIR):
        os.remove(os.path.join(OUT_DIR, f))
    manifest = {"source": "USGS/USDA NAIP orthoimagery (public domain)", "tiles": []}
    apx = int(TILE / ANALYSIS)
    mosaic = np.zeros((ROWS * apx, COLS * apx, 3), np.uint8)
    for (c, r, px) in jobs:
        img = imgs[(c, r)]
        name = f"t{c}_{r}.webp"
        img.save(os.path.join(OUT_DIR, name), "WEBP", quality=84 if px == HI_PX else 72, method=6)
        manifest["tiles"].append({"f": name, "x": X0 + c * TILE, "z": Z0 + r * TILE, "s": TILE, "hi": px == HI_PX})
        mosaic[r * apx:(r + 1) * apx, c * apx:(c + 1) * apx] = np.asarray(img.resize((apx, apx), Image.BILINEAR))
    json.dump(manifest, open(os.path.join(ROOT, "src", "data", "imagery.json"), "w"), indent=1)
    H, W = mosaic.shape[:2]
    to_px = lambda x, z: ((x - X0) / ANALYSIS, (z - Z0) / ANALYSIS)

    # ---- masks of things that are not trees (buildings, roads) ----
    block = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(block)
    for b in world["buildings"]:
        pts = [to_px(b["p"][i], b["p"][i + 1]) for i in range(0, len(b["p"]), 2)]
        if len(pts) >= 3:
            d.polygon(pts, fill=255)
    for rd in world["roads"]:
        if rd["t"] != "road":
            continue
        pts = [to_px(rd["p"][i], rd["p"][i + 1]) for i in range(0, len(rd["p"]), 2)]
        d.line(pts, fill=255, width=max(1, int(rd["w"] * 0.8 / ANALYSIS)))
    block = np.asarray(block) > 0

    # ---- tree canopy: dark, green-dominant pixels ----
    rgb = mosaic.astype(np.float32)
    R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = 0.3 * R + 0.59 * G + 0.11 * B
    exg = 2 * G - R - B  # excess-green index
    smooth_lum = ndimage.uniform_filter(lum, 5)
    canopy = (exg > 12) & (smooth_lum < 98) & (G > R) & ~block
    canopy = ndimage.binary_opening(canopy, iterations=2)
    canopy = ndimage.binary_closing(canopy, iterations=1)
    dist = ndimage.distance_transform_edt(canopy) * ANALYSIS
    # crown centres = local maxima of the distance-to-edge map, biggest first, with overlap suppression
    peaks = (dist == ndimage.maximum_filter(dist, size=7)) & (dist >= 1.4)
    py, px_ = np.nonzero(peaks)
    order = np.argsort(-dist[py, px_])
    grid, trees = {}, []
    for i in order:
        x, z = X0 + px_[i] * ANALYSIS, Z0 + py[i] * ANALYSIS
        r = float(min(dist[py[i], px_[i]] * 1.15, 9.0))
        gx, gz = int(x // 10), int(z // 10)
        ok = True
        for ax in range(gx - 2, gx + 3):
            for az in range(gz - 2, gz + 3):
                for (tx, tz, tr) in grid.get((ax, az), ()):
                    if (tx - x) ** 2 + (tz - z) ** 2 < ((tr + r) * 0.62) ** 2:
                        ok = False
                        break
                if not ok:
                    break
            if not ok:
                break
        if ok:
            grid.setdefault((gx, gz), []).append((x, z, r))
            trees += [round(x, 1), round(z, 1), round(r, 1)]
    world["trees"] = trees
    world["treeFormat"] = "x,z,r"
    print(f"trees detected: {len(trees) // 3}")

    # ---- roof colours ----
    for b in world["buildings"]:
        pts = [to_px(b["p"][i], b["p"][i + 1]) for i in range(0, len(b["p"]), 2)]
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        bx0, by0 = max(0, int(min(xs)) - 1), max(0, int(min(ys)) - 1)
        bx1, by1 = min(W, int(max(xs)) + 2), min(H, int(max(ys)) + 2)
        if bx1 - bx0 < 2 or by1 - by0 < 2:
            continue
        m = Image.new("L", (bx1 - bx0, by1 - by0), 0)
        ImageDraw.Draw(m).polygon([(x - bx0, y - by0) for x, y in pts], fill=255)
        m = np.asarray(m) > 0
        er = ndimage.binary_erosion(m, iterations=2)
        if er.sum() >= 4:
            m = er
        if m.sum() < 2:
            continue
        px = mosaic[by0:by1, bx0:bx1][m].astype(np.float32)
        med = np.median(px, axis=0)
        b["rc"] = "#%02x%02x%02x" % tuple(int(v) for v in med)
        mx, mn = med.max(), med.min()
        b["flat"] = 1 if (mx > 150 and mx - mn < 40) else 0  # bright, unsaturated = membrane flat roof
    json.dump(world, open(WORLD, "w"), separators=(",", ":"))
    total = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR))
    print(f"imagery: {len(manifest['tiles'])} tiles, {total / 1e6:.1f} MB")
    Image.fromarray((canopy * 255).astype(np.uint8)).resize((W // 4, H // 4)).save(os.path.join(CACHE, "canopy_preview.png"))


if __name__ == "__main__":
    main()
