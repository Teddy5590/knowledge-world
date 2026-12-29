# How the campus pictures were made

The three campuses are 3D models rendered in Blender, not photographs and not copies of the university's map.

| Step | File |
| --- | --- |
| Download building outlines, roads, fields, courts and water | `pull.py` |
| Download the height of the land and the mountains | `dem.py` |
| Paint the ground | `ground.py` |
| Walls, windows and roofs | `solid.py` |
| Each campus: floors, wall style and special buildings | `campus_main.py`, `campus_jieren.py`, `campus_jianguo.py` |
| Trees, light and camera | `scene.py` |
| Mist, clouds and colour | `develop.py` |
| Save the pictures and positions for the game | `export.py` |

`build.sh` runs all of it. To change a building, edit its line in the campus file: the numbers are floors and metres per floor.

## What is real and what is estimated

- Real: position, outline and direction of the buildings, roads, sports fields and rivers, and the shape of the mountains.
- Estimated from public photos: number of floors, windows, roofs, wall colours.
- Invented: single trees, cars, clouds, planting in the herb garden. The far backdrop is tilted down slightly on the Main and Jieren pictures, so that the mountains fit in the frame.

## Sources

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License, downloaded through [Overture Maps](https://overturemaps.org) release 2026-12-16.0. Keep the "© OpenStreetMap contributors" credit visible on the map.
- Land heights: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS.
