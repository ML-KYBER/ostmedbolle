# Parts by others

Everything here is served from our own domain. The full licence texts lie beside the files.

## Code

| Part                                                               | Version             | Licence                                                                   | Where                                         |
| ------------------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------- | --------------------------------------------- |
| [three.js](https://threejs.org)                                    | r160                | MIT                                                                       | `site/assets/three/`                          |
| [MapLibre GL JS](https://maplibre.org)                             | 6.20                | BSD-3-Clause                                                              | `site/kort/lib/`, `studio/public/assets/map/` |
| [Protomaps basemaps](https://github.com/protomaps/basemaps)        | 5.7.2               | BSD-3-Clause, design CC0                                                  | the layers behind `site/kort/stil.js`         |
| [PMTiles](https://github.com/protomaps/PMTiles)                    |                     | BSD-3-Clause                                                              | the tile id functions in `tools/map/pmt.py`   |
| [noble curves, hashes, post-quantum](https://paulmillr.com/noble/) | 2.4.0, 2.4.0, 0.7.1 | MIT                                                                       | `studio/public/assets/vendor/noble/`          |
| [GitHub's mark](https://github.com/logos)                          | Octicons 19.44.0    | A trademark of GitHub, used as its rules allow: to link to the repository | the link in `site/index.html`                 |

In three.js and MapLibre only the import paths are changed, so they load from our own files.

## Fonts

| Font         | Licence                   | Where                      |
| ------------ | ------------------------- | -------------------------- |
| Caveat Brush | SIL Open Font License 1.1 | `site/assets/`, map glyphs |
| DM Sans      | SIL Open Font License 1.1 | `site/assets/`             |
| Noto Sans    | SIL Open Font License 1.1 | map glyphs                 |

## Data

| Data                                                                | From                                                                      | Licence                                                 |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| Streets, water, buildings, bakeries, stations, opening hours, paths | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)   | ODbL 1.0                                                |
| Land cover on the smallest zooms                                    | © ESA WorldCover project 2020, contains modified Copernicus Sentinel data | CC BY 4.0                                               |
| Land polygons in the basemap                                        | Natural Earth, OSMCoastline                                               | Public domain, ODbL 1.0                                 |
| Heights of the houses in Copenhagen                                 | Soldata 3D København, Københavns Kommune                                  | CC BY 4.0                                               |
| Heights of the houses in Frederiksberg                              | 3D bymodel, Frederiksberg Kommune                                         | CC BY 4.0                                               |
| Consumer prices                                                     | Danmarks Statistik, table PRIS01                                          | CC BY 4.0                                               |
| Address and trade of the bakeries that have not been reviewed       | Fødevarestyrelsen, [smileydata](https://www.findsmiley.dk)                | Terms for the reuse of public data, source named        |
| Reviews, grades, logo                                               | Bolle med Ost                                                             | Used with Bolle med Ost's permission, all rights theirs |

What was changed in each of them is written in [site/kort/kilder.txt](site/kort/kilder.txt), which the map links to.

Files made from OpenStreetMap data are available under the ODbL as well:

| File                                                                            | What in it comes from OpenStreetMap                                                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `site/kort/flere.js`, `studio/app/flere.json`, `tools/map/more-bakeries.json`   | the other bakeries, checked against the food authority's register                                                               |
| `site/kort/kandidater.js`, `tools/map/candidates-osm.json`                      | the cafés and bakeries of the vote                                                                                              |
| `site/api/flere.json`, `site/api/kandidater.json`                               | the short names of the two lists above                                                                                          |
| `site/kort/stationer.js`, `tools/map/stations.json`, `studio/app/stations.json` | the stations                                                                                                                    |
| `site/kort/gang.bin`                                                            | the paths to walk on                                                                                                            |
| `site/kort/tiles/`: `verden`, `region` and `detalje`                            | the map itself                                                                                                                  |
| `site/kort/steder.js`                                                           | opening hours, stations, web addresses, menu links and most positions. The reviews, grades and prices in it are Bolle med Ost's |
| `tools/map/places.json`                                                         | the positions marked `osm`, `nominatim` or `adresse` (an address found in OpenStreetMap)                                        |
| `tools/map/opening-hours.json`, `tools/map/web.json`                            | opening hours, web addresses and menu links                                                                                     |

## Not in the repository

A short video and a 3D figure that come from elsewhere are left out. The code runs without them.
