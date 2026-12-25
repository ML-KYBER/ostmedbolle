# No framework, no bundler

**Decision.** The public site is HTML, stylesheets and ES modules, served as they are written. There is no build step between the folder and the browser.

**Why.** Most pages are a finished document that comes alive in places. A framework would send its own code before the first bun, and would decide how the animations are structured, which is the part that needed the most freedom. Without a bundler, an error in production names the real file and line, and anybody can open the developer tools and read the site.

HTTP/2 sends many small files over one connection, so the old reason for bundling is mostly gone. The front page starts with about 70 small modules; the rest are fetched when they are needed.

**What it costs.**

- No component model. The discipline has to come from structure instead, which is why [CONTRIBUTING.md](../../CONTRIBUTING.md) describes how a large piece of interface is split.
- The first visit makes more requests than a bundle would. The numbers are in [performance.md](../performance.md).
- No types. The rules of the games, the prices and the routes are pure functions with tests of their own instead.

BMO Studio does have a build, `studio/build.mjs`. It adds an integrity hash to every file and to the import map. It does not change the code.
