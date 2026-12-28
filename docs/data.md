# Data

| What                              | From                                                      | Built by                                              | Ends as                                      |
| --------------------------------- | --------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------- |
| 121 reviews                       | Bolle med Ost, given to the group with the assignment     | `tools/map/build_places.py`                           | `site/kort/steder.js`                        |
| Later reviews                     | BMO Studio                                                | published and signed                                  | `site/api/steder.php`                        |
| Streets, water, names             | OpenStreetMap through Protomaps                           | `tools/map/build_tiles.py`                            | `site/kort/tiles/`                           |
| The map's look                    | `@protomaps/basemaps`, redrawn                            | `tools/map/build_style.mjs`                           | `site/kort/stil.js`                          |
| Opening hours, stations, websites | OpenStreetMap                                             | `build_hours.py`, `build_stations.py`, `build_web.py` | `steder.js`, `stationer.js`                  |
| 59 more bakeries                  | OpenStreetMap, confirmed in the food authority's register | `tools/map/build_more_bakeries.py`                    | `site/kort/flere.js`                         |
| Candidates for the vote           | OpenStreetMap                                             | `tools/map/build_candidates.py`                       | `site/kort/kandidater.js`                    |
| Paths to walk on                  | OpenStreetMap, BBBike extract                             | `tools/map/build_walk.py`                             | `site/kort/gang.bin`                         |
| Houses and their heights          | Copenhagen's and Frederiksberg's 3D models                | `tools/map/shadows/`                                  | `skygge.pmtiles`, `horisonter.js`            |
| Prices in society                 | Statistics Denmark, table PRIS01                          | `build_indeks.py`, `build_cpi.py`                     | `site/indeks/data.js`, `site/boersen/cpi.js` |

Each builder writes a file that can be read and compared, so a change in the data shows as a change in a file. What they download is kept in `tools/map/.cache/` and `.tmp/`, outside the repository. `tools/README.md` lists what every builder reads and writes.

The two licences behind the map do not mix: OpenStreetMap is under ODbL, the city models under CC BY 4.0. Their data lie in separate files. Every source is credited in [kilder.txt](../site/kort/kilder.txt), which the map links to, and in [THIRD-PARTY.md](../THIRD-PARTY.md).

## Checked against something else

- The shadows against a method that follows a ray through the full 3D model: 99.2 percent of the samples agree.
- The price model against a second program in another language, `tools/map/index_reference.py`.
- The scores against all 121 of Bolle med Ost's own.
- One list everywhere: a test reads the list of places and holds the map, the galaxy, the tower, the exchange, the districts and the numbers in the texts up against it.

## What the site keeps

In the browser, among other things: settings, records, the buns on a route, the cheese in the town. On the server: ratings and votes per browser as keyed hashes, high scores with a chosen name, newsletter signups, a record of each yes and withdrawal for statistics, keyed hashes of networks for the limits, and totals per hour from visitors who said yes. The whole text is on the site under "Privatliv og cookies".
