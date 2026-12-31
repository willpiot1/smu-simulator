# SMU Simulator

See the [six campus interiors guide](docs/campus-interiors.md) for entrance locations, room shortcuts and photo references.

See the [Blanton and Caruth interior guide](docs/blanton-caruth.md) for room shortcuts, sources and reconstructed layout notes.

A 3D open-world walk around Southern Methodist University's campus in Dallas,
built from real OpenStreetMap data with three.js.

## Run it

Double-click the generated `SMU Simulator.html` to play offline in a WebGL 2 browser. A fresh checkout needs `npm ci` and `npm run standalone` first. Live weather and the optional web font use the internet.

Start on the Main Quad facing Dallas Hall. Drag to look around, use WASD to explore, or set a destination with M. The gold line follows mapped footpaths and dotted sections connect you to the nearest path. Beyond the pedestrian network, follow the gold marker. Open **Activities** or press J to try Coffee Run.

### Blanton to the Hillcrest Foundation Amphitheater

Add a shortcut to the page address and choose **Free Roam**, or search the map.

| Shortcut | Starting view |
| --- | --- |
| `#blanton` | Laura Lee Blanton Building from the east plaza |
| `#blanton-fountain` | The reflecting basin looking east down SMU Boulevard |
| `#engineering-garden` | The garden between the engineering buildings and Blanton |
| `#amphitheater` | Hillcrest Foundation Amphitheater facing the lower arcade |

Walk up the middle flight to Blanton’s front doors. Turn back toward the fountain, take the path to the left and head northwest to the round garden. Follow the west side of the garden toward Caruth Hall. The upper walk connects the two wings. The stepped aisles lead down to the stage and the covered arcade.

The three clips show the exterior route. They show water in the basin with the jets off. The names “Blanton Fountain” and “Engineering Garden” are map labels for the simulator. Dimensions, the rear elevation and the lower arcade are estimates. The buildings stop at their doors.

### Cox, Caruth and the Executive Education Center

Use the map or add one of these fragments to the URL and choose **Free Roam**.

| URL fragment | Starting view |
| --- | --- |
| `#caruth` | The steps at Caruth Hall, facing the curved portico |
| `#fincher-east` | East terrace and the two arched entrances to Cox |
| `#centennial` | The open pavilion on R. Gerald Turner Centennial Quadrangle |
| `#collins` | The north patio of the James M. Collins Executive Education Center |

From Caruth, take the walk west toward the north–south brick lane, then head south to Fincher. The two arched entrances on the west side of the lane lead into the Global Study Room and the bistro. Use the steps or the ramps along the wall. Crossing the lane east of the bistro leads to the pavilion. Follow the south walk to the Collins patio and pass through the glass doors to reception.

Three campus videos show the outdoor approaches and a glimpse through the Collins vestibule. Dimensions, the connections into the existing Commons, and the reception layout are estimates. The model ends at reception. The video files are excluded from the game.

### Clements Hall to Cox

Search the map for any of these destinations, or add the fragment to the URL and choose **Free Roam**.

| URL fragment | Starting view |
| --- | --- |
| `#clements` | Clements Hall east steps |
| `#east-walk` | Hughes-Trigg Bridge looking toward the brick arcade |
| `#student-terrace` | Hughes-Trigg Terrace below the bridge |
| `#shaddock` | Shaddock Hall from the grove on the north side of Cox |

Facing the bridge from Clements, turn left along the railing and go down both flights to reach the café tables. Walk under the bridge to explore the other side. For Cox, return to the top and head south past the benches, cross the paved plaza and follow the curved path around the grove.

These outdoor spaces follow four campus videos. Distances, elevations and details beyond the camera views are estimates. The new stairs lead to exterior doors. The videos are not part of the download.

### Fondren Science Building

Choose **Free Roam** after adding a fragment to the game URL, or search for **Fondren Science** on the map.

| URL fragment | Starting view |
| --- | --- |
| `#fondren-science` | South entrance from the quad |
| `#science-lobby` | Twin stairs and study tables |
| `#science-153` | Back tier of the sunlit classroom |
| `#science-152` | Center aisle facing the teaching console, overhead lights on |

Take either side stair up to the terrace and walk under the arch. Turn right in the lobby for the east corridor. The doors to 153 and then 152 open as you approach. Continue past them and turn left for the stair down to the lower landing. The lobby stairs also lead to a shared upper landing.

