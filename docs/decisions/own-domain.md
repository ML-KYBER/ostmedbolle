# Everything from our own domain

**Decision.** Fonts, map tiles, map glyphs, libraries, songs and 3D models are served from ostmedbolle.dk. A visit makes no request to any other domain.

**Why.** Three things follow from it at once.

- Privacy: no company besides the web host learns who visits, so there is nothing to ask consent for just to see the page.
- Security: the content policy can start with `default-src 'none'` and open only for the site itself. A policy that has to trust somebody's CDN trusts everything on that CDN.
- Endurance: nothing breaks on the day somebody else changes a price, a key or an address.

**What it costs.**

- The two libraries, MapLibre GL and three.js, are copied into the repository at a fixed version and have their imports rewritten to local files. An update is a deliberate piece of work.
- The map data has to be cut, built and hosted by us. That became [a decision of its own](map-as-files.md).
- The repository carries about 130 MB of files.
