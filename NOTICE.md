# Third-party data and software

SMU Simulator is a fan project. It is not affiliated with, sponsored or endorsed by Southern Methodist University.
"SMU", "Mustangs" and "Peruna" belong to Southern Methodist University.

| What | Where it's used | Source | License |
| --- | --- | --- | --- |
| Map data (buildings, roads, paths, names) | `data/smu.osm`, `src/data/world.json`, `src/data/roofs.json`, `src/data/traffic.json` (road graph) | © OpenStreetMap contributors, https://www.openstreetmap.org/copyright | Open Database License (ODbL) 1.0. The derived files in `src/data/` are made available under the ODbL. |
| Aerial imagery | `src/data/imagery/` | USGS / USDA National Agriculture Imagery Program (NAIP) | Public domain |
| Elevation (bare earth DEM) | `src/data/terrain.json` | USGS 3D Elevation Program (3DEP) | Public domain |
| Lidar building and tree heights | `src/data/world.json` (`lt`, `le`, `lf`, `lp`, tree heights) | USGS 3DEP lidar, TX_Pecos_Dallas_B3_2018 | Public domain |
| Traffic volumes (AADT counts) | `data/txdot-aadt.json`, `src/data/traffic.json` (`d`, `stations`) | Texas Department of Transportation, TxDOT Open Data Portal, https://gis-txdot.opendata.arcgis.com | Public data, used under the TxDOT Open Data Portal terms |
| Live weather | fetched at runtime | Open-Meteo.com, https://open-meteo.com | CC BY 4.0 |
| Surface scans and small props (brick, stone, bark, turf, paving, fabric) | `src/assets/` | Poly Haven, https://polyhaven.com | CC0 1.0 |
| Body, clothing and hair base data for people | `src/assets/` | MakeHuman, http://www.makehumancommunity.org | CC0 1.0 |
| 3D engine | bundled | three.js, https://threejs.org | MIT |
| Hip-roof geometry (build tool only) | `tools/bake-roofs.html` | straight-skeleton (CGAL) by StrandedKitty | MIT |
| Font | loaded from Google Fonts | Inter | SIL Open Font License |