The model follows four campus walkthrough videos. Dimensions, the parts of 152 that were dark and the unfilmed ends of corridors are estimates. The landings end at the limits of the reconstruction. The videos are not included in the game.

### Dallas Hall and the Main Quad

Append one of these fragments to the game URL and choose **Free Roam**. The map uses the same arrivals.

| URL fragment | Starting view |
| --- | --- |
| `#dallas-hall` | Looking up at the portico from the lawn |
| `#rotunda` | Inside Dallas Hall, facing the north passage |
| `#mccord` | McCord Auditorium on the third floor |
| `#dallas-ground` | Thomson Study Area below the rotunda |
| `#gallery` | Third floor overlooking the rotunda |
| `#fountain` | South edge of Commons Fountain |
| `#quad` | Main Quad facing Dallas Hall |
| `#flagpole` | Looking north across the flagpole plaza |
| `#boulevard` | Between the two oak rows on Bishop Boulevard |

Walk through the bronze doors at the top of the south steps. Look up from the bronze seal to see the gilded dome and stained-glass oculus. The first doorway on the left in the west wing leads to the Hyer Seminar Room. Continue west past the reading tables to the switchback stair on the right. Two flights take you to the iron gallery and two more to the upper gallery. The east corridor leads to the classrooms. Search the map for **Dallas Hall Rotunda**, **Dallas Hall Gallery** or **Dallas Hall Upper Gallery**.

The [Dallas Hall reference notes](docs/dallas-hall.md) link the archival plans and photographs to the model and identify which features are estimates. The west stair also descends to the lower ground floor. To use the elevator, go to the end of the east corridor and turn left. Walk in and select **G** for the study area, **1** for the rotunda, **2** for the gallery or **3** for McCord. Tap the buttons, use keys 0–3 or press D-pad left, up, down or right respectively.

In Settings, Game Day brings tents and the band to the median. Celebration of Lights puts the holiday tree on the lawn. Both areas stay open when the events are off.

The campus photograph in `src/assets/campus-aerial.webp` shows the north gable, the roof and the wing colonnades. NAIP imagery, survey footprints and elevation data informed the lawns, walkways, flagpole and canopy. The entrance details, fixtures and individual trees are estimates. The aerial surveys can predate changes on campus.

### Neighborhood walks

Append `#rankin` to the game URL and choose **Free Roam** to start on Rankin Avenue west of Snider Plaza. Head west along the north side of the street or turn east toward the plaza. The houses are exterior models with walkable paths and porches.

The game uses OpenStreetMap building outlines, street names and tagged entrances, USGS lidar elevations and USDA/USGS NAIP imagery. `tools/build_homes.py` estimates which wall faces a street and looks for paving in the aerials. It skips tiny footprints and approaches crossing another building. The current data includes 2,336 frontages on 55 named streets. Façade materials, porch styles, planting and precise entry positions are interpretations. The image and elevation surveys can predate renovations.

Run the frontage bake after the imagery and lidar stages if rebuilding the map. The frontage and roof tables use building order from `world.json`. The web and standalone builds triangulate the residential roofs once and check lossless coordinate recovery. Nearby porch details stream in blocks and are released as you move away.

### Snider Plaza and Hillcrest Avenue

Use **Free Roam** with `#snider` at the end of the game URL to arrive outside Kuby’s on the Daniel Avenue end of Snider Plaza. Turn right to follow the shops north. Use `#hillcrest` for Bubba’s, then turn left to walk south toward Mustang Donuts. For the best direct sunlight, choose **Morning** for the west side of Snider Plaza and Hillcrest, or **Afternoon** for the east side of the plaza. The signs and displays light up after dark.

The map searches names and street numbers. Try **Burger House**, **Pierce Hardware**, **White Rock Coffee**, **Sweet Paris** or **New York Sub**. Travel places you on the sidewalk facing the storefront. These are exterior models. Window displays simulate a room behind the glass.

