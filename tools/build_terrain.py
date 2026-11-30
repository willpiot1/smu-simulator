#!/usr/bin/env python3
"""Download USGS 3DEP bare-earth elevation (public domain) and write src/data/terrain.json.

The grid covers the same area as the aerial imagery. Heights are metres relative to
the ground at Dallas Hall (local origin), stored as base64 little-endian int16 centimetres.

  .venv/bin/python tools/build_terrain.py
"""
import base64
import io
import json
import math
import os
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "data", "imagery-cache")
OUT = os.path.join(ROOT, "src", "data", "terrain.json")
LAT0, LON0 = 32.84545, -96.78475
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
X0, Z0, W_M, H_M = -820.0, -900.0, 1920.0, 2304.0  # matches build_imagery.py (5 x 6 tiles of 384 m)
STEP = 3.0
SERVICE = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"


def lonlat(x, z):
    return LON0 + x / KX, LAT0 - z / KZ


def main():
    nx, nz = int(W_M / STEP) + 1, int(H_M / STEP) + 1
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, f"dem_{nx}x{nz}.tif")
    if not os.path.exists(path):
        # sample centres of the grid cells: extend bbox by half a step on each side
        w, n = lonlat(X0 - STEP / 2, Z0 - STEP / 2)
        e, s = lonlat(X0 + W_M + STEP / 2, Z0 + H_M + STEP / 2)
        q = urllib.parse.urlencode({
            "bbox": f"{w},{s},{e},{n}", "bboxSR": 4326, "imageSR": 4326, "size": f"{nx},{nz}",
            "format": "tiff", "pixelType": "F32", "noDataInterpretation": "esriNoDataMatchAny",
            "interpolation": "RSP_BilinearInterpolation", "compression": "None", "f": "image",
        })
        data = urllib.request.urlopen(urllib.request.Request(f"{SERVICE}?{q}", headers={"User-Agent": "campus-sim-builder"}), timeout=180).read()
        open(path, "wb").write(data)
    img = Image.open(path)
    dem = np.array(img, dtype=np.float32)
    assert dem.shape == (nz, nx), dem.shape
    dem[(dem < -100) | (dem > 1000)] = np.nan
    if np.isnan(dem).any():
        idx = ndimage.distance_transform_edt(np.isnan(dem), return_distances=False, return_indices=True)
        dem = dem[tuple(idx)]
    dem = ndimage.gaussian_filter(dem, 0.7)  # take the edge off lidar noise
    # reference: ground at Dallas Hall (local origin)
    ix, iz = int((0 - X0) / STEP), int((0 - Z0) / STEP)
    ref = float(dem[iz, ix])
    rel = dem - ref
    cm = np.clip(np.round(rel * 100), -32000, 32000).astype("<i2")
    out = {"x0": X0, "z0": Z0, "step": STEP, "nx": nx, "nz": nz, "ref": round(ref, 2),
           "source": "USGS 3DEP bare-earth DEM (public domain)", "cm": base64.b64encode(cm.tobytes()).decode()}
    json.dump(out, open(OUT, "w"))
    print(f"terrain {nx}x{nz} @ {STEP} m, ground at Dallas Hall {ref:.1f} m ASL, relative range {rel.min():.1f} .. {rel.max():.1f} m")
    print(f"campus samples: quad {rel[int((150 - Z0) / STEP), int((-16 - X0) / STEP)]:.2f}, boulevard {rel[int((400 - Z0) / STEP), int((-35 - X0) / STEP)]:.2f}, stadium {rel[int((852 - Z0) / STEP), int((191 - X0) / STEP)]:.2f}")
    print(f"wrote {OUT} ({os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
