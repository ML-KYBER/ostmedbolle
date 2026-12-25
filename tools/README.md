# Tools

The builders that draw the pictures and write the data files. They are run from the root of the repository, and what they write is committed. Each one names a file or folder of its own, so a change shows in a diff.

## Drawings (`art/`)

`node tools/art/<name>.js`. Most take another place to write to as their first argument.

| Builder           | Writes under `site/`                                                   | Also reads                   |
| ----------------- | ---------------------------------------------------------------------- | ---------------------------- |
| `street.js`       | `assets/gade.svg`, the sprite of the street                            |                              |
| `house-fronts.js` | `assets/huse/`                                                         | the street sprite            |
| `house-intros.js` | `assets/js/doors/scenes/art/`                                          |                              |
| `quarter.js`      | `assets/kvarter.svg`                                                   |                              |
| `mountain.js`     | `assets/bjerg.svg`                                                     |                              |
| `barrier.js`      | `assets/sperre.svg`                                                    | the street sprite            |
| `heist.js`        | `assets/heist.svg`                                                     | the street sprite            |
| `kasino.js`       | `assets/kasino.svg`                                                    |                              |
| `covers.js`       | `assets/omslag-*.svg`                                                  |                              |
| `flugt.js`        | `assets/flugt.svg`, `assets/flugt-bag.svg`, `assets/js/flugt/atlas.js` |                              |
| `bakery.js`       | `bag/bageri.svg`                                                       | `site/bag/stage/set-plan.js` |
| `sea.js`          | `havet/art/`                                                           |                              |
| `tower.js`        | `taarnet/udsigt.svg`                                                   | the street sprite            |
| `tower-figure.js` | `taarnet/walker-figur.svg`, `taarnet/walker/walker-atlas.js`           |                              |

- `share-image.js` photographs the front page for sharing, into `previews/share-image/`. It needs Playwright and Pillow.
- `lettering.py` turns text into outlines in the site's lettering, for the builders that need it (fontTools).
- `dusk.py '#RRGGBB' ...` prints the evening colour of each colour given.
- `paths.js` holds the folders and `outlines.js` calls `lettering.py`.

## Map and prices (`map/`)

| Builder                                          | Reads                                                                                                                                   | Writes                                                                                     |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `build_places.py`                                | `source/bmo-reviews.csv`, `places.json`, `stations.json`, `web.json`, `opening-hours.json`, `peoples-choice.json`                       | `site/kort/steder.js`, `site/kort/stationer.js`, `site/api/steder.json`                    |
| `build_fallback.mjs`                             | the signed list of places the site publishes                                                                                            | `site/kort/steder.js`, `site/api/steder.json`                                              |
| `build_stations.py`                              | `places.json`, OpenStreetMap                                                                                                            | `stations.json`                                                                            |
| `build_web.py`                                   | `places.json`, OpenStreetMap                                                                                                            | `web.json`                                                                                 |
| `build_hours.py`                                 | `site/kort/steder.js`, OpenStreetMap                                                                                                    | `opening-hours.json`                                                                       |
| `build_candidates.py` (`--hent` fetches anew)    | `candidates-osm.json`, `places.json`, `site/api/steder.json`                                                                            | `site/kort/kandidater.js`, `site/api/kandidater.json`                                      |
| `build_more_bakeries.py` (`--hent` fetches anew) | `candidates-osm.json`, `more-bakeries-choices.json`, the places and candidates, the food authority's register, `.tmp/Copenhagen.osm.gz` | `more-bakeries.json`, `site/kort/flere.js`, `site/api/flere.json`, `studio/app/flere.json` |
| `build_walk.py` (`--fetch` downloads anew)       | the BBBike extract, kept as `.tmp/Copenhagen.osm.gz`                                                                                    | `site/kort/gang.bin`                                                                       |
| `build_tiles.py`                                 | `places.json`, Protomaps                                                                                                                | `site/kort/tiles/`                                                                         |
| `build_style.mjs`                                | `@protomaps/basemaps` (`npm install` in `map/`), `style/`                                                                               | `site/kort/stil.js`                                                                        |
| `build_glyphs.py`                                | the lettering font, `site/kort/fonts/Noto Sans Medium/`                                                                                 | `site/kort/fonts/Caveat Brush Regular/`                                                    |
| `still_map.mjs`                                  | a served copy of the site, its address as the first argument; needs `cwebp`                                                             | `site/kort/stille-dag.webp`, `stille-nat.webp`                                             |
| `shadows/build.mjs`                              | the two municipalities' 3D models, kept in `.tmp/skygge/`, the places, `shadows/areas.json`, `shadows/doors.json`                       | `site/kort/tiles/skygge.pmtiles`, `site/kort/horisonter.js`                                |
| `build_indeks.py`                                | Danmarks Statistik                                                                                                                      | `site/indeks/data.js`                                                                      |
| `build_cpi.py`                                   | Danmarks Statistik                                                                                                                      | `site/boersen/cpi.js`                                                                      |
| `index_reference.py`                             | `site/kort/steder.js`, `site/indeks/data.js`                                                                                            | `tests/fixtures/indeks_reference.json`                                                     |

The Python builders run with Python 3.9 or newer; the glyphs and the reference also need NumPy, and the glyphs fontTools and Pillow. `bedom_admin.php` and `stem_admin.php` are not builders: they are admin pages for the server.

## The rest

- `release/` puts the site online, `lint/` holds the project's own lint rule.
- `loc.py` counts the lines of code, `security-check.js` probes a running copy of the site.
