# Always ask for the code again

**Decision.** HTML, stylesheets and modules are sent with `no-cache` and an ETag. The browser asks every time, and an unchanged file is answered with a short "not modified". MapLibre's two `.mjs` files are not covered, and a browser may keep them for ten minutes. There is no service worker.

**Why.** An early release showed a new panel with an old stylesheet on a phone. With many small files that depend on each other, a cache that keeps some and drops others is the likeliest way to break a page, and the hardest to see from here. A service worker would make it worse: a mistake that has been fixed could live on in somebody's phone.

So a script or a stylesheet has no version number in its address. Fonts, drawings, glyphs and tiles are cached for ten hours to a week. A drawing that has changed gets a new number where it is asked for, as in `gade.svg?v=12`.

**What it costs.** A repeat visit makes a round of small requests before it is done. They are answered over one connection and carry no body.