The district covers 103 modeled frontage sections with 51 named destinations. This is an interpretation of the available map snapshot. The inventory is not a verified current directory. The project’s OSM extract supplies business pins, streets, addresses and building outlines. The NAIP tiles show the parking strips, gaps, setbacks and roof edges. Existing USGS lidar heights inform the roofline. Burger House has a pin but no separate footprint, so its shell fills the gap between the neighboring buildings. Divisions within large buildings, the lettering, colors, canopies and individual elevations are estimates. Street photographs were unavailable for this pass.

### iPhone

Campus Passport quietly saves stamps on mobile. Open **Menu → Campus Passport** to review them or set a waypoint.

To upload to an existing website, extract the web ZIP and put its contents together in a dedicated folder such as `smu/`. Keep `index.html`, `phone-worker.js` and `assets/` at the same level. Open that folder's HTTPS address in Safari. A static file host is sufficient. Serve the actual files, including JavaScript and binary assets, without redirecting requests to the main site's home page. The game caches only its own URLs within the folder.

Open the hosted HTTPS game in Safari. You can tap **Free Roam** on the opening photo to go straight to the Quad as soon as the world is ready. Wait for the title menu and choose **Play** to customize your character first. To keep a shortcut, use Safari’s **Share → Add to Home Screen**.

The web build caches the game and phone textures after the first online launch. Allow the download to finish before going offline. A new release, cleared browser data or storage eviction can require a fresh download. Live weather still needs a connection. Opening an HTML file in the iOS Files preview doesn't provide this caching.

For a production preview run `npm run build`, then `npm run play`. The server listens on port 3000 by default and reads the compiled game once at startup. Restart it after a rebuild. It serves Brotli or gzip to compatible browsers and marks versioned assets as immutable. The offline cache requires HTTPS or localhost.

**For development:**

```bash
npm ci
npm run dev
```

Then open http://localhost:5173 (or the port Vite prints).

After changing code, run `npm run standalone` to regenerate `SMU Simulator.html`. `npm run build` produces a static site in `dist/` that you can host anywhere (Netlify, Vercel, GitHub Pages, Cloudflare Pages).

**PS4 controller** — Pair a DualShock 4 and press a button. Open **Options → PS4 controller** to adjust stick drift, invert vertical look or change L3 sprint behavior. See the [button guide](PS4-CONTROLLER-NOTES.md).

## Browser checks

Install Playwright Core locally or set `PLAYWRIGHT_CORE` to its module path. Set `CHROME` to your Chromium or Chrome executable.

