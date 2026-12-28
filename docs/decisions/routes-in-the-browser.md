# Routes are worked out in the browser

**Decision.** Bolleruten finds the best walk between up to five bakeries on the visitor's own device.

**Why.** A route says where somebody is and where they are going. A route service would be told both. Copenhagen on foot turned out to be small: the walking network from OpenStreetMap is a file of 0.86 MB.

**How.** `tools/map/build_walk.py` turns the paths and streets into a compact graph, `site/kort/gang.bin`. A worker (`site/kort/js/route/route-worker.js`) loads it with the first route, so the page keeps answering taps. It finds the distances between all the points, tries the orders and returns the shortest walk. Six points take about 40 milliseconds.

**What it costs.**

- Outside the network there is no route, and the card says so.
- Turn by turn directions are left to Apple Maps and Google Maps, which open with the points filled in when the visitor taps "Start ruten".
