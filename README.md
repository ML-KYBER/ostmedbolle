# ostmedbolle.dk

A site about buns with cheese. It puts every bun that Bolle med Ost (BMO) has tasted and rated on one map, and adds games, songs and a few things nobody asked for. It began as a side project next to a school project at EK and kept growing.

Live at https://ostmedbolle.dk. The site is in Danish.

## What it does

- **Front page**: bun rain, five small games with high scores, a playlist, dark mode, a newsletter with a confirmation mail, and some easter eggs.
- **Bollekortet** (`/kort/`): every reviewed place on a map with its own vector tiles, opening hours, visitor ratings, a quiz and a vote.
- **Bolleindekset** (`/indeks/`): what a bun with cheese has cost since 2022, from BMO's own visits, next to the figures from Statistics Denmark.
- **Bolleregnskabet** (`/regnskab/`): five years of reviews in numbers.
- **Pitch deck** (`pitch/`, hidden on the live site): the idea for bollemedost.dk 2.0.
- **BMO Studio** (studio.ostmedbolle.dk): the editors' app. Login with passkeys only (WebAuthn, checked by hand in PHP). Every field is sealed at rest with XChaCha20-Poly1305. Drafts are encrypted in the browser with a key from the passkey. Keys are wrapped with X25519 and ML-KEM-1024 together. Published reviews form a Merkle tree whose root is signed with Ed25519 and ML-DSA-87. Backups are encrypted to a key that never touches the server.

## Layout

| Folder | What |
|---|---|
| `coming-soon/` | The site as it is served: pages, scripts, styles, media and the PHP endpoints in `api/` (scores, ratings, votes, newsletter, consent). |
| `kort/` | Builders for the map: tiles, glyphs, style, places, opening hours, stations and the price index. |
| `studio/` | BMO Studio. `app/` is the PHP back end with its command line tools, `public/` is the browser side, `build.mjs` makes the build that goes to the server. |
| `tests/` | API tests in Python and browser tests with Playwright, for the site and for Studio. |
| `pitch/` | Source and builder of the pitch deck. |
| `art/` | The scripts that draw the buns. |
| `parked/` | Built and taken out again. |
| `materiale/` | BMO's review data, the source for the map. |

No framework and no bundler. The site is plain HTML, CSS and JavaScript modules, PHP with SQLite behind it.

## Running it

```sh
php -S 127.0.0.1:8791 -t coming-soon tests/router.php
```

The endpoints keep their SQLite files in `$BMO_DATA`, or in `~/data` when it is not set.

```sh
node studio/build.mjs
python3 tests/nyhed_api.py
node tests/kort_ui.cjs
```

The browser tests need Playwright. `deploy.sh` and `studio/deploy.sh` check the code and send it to the server over SSH.

## Not in here

- Secrets and live data.
- Installed packages and build output.
- Two media files the front page uses: `assets/pirat.mp4` and `assets/bollenaut.glb`.
- Some songs that were tried and dropped.
- The course material, apart from BMO's review data.

## Third-party parts

| Where | What | Licence |
|---|---|---|
| `coming-soon/kort/tiles/` | Map tiles cut from the Protomaps basemap (OpenStreetMap and Natural Earth) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) |
| `coming-soon/kort/fonts/` | Noto Sans and Caveat Brush glyphs | SIL OFL 1.1, licence file included |
| `coming-soon/kort/lib/`, `studio/public/assets/map/` | MapLibre GL JS | BSD-3-Clause, licence file included |
| `coming-soon/assets/three/` | three.js r160 | MIT |
| `studio/public/assets/vendor/noble/` | @noble/hashes, @noble/curves, @noble/post-quantum | MIT, licence files included |
| `*.woff2` | Caveat Brush, DM Sans, Epilogue | SIL OFL 1.1 |
| `kort/kandidater_osm.json`, `kort/stationer.json`, `kort/aabningstider.json`, `kort/web.json`, `coming-soon/kort/kandidater.js`, `coming-soon/kort/stationer.js`, `coming-soon/api/kandidater.json`, `studio/app/stations.json` | Bakeries, stations, opening hours and links from OpenStreetMap | ODbL 1.0, © OpenStreetMap contributors |
| `materiale/BMO_data.csv`, the BMO logo | BMO's reviews and logo | BMO's, used for this project |
| `kort/steder.json`, `coming-soon/kort/steder.js` | BMO's reviewed places, with positions, opening hours and links mostly from OpenStreetMap | BMO's; the OpenStreetMap parts ODbL 1.0 |
| `pitch/data/`, `coming-soon/indeks/data.js` | Figures from Statistics Denmark | CC BY 4.0 |

## History

`CHANGELOG.md` lists every commit by day, with the active time.

## Licence

No licence. The code and the texts are not free to reuse. The third-party parts keep their own licences.
