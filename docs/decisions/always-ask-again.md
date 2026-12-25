# Always ask for the code again

**Decision.** HTML, stylesheets and modules are sent with `no-cache` and an ETag. The browser asks every time, and an unchanged file is answered with a short "not modified". There is no service worker.

**Why.** An early release showed a new panel with an old stylesheet on a phone. With many small files that depend on each other, a cache that keeps some and drops others is the likeliest way to break a page, and the hardest to see from here. A service worker would make it worse: a mistake that has been fixed could live on in somebody's phone.

Files that never change under the same name, such as fonts, drawings, glyphs and tiles, are cached for ten hours to a week.

**What it costs.** A repeat visit makes a round of small requests before it is done. They are answered over one connection and carry no body.