- `npm run check:phone` builds the web release and checks touch launch, drawing resolution, thumbstick input and an offline reload using a Chromium mobile viewport. Physical iOS testing is still needed for Safari memory limits, thermal behavior and GPU performance.
- `node tools/check_east_views.mjs` compares Blanton and Caruth mobile views with full geometry and checks consecutive frames for flicker. Set `CHECK_SHOTS` for high-resolution frames.
- `node tools/check_parts.mjs` compares the optimized surface batches with the original triangles, including 32-bit meshes and texture seams.
- `node tools/check_water.mjs` checks mobile reflection reuse, camera changes, distance cutoffs and restoration after an interrupted render.
- `node tools/check_visibility.mjs` checks that mobile geometry packing preserves seams and that camera turns and shadow changes retain every visible triangle. This test runs without a browser.
- `npm run check:gait` measures foot placement for both character rigs through walk, jog and sprint cycles.
- `npm run check:rotunda` compares the phone and full interior geometry pixel by pixel in 20 views.
- `npm run check:roam` walks the Dallas Hall rooms and both gallery circuits, visits McCord and the lower floor via elevator and stairs, enters campus, visits the four stops in order using the movement and collision code, then checks the record, restart and cancellation. It checks the storefront map arrivals, pedestrian circuits and visibility back at Dallas Hall. It also checks the centre path between the Dallas Hall planting beds and walks from the Dedman Center map arrival up the steps, into the covered entrance and around to the pool. It checks both ramp lanes, the bike aisle and three student walking routes. The Cox walk tests map search, the central and side stairs, handrail collisions, the step-free approaches, the arcades, the columned porches and student routes on the terrace, around the oval lawn and up to the Crow entrance. It also checks direct travel to Miller Courtyard and Cox Family Commons, both overlook balconies, the side stairs, the upper rooms and the bistro. It walks both flights to the lower level, checks the aisles and floor heights in all six rooms, returns to the Commons and checks the map arrivals and campus visibility on exit.
- `npm run check:controller` uses a virtual DualShock 4 and checks menus, rides, travel to the Commons and Leadership Hall, climbing and descending the stairs, contextual actions and layouts at desktop and phone sizes.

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
- **East campus** — Find Caruth Hall on the map to approach the Lyle sign, curved portico and cupola. The Hillcrest Foundation Amphitheater destination faces the rear arcade and the seating tiers. On the Simmons lawn, look for Harold Clark Simmons Hall’s fanlights and rounded glazed ends, and the curved gable of Annette Caldwell Simmons Hall across the green. These are exterior models with walkable approaches.
- **Doors and entrance steps**:
  - About 125 doors, placed from OSM entrance points, from footpaths that end at a wall, and a main door on every larger campus hall.
  - Stone steps run from each door down to the real ground level, with landings and cheek walls on the Georgian halls.
  - Search **Cox** and choose **David B. Miller Business Quadrangle**. The travel point faces the Edwin L. Cox School of Business sign. Walk around either end to reach the steps, or take the sloped approaches into the arcades. For the daytime view of the Maguire arches, walk right along the front lawn and look back toward the chimneys at Noon in Summer. Walk through the central glass doors to enter Fincher. The other halls remain closed. For the evening view, choose Sunset, Clear and Summer.
  - Search **Miller Courtyard** and choose **Katy and Kyle Miller Courtyard** to arrive inside the quadrangle. Choose **Morning**, **Haze** and **Summer** for the soft light in the courtyard photo. Follow the path to the right around the oval lawn to reach Trammell Crow, or cross the grass through the gaps in the flower beds and look through the five glass bays at Fincher. The glass simulates reflections of the trees across the lawn.
  - For a direct start inside Fincher, add `#cox` to the game URL (for example, `/games/smu/#cox`) and choose **Free Roam**. From elsewhere, search **Cox Family Commons**. Choose **Afternoon** and **Clear** to see the window light cross the tables. Explore on foot inside. Vehicles and flight are available again outside.
  - From the glass entrance, turn right for the bistro or left for the **Cox Global Study Room**, with its flags and gold wall map. Walk straight ahead up the curved stair enclosure to the overlook. At the top, go left through the end doors to the **Cox Lounge** and **Cox Boardroom**, or right to the **Cox Event Hall**. Each room is searchable on the map.
  - Continue past the study room on the ground floor and follow the **Classrooms** sign down two flights. **B03** (Strategy Seminar) is ahead. To the left are **B02** (Leadership Hall) and **B01** (Case Classroom). Across the corridor are **B06** (Reading Gallery), **B05** (Auditorium) and **B04** (Trading Lab). Search **Cox Lower Level** or a room code for direct travel. The minimap switches to the floor plan underground. Select a room on the map to mark its entrance.
  - The supplied Cox film shows the Commons and stairs around 03:08–03:40 and the lounge, event space, boardroom, lab and auditorium around 05:54–06:09. Cuts between shots leave the room connections, dimensions and levels uncertain. The simulator uses estimated layouts, in-game room codes and original display artwork. The website build does not include the film.
  - Search **Dedman Center** on the map to visit the recreation center. The exterior includes the dome, a covered entrance, twin stairways, a curving ramp and the outdoor pool terrace. Students follow the brick promenade up both flights of stairs. Choose Afternoon, Clear and Summer for the lighting in the approach view. The doors are closed. The pool and parked bikes are decorative. You can ride your own bike.
  - Dallas Hall, Fondren, McFarlin and Perkins have porticoes on raised podiums with broad flights of steps, and OSM-mapped outdoor staircases are built as real steps.
  - You can walk up all of them.
- **Trees** use aerial canopy measurements. Road and walkway checks move trunks onto the verge where possible. Projected crown size controls the transition from geometry to pre-rendered tree views.
- **Water** on Medium and High reflects a live mirrored view of the closest visible pool within 54 m. The reflection fades to environment lighting with distance. On phones, Low reprojects a small mirrored view within 24 m, refreshing with camera motion. Desktop Low and phone recovery mode use environment lighting.
- **Real roofs**:
  - Each roof's color is sampled from the photo.
  - Bright membrane roofs stay flat; everything else gets a true hip roof built from the straight skeleton of its footprint, so L, U and odd shapes work.
  - Georgian campus buildings get slate dormers.
