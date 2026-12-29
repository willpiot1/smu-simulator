# Blanton and Caruth · interior field notes

## Walking the model

Select Free Roam. Walk straight through the center of a signed exterior door, or use the map search to travel inside. On the local minimap, mint circles mark exits and gold stripes mark stairs. Each stair rises from the formal entrance side toward the opposite side of the building. Walk around the stairwell on the landing to continue up. The exits work in both directions.

| Building | Game level | Look for |
| --- | --- | --- |
| Blanton | G | Student entrance to the west, north and south end doors, enrollment and orientation rooms |
| Blanton | 1 | Boulevard portico, oval lobby, Mane Desk, 108, 110, 112 |
| Blanton | 2 | Gallery overlooking the lobby, international programs, SMU Abroad and Taos |
| Blanton | 3 | Advising, seminar and study suites |
| Caruth | 1 | Hillcrest arcade, brick lounge, Deason Innovation Gym, Vester Hughes Auditorium |
| Caruth | 2 | Main portico and amphitheater terrace, advising, engineering classrooms |
| Caruth | 3 | Operations research, systems lab, project rooms |
| Caruth | 4 | Computer science, computing lab, graduate study space |

For a specific starting point, append one of these fragments to the game address before choosing Free Roam.

- Blanton supports `#blanton-lobby`, `#blanton-overlook` and `#blanton-110`.
- Caruth supports `#caruth-lobby`, `#caruth-lounge`, `#dig` and `#vester-hughes`.

## Evidence and limits

I found interior photographs, campus maps, an official room configuration sheet, descriptions and directories. I couldn't verify complete architectural floor plans for either building. The simulator maps show playable geometry. They should not be used to navigate the actual buildings. The floor count, allocation of open space, room order, partitions, stair locations, finishes outside the photographed spaces and visitor routes are interpretations. All modeled rooms have walk-in access. The simulation omits individual private offices, building services and elevators. The tools, computers, screens and partitions are scenery.

### Blanton

