# Inside Dallas Hall

From the Main Quad climb the south steps and enter between the bronze doors. At the seal, drag the camera up to see the blue glass at the centre of the dome. Turn left from the entrance axis for the west wing. The first door on the left leads into the Hyer Seminar Room. The switchback stair is near the far end of the corridor on the right. The first two flights reach the iron gallery, and two more reach the upper balustrade.

## Evidence and interpretation

The reconstruction combines the original building layout with later features visible in SMU photographs. The public drawings predate the renovation of the wings. They do not establish the current partitions or dimensions. The simulation fits the drawings to its existing campus footprint. It is intended for exploration and is unsuitable for navigation in the real building.

| SMU reference | What informed the model |
| --- | --- |
| Shepley, Rutan and Coolidge, [first floor, April 27, 1912](https://digitalcollections.smu.edu/digital/collection/bim/id/712), [second floor](https://digitalcollections.smu.edu/digital/collection/bim/id/715), [third floor](https://digitalcollections.smu.edu/digital/collection/bim/id/716) and [ground floor](https://digitalcollections.smu.edu/digital/collection/bim/id/714) | The entrance axis, central opening, north passage, rooms on either side of the east and west corridors and location of the west stair. The first floor is the portico level. The separate ground floor is outside the playable area. |
| [Longitudinal section](https://digitalcollections.smu.edu/digital/collection/bim/id/711) | Relative heights of the galleries, upper drum and dome. |
| [A crowded Dallas Hall](https://digitalcollections.smu.edu/digital/collection/bim/id/205) and [interior stairs](https://digitalcollections.smu.edu/digital/collection/bim/id/212) | Paired pilasters, clock, looped ironwork, pale upper balusters and the stair landing. The clock is a historical detail. |
| [Rotunda looking up](https://www.smu.edu/-/media/images/news/dallas-hall-historic-photos/dallas-hall-rotunda-looking-up-01.jpg) and [stained glass](https://www.smu.edu/-/media/images/news/dallas-hall-historic-photos/dallas-hall-rotunda-stained-glass.jpg) | Radial panels, gold ornament, illuminated inner ring and blue leaded oculus. |
| [Rotunda Passage photograph](https://www.smu.edu/-/media/images/news/2017/spring/spring-rotunda-passage.jpg) | Divided transom, pale walls, bench recesses and octagonal bronze inset in the marble floor. |
| [SMU’s centennial account of Dallas Hall](https://www.smu.edu/news/archives/2012/dallas-hall-birthday-29nov2012) | The 1970–71 changes, addition of the seal, gilding, restored glass and location of the Robert S. Hyer Seminar Room with its original oval oak table. |

The north passage ends at glazing in the simulator. The upper rooms, McCord Auditorium, elevator and lower ground floor remain inaccessible. Room uses, furniture layouts, window views, wall colours and light levels are estimates. The reading areas and classroom illustrate campus life. The public reference photos and scans are not packaged as textures. The seal, leadwork and plaster motifs are redrawn in code.

## Performance and verification

The camera can look straight up without crossing the floor. On touch devices with the default graphics settings, the renderer keeps short runs of triangle indices that intersect the view. The visible geometry, textures and drawing resolution stay the same. The interior is built on approach. When the building blocks the view out, the campus, distant skyline, sky shader and parked scooters stop drawing. The divided windows show four pre-rendered campus views adjusted for time of day.

- Run `npm run check:rotunda` to compare the compact and full interior draws at 585 × 1266 pixels. It checks consecutive poses, stairs, galleries, the seminar room and both wings.
- Run `npm run check:roam` to walk in from the portico, visit the rooms, circle both galleries via the stairs, return to the quad and verify the three map arrivals.
- Run `CHECK_PATH='./#rotunda' npm run check:phone` to exercise the production build, touch controls and offline restart in mobile Chromium emulation. Native Safari frame times, memory pressure and thermal behaviour require device testing.