- **Collegiate Georgian facades**:
  - Procedural red brick with normal and roughness maps
  - White 6-over-6 sash windows with stone lintels and sills
  - A limestone base course and a projecting white cornice
  - Windows that light up at night
- **Graphics**: physically based materials, sky-driven environment lighting, procedural sunlit clouds, 3D grass around you, light glowing through leaves, ambient occlusion, bloom, a filmic grade, and tree levels of detail. Pick High, Medium or Low in Settings.
- **Hand-built landmarks**, modeled against Google Earth reference views:
  - Dallas Hall's green copper dome and columned portico
  - Columned porticoes on Fondren Library, McFarlin Auditorium and Perkins Chapel
  - The Bush Center's Freedom Hall lantern
  - Perkins Chapel's steeple, plus cupolas on Fondren and McFarlin
  - Moody Coliseum's dome
  - A walkable Gerald J. Ford Stadium bowl with a lined field
  - Washburne Soccer and Track Stadium: the 8-lane Morrison-Bell track and soccer pitch, traced from aerial imagery, with the brick-podium grandstand you can climb, press box, scoreboard, windscreen and floodlights that come on at night
  - The Main Quad flagpole flying the US and Texas flags
  - Tailgate tents on the Boulevard during Game Day
  - The downtown Dallas skyline on the horizon, with Reunion Tower and the green-outlined Bank of America Plaza at night
- **Light and weather** follow a Dallas sun path. New players start on a summer morning with live weather when available. Choose Live in the time and season menus to follow Dallas time and date. At night windows light up and lamps glow. The optional Celebration of Lights starts off. You can enable it in Settings.
- **Students** walk the real footpath network, stop to talk and sit on benches and lawns. There are 145 regulars on desktop and a smaller crowd on phones. Turn on name labels in Settings.
- **Mini-games**
  - **Coffee Run** (J) starts a timed pickup on the Main Quad and three deliveries near Fondren Library, Hughes-Trigg Student Center and the Boulevard. Only the active challenge adds a marker. Both maps show your next stop. Your best time is saved on this device.
  - **Tag** (T near a student): 45 seconds, and whoever is "it" at the end loses.
  - **Hilltop Tour speedrun** (H): reach 8 landmarks in any order. Your best time is saved.
  - **Find Peruna** (P): the mascot pony got loose. Follow the minimap hints and catch him.