- [OMNIPLAN project and photos](https://www.omniplan.com/work/projects/smu-blanton.html) show the foyer, dark cabinets and lounge chairs, the gallery's spindles and posts, the rug, table, pendant and plaster arches. The architect describes a formal east entrance, a second entrance on the west and 60,000 square feet.
- [Math Walks](https://mathwalks.org/2017/06/01/blanton-student-services-building-interior/) describes the tile grid, elliptical opening between floors one and two and recurring arch motif. I estimated the radii from the photographs.
- [SMU Enrollment Services](https://www.smu.edu/enrollment-services/about) lists the departments. The [official meeting room sheet](https://www.smu.edu/-/media/site/enrollmentservices/blanton/blanton-room-reservations-april-2026.pdf) establishes the adjoining 108, 110 and 112 rooms, their movable partitions, classroom setup and capacity of 42 each.
- [Registrar](https://www.smu.edu/enrollment-services/registrar) and [Student Financial Services](https://www.smu.edu/admission/financial-aid-resources/contact-us) identify suite 101 and first-floor service. [SMU Abroad](https://www.smu.edu/abroad/contact-us) and [SMU Taos](https://www.smu.edu/taos/contact-us) identify suite 216.

### Caruth

- [SMU's dedication account](https://www.smu.edu/news/archives/2010/caruth-dedication-14april2010) identifies the first-floor lounge, reused brick and limestone doorway, outreach, project lab and distance education classrooms. [Facilities](https://www.smu.edu/businessfinance/facilities/about-us/awardsandrecognition/leedcertifications/caruthhall) gives a 65,400 square foot building. [SMU EMIS photographs](https://www.flickr.com/photos/smu-emis/albums/72157624014052890/) show the portico and amphitheater relationship.
- [The DIG](https://www.thedig.org/) identifies room 106 and shows the worktables, glazed partitions and tool library. Its [equipment photos and inventory](https://www.thedig.org/tools-and-resources) informed the printer banks, electronics benches, sewing station and storage. [The Daily Campus](https://smudailycampus.com/1069363/news/the-dig-a-gym-for-the-mind/) locates it on the basement level.
- [SMU course directions](https://s2.smu.edu/~barr/pom/html/caruth_hall.html) and [the SMU visitor map](https://s2.smu.edu/~mitch/ftp_dir/pubs/SMU-IEEE-Map.pdf) identify Vester Hughes Auditorium as room 147. The seating, projection wall and lectern are inferred.
- [Lyle advising](https://www.smu.edu/lyle/undergraduate/advising/about-us/contact-us) gives suite 253. The [Lyle directory](https://www.smu.edu/lyle/about-lyle/contact) gives 337 for operations research and 445 for computer science.

## Design choices and alternatives

| Decision | Chosen approach and reason | Other options considered |
| --- | --- | --- |
| Extent | Four playable levels per building, aligned to exterior openings, terrain and room numbering. They provide circulation between all modeled spaces. | Limit access to photographed rooms, or fill each floor with individual speculative offices. |
| Floor layout | A cross-shaped Blanton and two angled Caruth wings follow the existing shells. Short corridors and generous aisle clearances suit touch control. | Rectangular layouts or longer, narrower office corridors. |
| Blanton lobby | Cream millwork, recessed cherry cabinets and dark lounge chairs frame a view through to the doors. A paneled wall conceals the stair from this angle. | Exposed stair and freestanding cabinets in the first draft, or an entirely open atrium. |
| Overlook | A real opening, white spindles, walnut table, burgundy upholstery, patterned rug edge and three-bowl pendant follow the architect's views. | A closed floor or a simplified round opening and single lamp. |
| Blanton classrooms | Three separate 42-seat rooms with six rows of seven and a central aisle. Partition seams retain the option implied by the real space. | One combined event hall, circular banquet tables or fewer seats. |
| Caruth | Warm brick and limestone in the lounge, blue and maple workshop storage and an oak presentation wall in 147 make the wings recognizable. | A single finish palette or generic science classrooms. |
| Movement | Walk-through thresholds, one continuous stair route between levels and map shortcuts. This keeps movement on the existing controls. | Button prompts, floor menus, multiple stair towers or a simulated lift. |
| Navigation | The minimap shows each playable floor, stair stripes and exit dots. Room signs keep names in the environment. | Permanent floating labels, a separate map panel or only the exterior map. |
| Lighting | Fixed window light, warm fixture falloff, a local shadow texture and moving foot shadows. These keep shading stable when the camera turns. | Live shadow-casting fixtures, dynamic exterior views or flat ambient lighting. |
| Occupancy | A small reusable set of students sits in chairs with reading and typing poses. This leaves aisles clear. | Empty rooms or crowded roaming groups. |
| Phone performance | Generate levels near entrances, share batches of furniture, hide the exterior indoors and skip obscured wings. No photo downloads or new controls are needed. | Load both interiors at boot, stream photographic textures, or reduce render resolution. |

## Interior rendering and comparison

The lobby opening, inlaid floor, seating group, showcase glazing and upper gallery furniture follow the OMNIPLAN photos linked above. The DIG benches illustrate printing, textiles, electronics and structures. Their exact arrangement is an interpretation. The engineering displays, slides, office contents and noticeboards are original scenery. The windows reuse the simulator’s Dallas Hall panorama as a daylight backdrop and do not show the actual exterior at each window.

Each visited floor stores footprints, fixture falloff and daylight in the channels of a mipmapped plan. The shader samples that plan for local shadows and soft highlights. Filtered grain and the projected reflection of the gallery planter avoid an extra scene render. On touch devices the renderer packs colors into half floats and trims the visible geometry using the camera, staircase and oval opening. None of these tests change room collision bounds.

Run `node tools/check_east_views.mjs` to compare twelve fixed camera views with mobile geometry trimming enabled and disabled. Set `CHECK_SHOTS` to a directory to save double-resolution frames. These deterministic views isolate the architecture from characters and HUD elements. Use `npm run check:roam` for walking and room reachability, and `CHECK_PATH=./#blanton-lobby npm run check:phone` for the interactive touch and offline smoke test.
