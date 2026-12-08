# SMU Simulator

A 3D open-world walk around Southern Methodist University's campus in Dallas,
built from real OpenStreetMap data with three.js.

## Run it

**Play a downloaded copy:** double-click `SMU Simulator.html` from the Google Drive folder. It is a single self-contained file, so you do not need a server. You need internet for the font and live weather. A fresh GitHub clone does not include this generated file: first follow the development setup below, then run `npm run standalone`.

**For development:**

```bash
npm ci
npm run dev
```

Then open http://localhost:5173 (or the port Vite prints).

After changing code, run `npm run standalone` to regenerate `SMU Simulator.html`. `npm run build` produces a static site in `dist/` that you can host anywhere (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

## Work from another computer

The GitHub repository is https://github.com/willpiot1/smu-simulator.
The Google Drive copy lives in **Build → Fun projects → SMU simulator**.

### GitHub: version history and development

Install Git and Node.js 22 LTS, then run:

```bash
git clone https://github.com/willpiot1/smu-simulator.git
cd smu-simulator
npm ci
npm run dev
```

Before starting later work, run `git pull --ff-only`. After editing, run
`npm test` and `npm run build`, review `git diff`, then commit and push your
changes. Push access requires your GitHub account or an invited collaborator.
Browser saves (character, settings and progress) stay in each browser; they do
not sync with the source files.

For a browser-only development environment, choose **Code → Codespaces → Create
codespace on main** on GitHub. The included development container installs the
Node dependencies. In its terminal run `npm run dev -- --host 0.0.0.0`, then open
forwarded port 5173. Codespaces availability and usage depend on your account.

### Google Drive: editable portable copy and playable download

- `Source/` contains the editable project, generated campus data, assets and lockfile.
  Download that folder to a computer with Node.js, then run `npm ci` and `npm run dev`.
- `SMU Simulator-Source.zip` is a convenient download of the same source.
- `SMU Simulator.html` is the downloadable game. Download it and open it in a browser;
  Drive's file preview is not a web host.
- `SMU Simulator-Web.zip` contains a built static website for manual hosting uploads.

GitHub and Drive do **not** automatically synchronize with each other. Use GitHub
for versioned work, and refresh the Drive source and downloads when you want to
share a new snapshot. If you edit the Drive source, copy those changes into a GitHub
checkout and commit/push them to update GitHub. Keep your Git checkout outside the
Drive sync folder. Drive excludes `.git`, installed dependencies, raw download
caches and local recordings; everything needed for normal development is included.
The original Mac project and its local recordings remain untouched.

## Publish on Netlify

The repo is ready to connect: `netlify.toml` tells Netlify to run `npm run build` and publish `dist/`. It also sets long-lived caching for the hashed assets and security headers, including a content security policy that allows only Google Fonts and the Open-Meteo weather API.

1. Push this folder to a GitHub repository.
2. In Netlify, choose **Add new site → Import an existing project → GitHub**, then pick the repo. The build settings fill in from `netlify.toml`.
3. Deploy. Every push to the main branch redeploys.

The share preview image is `public/og.jpg`. On Netlify builds its URL is made absolute automatically.

## What's in it

- **The real campus**: about 3,000 building footprints, every road and footpath, fountains, and the Meadows sculpture garden, all from OpenStreetMap.
- **Real aerial ground**: public-domain USGS/USDA NAIP orthophotos (about 0.3 m per pixel over campus) cover the ground, graded so lawns stay green at street level.
- **Real terrain**: USGS 3DEP bare-earth elevation at 3 m. Dallas Hall sits on the actual high point; the quad falls about 4 m toward the flagpole, the Boulevard and Ford Stadium sit about 10 m lower, and the creek valley to the west is about 30 m down. Roads, paths, trees and props all follow the ground.
- **Street traffic**: cars drive the real road network (lanes, one-ways, speed limits, the 24 signalised junctions and every stop sign from OpenStreetMap). How busy each street is comes from TxDOT's Annual Average Daily Traffic counts (US-75 about 218,000 vehicles a day, Mockingbird, Hillcrest, Lovers Lane, SMU Boulevard), scaled by the hour at Dallas time, so rush hour is busy and 3 a.m. is quiet. Cars follow each other, stop at red lights and stop signs, yield to bigger roads, and brake (and honk) if you stand in the street. Settings, Street traffic: TxDOT counts, Light, Rush hour or Off.
- **Measured building heights and roofs**: 2,974 of the 3,014 buildings are measured from the USGS 2018 Dallas aerial lidar (about 22 million laser points).
  - Each building's eave height, roof pitch and ridge come from fitting how its roof rises inward from the walls.
  - Flat and multi-level roofs are told apart from hips and gables.
  - Trees use their measured canopy height.
  - The 40 buildings built since 2018 fall back to estimates.
- **Buildings seated on the slope**:
  - Each building's first floor sits just above its uphill side.
  - A limestone plinth runs down to the lowest ground, so downhill sides show a raised basement.
- **Doors and entrance steps**:
  - About 125 doors, placed from OSM entrance points, from footpaths that end at a wall, and a main door on every larger campus hall.
  - Stone steps run from each door down to the real ground level, with landings and cheek walls on the Georgian halls.
  - Dallas Hall, Fondren, McFarlin and Perkins have porticoes on raised podiums with broad flights of steps, and OSM-mapped outdoor staircases are built as real steps.
  - You can walk up all of them.
- **Real trees**: about 12,400 trees, one wherever the aerial photo shows a canopy, sized to the real crown.
- **Real roofs**:
  - Each roof's color is sampled from the photo.
  - Bright membrane roofs stay flat; everything else gets a true hip roof built from the straight skeleton of its footprint, so L, U and odd shapes work.
  - Georgian campus buildings get slate dormers.
- **Collegiate Georgian facades**:
  - Procedural red brick with normal and roughness maps
  - White 6-over-6 sash windows with stone lintels and sills
  - A limestone base course and a projecting white cornice
  - Windows that light up at night
- **Graphics**: physically based materials, sky-driven environment lighting, ambient occlusion, bloom, and tree levels of detail. Pick High, Medium or Low in Settings.
- **Hand-built landmarks**, modeled against Google Earth reference views:
  - Dallas Hall's green copper dome and columned portico
  - Columned porticoes on Fondren Library, McFarlin Auditorium and Perkins Chapel
  - The Bush Center's Freedom Hall lantern
  - Perkins Chapel's steeple, plus cupolas on Fondren and McFarlin
  - Moody Coliseum's dome
  - A walkable Gerald J. Ford Stadium bowl with a lined field
  - Washburne Soccer and Track Stadium: the 8-lane Morrison-Bell track and soccer pitch, traced from aerial imagery, with the brick-podium grandstand you can climb, press box, scoreboard, windscreen and floodlights that come on at night
  - The Main Quad flagpole flying the US and Texas flags
  - Tailgate tents on the Boulevard
  - The downtown Dallas skyline on the horizon, with Reunion Tower and the green-outlined Bank of America Plaza at night
- **Live Dallas time and weather**: the sun follows real Dallas time and the sky uses current conditions from Open-Meteo. At night windows light up and lamps glow. You can override both in Settings.
- **Students**: around 100 of them walk the real footpath network. They chat, react to campus chat, and sometimes challenge you to tag.
- **Mini-games**
  - **Tag** (T near anyone): 45 seconds, and whoever is "it" at the end loses.
  - **Hilltop Tour speedrun** (H): reach 8 landmarks in any order. Your best time is saved.
  - **Find Peruna** (P): the mascot pony got loose. Follow the minimap hints and catch him.
- **Start flow**: Play → Character (name, suit, shirt, pants, skin, hair, hairstyle, hat including a cowboy hat, backpack, or Shuffle) → World (time of day, weather and season, previewed live behind the panel) → Enter campus. Returning players can Jump Straight In, and the pause menu reopens the same two steps.
- **Times of day**: Dawn, Morning, Noon, Golden hour, Dusk and Night are placed against today's real Dallas sunrise and sunset, so Golden hour is golden in December too.
- **Seasons**: Live (by the month in Dallas), Spring, Summer, Autumn or Winter tint the campus trees.
- **Campus map (M)**: a full-screen, north-up map with every building, street and landmark labelled. Drag to pan, scroll or pinch to zoom, and search places by name. Pick a place to see how far it is, set a waypoint (a gold beam you can see across campus, also on the minimap), or travel straight there.
- **Area titles**: the name of each landmark, quad and major hall fades in across the screen as you arrive.
- **Travel bar (1–4)**: walk, bike, e-scooter or helicopter, with live speed. Tap it on phones.
- **Clean touch layout** on phones, in portrait and landscape: a small Map and Menu button at the top, a translucent movement stick and Jump at the bottom. Drag the open view to look around while moving. Vehicles, powers, games, chat, passport and settings live in the menu. Automatic landmark cards, name tags, chat bubbles and unsolicited tag offers stay off the play screen; passport stamps still collect. Active challenges use a compact timer, with details in the menu. Web and flight controls appear only when relevant. Opening a menu, map or passport pauses mobile gameplay and clears held movement.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| 1 / 2 / 3 / 4 | Walk / bike / e-scooter / helicopter |
| M | Campus map (/ to search, M or Esc to close) |
| Shift | Sprint |
| Space | Jump |
| Drag mouse | Look around |
| Scroll | Zoom |
| E | Hop on/off your bike |
| I | Suit up as Iron Man (Space take off, W fly, A/D turn, Space/Q up/down, Shift afterburner, V helmet view, I land / suit down) |
| T | Challenge a nearby student to tag |
| H / P | Start the Hilltop Tour / Find Peruna |
| Enter | Campus chat |
| Esc | Settings |

## Updating the map

`data/smu.osm` is the raw OpenStreetMap extract. The pipeline runs `tools/build_world.py` (OSM to geometry), then `tools/build_imagery.py` (aerial tiles, tree detection, roof colors), then `tools/build_terrain.py` (elevation), then `tools/build_lidar.py` (measured heights; needs `.venv/bin/pip install laspy lazrs`), then `tools/bake_roofs.mjs` (hip roofs, computed in headless Chrome with the Vite dev server running on port 5179), then `tools/build_traffic.py` (the driving network and TxDOT counts; `npm run traffic` runs it alone, and it caches the counts in `data/txdot-aadt.json`, so delete that file to fetch fresh ones). First-time setup for the imagery step:

```bash
python3 -m venv .venv && .venv/bin/pip install numpy pillow scipy
```

To refresh everything and rebuild `src/data/`:

```bash
curl -A campus-sim-builder "https://api.openstreetmap.org/api/0.6/map?bbox=-96.7935,32.833,-96.7735,32.8535" -o data/smu.osm
npm run world
```

## Code map

- `tools/build_world.py`: converts OSM data into compact local-meter geometry.
- `src/world.js`: roads, water, collision grid, area names, footpath graph.
- `src/buildings.js`: facade textures, walls, cornices, hip roofs and dormers, the aerial-photo ground.
- `src/post.js`: ambient occlusion, bloom, tone mapping.
- `src/landmarks.js`: the hand-modeled SMU landmarks, trees, lamps, and tour checkpoints.
- `src/washburne.js`: Washburne Soccer and Track Stadium (track and pitch surface shader, grandstand, lights).
- `src/sky.js`: sun position, sky shader, clouds, rain, weather, skyline.
- `src/characters.js`: blocky students, the bike, and Peruna.
- `src/player.js`: input, movement, collision, camera.
- `src/npcs.js`: wandering students and their dialogue.
- `tools/build_traffic.py`, `src/traffic.js`: the road graph with TxDOT volumes, and the car simulation, traffic signals and stop signs.
- `src/games.js`: Tag, Hilltop Tour, Find Peruna.
- `src/ui.js`: HUD, minimap, area titles, travel bar, chat, speech bubbles, customizer.
- `src/places.js`, `src/bigmap.js`: the searchable place index, fast-travel spots and the full-screen map.

See `NOTICE.md` for all data sources and licenses. Map data © OpenStreetMap contributors (ODbL). Aerial imagery: USGS/USDA NAIP (public domain). Elevation and lidar: USGS 3DEP (public domain). Traffic volumes: TxDOT AADT counts (TxDOT Open Data). This is a fan project, not affiliated with SMU.

## Mobile layout verification (December 3, 2026)

`tools/mobile-smoke.mjs` exercises the mobile UI with Chrome touch emulation at
390×844, 375×667, 844×390 and 667×375. It checks unobstructed play, touch targets,
simultaneous joystick/camera gestures, movement cancellation, menu actions,
map/passport/chat access, compact challenge progress, paused timers and flight
controls. The development build passed 53 assertions; the standalone file passed
46 (without the development-only state inspection). No uncaught errors occurred.
Screenshots and JSON results are in `media/mobile-ui-2026-12-03/` locally.
Physical iPhone Safari, its on-screen keyboard and real notch/safe-area behavior
have not been device-tested.

With Vite running on port 5187 and an isolated Chrome debugging session on port
9287, run `node tools/mobile-smoke.mjs http://127.0.0.1:5187 /tmp/smu-mobile`.