- **Start flow**: Play → Character (name, suit, shirt, pants, skin, hair, hairstyle, hat including a cowboy hat, backpack, or Shuffle) → World (time of day, weather and season, previewed live behind the panel) → Enter campus. Returning players can Resume Free Roam, and the pause menu reopens the same two steps.
- **Times of day**: Dawn, Morning, Noon, Afternoon, Golden hour, Sunset, Dusk and Night use the Dallas sun path for the selected season. Live time uses the current date.
- **Seasons**: Live (by the month in Dallas), Spring, Summer, Autumn or Winter tint the campus trees. Each fixed season also supplies a representative date for preset lighting.
- **Campus map (M)**: a full-screen, north-up map with every building, street and landmark labelled. Drag to pan, scroll or pinch to zoom, and search places by name. Pick a place to see how far it is, set a waypoint (a gold beam you can see across campus, also on the minimap), or travel straight there.
- **Area titles**: the name of each landmark, quad and major hall fades in across the screen as you arrive.
- **Travel bar (1–4)**: walk, bike, e-scooter or helicopter, with live speed. Tap it on phones.
- **Touch controls** on phones.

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
| J / L | Coffee Run / Campus Passport |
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
- `tools/packed_assets.mjs` precompresses the map and models for static web hosts. The build compares both decoded mesh packs to their source bytes. Development keeps using the source files. The face atlas in `src/assets/people/portraits.webp` uses lossless WebP.
- `src/lite.js` packs geometry for phones and tablets. A short-lived worker indexes road meshes while the campus buildings load. Devices without workers use the same algorithm on the main thread.
- `src/visibility.js` narrows mobile draw lists to visible patches of terrain, buildings and road geometry. The cached sun pass keeps the full landmark index. Live shadows and higher quality modes restore the complete batches.
- `src/campusSun.js` caches directional shade on mobile using nearby architecture, street furniture and the tree atlas. The map refreshes as the view moves across campus or the sun or season changes. Moving people and vehicles use separate contact shade.
- `src/storefronts.js` records the position, tenant and details of each retail bay in local meters. The front position uses the outward direction and a fixed facade coordinate. The remaining coordinates are the start and successive ends of the bays along that row. `src/plaza.js` joins these to surveyed roofs and handles collision, pavement, furniture and visibility. `src/shopWindows.js` draws two shared atlases at runtime and projects the rooms behind the windows.
- `src/rotunda.js` handles the doors, walking surfaces and camera inside Dallas Hall. The interior meshes, furniture and lighting in `rotundaInterior.js`, `rotundaRooms.js` and `rotundaFinish.js` are built on approach.
- `src/hilltop.js` builds the Dallas Hall wing colonnades, south stair details, Quad tree rows and flagpole islands.
- `src/buildings.js`: facade textures, walls, cornices, hip roofs and dormers, the aerial-photo ground.
- `src/post.js`: ambient occlusion, bloom, tone mapping, final colour grade.
- `src/grass.js`: instanced blades of turf that follow the camera.
- `src/landmarks.js`: the hand-modeled SMU landmarks, trees, lamps, and tour checkpoints.
- `src/washburne.js`: Washburne Soccer and Track Stadium (track and pitch surface shader, grandstand, lights).
- `src/directions.js` computes and draws footpath routes.
- `src/lowerLevel.js` defines the Cox teaching floor, flight heights and classroom locations. `src/lectureWing.js` and `src/southWing.js` place the walls, desks, seating and navigation colliders on either side of the concourse. `src/lectureLight.js` shades the interior using a 3D occupancy texture and fixed lighting.
- `src/portrait.js` aligns a texture atlas of six generated fictional adult faces with the animated MakeHuman heads. The rig retains the original skin material at the temples, ears and neck. `src/animation.js` handles blinks and study gestures.
- `src/commons.js` builds the Fincher atrium, stair and overlook within the same scene as the courtyard. The floor height under the end balconies depends on the walker's elevation. `src/commonsFinish.js` estimates occlusion from the density of nearby geometry and projects sunlight through the divided windows. `src/commonsFurniture.js` builds the study tables and seating. `src/overlook.js` builds the reception lounge, boardroom and banquet hall. The room connections and displays are artistic approximations, including fictional event listings.
- `src/cox.js`, `src/coxCourt.js`, `src/millerGarden.js` and `src/coxFinish.js` build the 2024 business quadrangle, its paths and its lighting. The three mapped halls locate the complex. Architectural proportions and landscaping are estimates based on the supplied Cox photographs. The fixed sign artwork in `src/data/cox-sign.json` was set in Liberation Serif (SIL Open Font License) and extruded for the bronze lettering.
- `src/dedman.js` and `src/forecourt.js` build the recreation center, pool terrace, cycling facilities and pedestrian routes. The details and the distant buildings in `src/eastSkyline.js` are visual estimates from two supplied campus photos.
- `src/grounding.js` adds static ambient shade and contact shadows.
- `src/sky.js`: sun position, sky shader, clouds, rain, weather, skyline.
- `src/characters.js` builds bikes and Peruna and exports the student models from `src/people.js`.
- `src/animation.js` handles character poses, distance-based strides and ground contact.
- `src/water.js` and `src/reflections.js` handle the pool surface, fountain jets and reflected camera.
- `src/player.js`: input, movement, collision, camera.
- `src/npcs.js`: wandering students and their dialogue.
- `tools/build_traffic.py`, `src/traffic.js`: the road graph with TxDOT volumes, and the car simulation, traffic signals and stop signs.
- `src/games.js`: Tag, Hilltop Tour, Find Peruna.
- `src/ui.js`: HUD, minimap, area titles, travel bar, chat, speech bubbles, customizer.
- `src/places.js`, `src/bigmap.js`: the searchable place index, fast-travel spots and the full-screen map.

See `NOTICE.md` for all data sources and licenses. Map data © OpenStreetMap contributors (ODbL). Aerial imagery: USGS/USDA NAIP (public domain). Elevation and lidar: USGS 3DEP (public domain). Traffic volumes: TxDOT AADT counts (TxDOT Open Data). This is a fan project, not affiliated with SMU.
