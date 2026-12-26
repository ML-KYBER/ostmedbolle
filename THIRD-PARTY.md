# Parts by others

Everything here is served from our own domain. The full licence texts lie beside the files.

## Code

| Part                                                               | Version             | Licence                  | Where                                         |
| ------------------------------------------------------------------ | ------------------- | ------------------------ | --------------------------------------------- |
| [three.js](https://threejs.org)                                    | r160                | MIT                      | `site/assets/three/`                          |
| [MapLibre GL JS](https://maplibre.org)                             | 6.20                | BSD-3-Clause             | `site/kort/lib/`, `studio/public/assets/map/` |
| [Protomaps basemaps](https://github.com/protomaps/basemaps)        | 5.7.2               | BSD-3-Clause, design CC0 | the layers behind `site/kort/stil.js`         |
| [PMTiles](https://github.com/protomaps/PMTiles)                    |                     | BSD-3-Clause             | the tile id functions in `tools/map/pmt.py`   |
| [noble curves, hashes, post-quantum](https://paulmillr.com/noble/) | 2.4.0, 2.4.0, 0.7.1 | MIT                      | `studio/public/assets/vendor/noble/`          |

In three.js and MapLibre only the import paths are changed, so they load from our own files.

## Fonts

| Font         | Licence                   | Where                      |
| ------------ | ------------------------- | -------------------------- |
| Caveat Brush | SIL Open Font License 1.1 | `site/assets/`, map glyphs |
| DM Sans      | SIL Open Font License 1.1 | `site/assets/`             |
| Noto Sans    | SIL Open Font License 1.1 | map glyphs                 |

## Data

| Data                                                                | From                                                                      | Licence                                          |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------ |
| Streets, water, buildings, bakeries, stations, opening hours, paths | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)   | ODbL 1.0                                         |
| Land cover on the smallest zooms                                    | © ESA WorldCover project 2020, contains modified Copernicus Sentinel data | CC BY 4.0                                        |
| Land polygons in the basemap                                        | Natural Earth, OSMCoastline                                               | Public domain, ODbL 1.0                          |
| Heights of the houses in Copenhagen                                 | Soldata 3D København, Københavns Kommune                                  | CC BY 4.0                                        |
| Heights of the houses in Frederiksberg                              | 3D bymodel, Frederiksberg Kommune                                         | CC BY 4.0                                        |
| Consumer prices, population                                         | Danmarks Statistik, tables PRIS01, PRIS111 and FOLK1A                     | CC BY 4.0                                        |
| Address and trade of the bakeries that have not been reviewed       | Fødevarestyrelsen, [smileydata](https://www.findsmiley.dk)                | Terms for the reuse of public data, source named |
| Reviews, grades, logo                                               | Bolle med Ost                                                             | Used with the assignment, all rights theirs      |

What was changed in each of them is written in [site/kort/kilder.txt](site/kort/kilder.txt), which the map links to.

Files made from OpenStreetMap data, among them `flere.js`, `kandidater.js`, `stationer.js`, `gang.bin` and the tile archives, are available under the ODbL as well.

## Not in the repository

A short video and a 3D figure that come from elsewhere are left out. The code runs without them.
