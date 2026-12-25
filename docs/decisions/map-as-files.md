# The map as files

**Decision.** The map's tiles lie in three PMTiles archives in `site/kort/tiles/`: the world, the region and the city in detail. The browser reads them with byte ranges. There is no tile server and no map service.

**Why.** A tile server is a program that has to run, and a map service is a third party with a key, a bill and a log of who looked where. An archive is a file. It begins with a table of contents, so the reader in `site/kort/js/map/` looks up where a tile lies and asks for those bytes alone. A first visit on a phone moves about 1.4 MB out of more than 80.

The same idea carries the shadows: the edges and heights of the houses are vector tiles in a fourth archive.

**What it costs.**

- We build the archives. `tools/kort/build_tiles.py` cuts Copenhagen out of an OpenStreetMap build, and `tools/kort/pmt.py` writes the format.
- New streets appear when somebody runs the builders, not by themselves.
- The server has to answer range requests and must not compress the archives on the way.
