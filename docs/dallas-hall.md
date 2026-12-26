# Inside Dallas Hall

From the Main Quad climb the south steps and enter between the bronze doors. At the seal, drag the camera up to see the blue glass at the centre of the dome. Turn left from the entrance axis for the west wing. The first door on the left leads into the Hyer Seminar Room. The switchback stair is near the far end of the corridor on the right. The first two flights reach the iron gallery, and two more reach the upper balustrade.

## Four floors

From the seal, walk east to the far end of the corridor and turn left. Walk toward the elevator to call it. Step inside to bring up the floor buttons. On a phone, tap a floor. Walk forward after the doors reopen.

| Stop | Destination | Key | D-pad |
| --- | --- | --- | --- |
| G | Ground floor and Thomson Study Area | 0 | Left |
| 1 | Portico, rotunda and Hyer Seminar Room | 1 | Up |
| 2 | Second-floor gallery | 2 | Down |
| 3 | McCord Auditorium and upper gallery | 3 | Right |

The west stair also connects all four floors. At the portico level, the left flight descends and the right flight climbs. To enter McCord from the upper gallery, take the east passage. From the elevator on 3, walk around the edge of the stage to reach the center aisle. Search the map for **McCord Auditorium** or **Dallas Hall Ground Floor** to arrive directly.

## Evidence and interpretation

The reconstruction combines the original building layout with later features visible in SMU photographs. The public drawings predate the renovation of the wings. They do not establish the current partitions or dimensions. The simulation fits the drawings to its existing campus footprint. It is intended for exploration and is unsuitable for navigation in the real building.

| SMU reference | What informed the model |
| --- | --- |
| Shepley, Rutan and Coolidge, [first floor, April 27, 1912](https://digitalcollections.smu.edu/digital/collection/bim/id/712), [second floor](https://digitalcollections.smu.edu/digital/collection/bim/id/715), [third floor](https://digitalcollections.smu.edu/digital/collection/bim/id/716) and [ground floor](https://digitalcollections.smu.edu/digital/collection/bim/id/714) | The entrance axis, central opening, north passage, rooms on either side of the east and west corridors and location of the west stair. The first floor is the portico level. G is one floor below the portico. |
| [Longitudinal section](https://digitalcollections.smu.edu/digital/collection/bim/id/711) | Relative heights of the galleries, upper drum and dome. |
| [A crowded Dallas Hall](https://digitalcollections.smu.edu/digital/collection/bim/id/205) and [interior stairs](https://digitalcollections.smu.edu/digital/collection/bim/id/212) | Paired pilasters, looped ironwork, pale upper balusters and the stair landing. The modern entrance photo supplied for this project shows the gallery without its historical clock. |
| [Rotunda looking up](https://www.smu.edu/-/media/images/news/dallas-hall-historic-photos/dallas-hall-rotunda-looking-up-01.jpg) and [stained glass](https://www.smu.edu/-/media/images/news/dallas-hall-historic-photos/dallas-hall-rotunda-stained-glass.jpg) | Radial panels, gold ornament, illuminated inner ring and blue leaded oculus. |
| [Rotunda Passage photograph](https://www.smu.edu/-/media/images/news/2017/spring/spring-rotunda-passage.jpg) | Divided transom, pale walls, bench recesses and octagonal bronze inset in the marble floor. |
| [SMU’s centennial account of Dallas Hall](https://www.smu.edu/news/archives/2012/dallas-hall-birthday-29nov2012) | The 1970–71 changes, addition of the seal, gilding, restored glass and location of the Robert S. Hyer Seminar Room with its original oval oak table. |
| [SMU English lecture archive](https://www.smu.edu/dedman/academics/departments/english/about/lectures/archive) and the centennial account above | McCord is Dallas Hall 306. The third-floor chapel became the 196-seat Arden Playhouse. The elevator replaced part of the east stair. |
| [Roxane Gay lecture](https://smudailycampus.com/1063231/news/bestselling-author-roxane-gay-gives-insight-into-her-work/) and [Jerry Mitchell lecture](https://smudailycampus.com/1063084/news/an-investigative-reporter-exposes-injustice-for-more-than-three-decades/) in The Daily Campus | The shallow barrel ceiling, recessed fixtures, acoustic panels, three board bays, projection screen and lectern. |
| [2024 debate viewing](https://smudailycampus.com/1064948/news/vp-debate-drop-in-interest-nationally-and-at-smu/) and [2022 debate viewing](https://smudailycampus.com/1061208/news/abbott-orourke-face-off-in-2022-texas-governors-debate/) | Upholstery, window shades and casings, side lights and raised wood stage. |
| [SMU English facilities](https://www.smu.edu/dedman/academics/departments/english/undergraduate/ba-english#facilities) and [Thomson Study Area photograph](https://www.smu.edu/-/media/site/dedman/program-pages/department-of-english-thomson-study-area.jpg) | The faceted central column, radiating luminous fields, bookcases, light chairs at a long dark table, wood flooring and red seating. |
| [The Daily Campus, March 1, 1977](https://digitalcollections.smu.edu/digital/collection/stud/id/4193) | A notice places the English common room in the basement. Its current location and appearance are unconfirmed. |
| Entrance photograph supplied by the player | Warm stone, paired gold capitals, pale gallery railing, dark cap, open doors and cool north light reflected on the floor. |

The east-wing location of the auditorium follows the original plan. Its orientation, chair spacing, present capacity and aisle arrangement remain estimates. Fourteen rows of fourteen seats reproduce the historical count. The ground floor uses eight furnished rooms around the central study area. The assignment of rooms, exact stair dimensions, elevator landings, controls and finishes are interpretations. The north passage ends at glazing. Other upstairs offices remain closed. Reference photographs and scans are not packaged as textures.

## Performance and verification

The camera can look straight up without crossing the floor. On touch devices with the default graphics settings, the renderer keeps short runs of triangle indices that intersect the view. The visible geometry, textures and drawing resolution stay the same. The interior is built on approach. When the building blocks the view out, the campus, distant skyline, sky shader and parked scooters stop drawing. McCord and the ground floor are built separately on first approach. Chairs share one geometry and one instance buffer. The elevator hides other floors during travel. The divided windows show four pre-rendered campus views adjusted for time of day.

- Run `npm run check:rotunda` to compare the compact and full interior draws at 585 × 1266 pixels. It checks consecutive poses, stairs, galleries, the seminar room, both wings, the lower level and views in both directions in McCord.
- Run `npm run check:roam` to walk in from the portico, visit the rooms, circle both galleries via the stairs, ride the elevator to all four floors, walk between auditorium rows and onto the stage, return to the quad and verify five map arrivals.
- Run `CHECK_PATH='./#mccord' npm run check:phone` to exercise the production build, touch controls and offline restart in mobile Chromium emulation. Native Safari frame times, memory pressure and thermal behaviour require device testing.
