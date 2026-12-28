# How the code is written

The linters hold most of this. The rest is here.

## Language

- Code is in English: files, functions, variables, tests, commit messages. A name that is also an address or a key in stored data stays Danish, as in `bedom.php`, `steder.js` and `besog`.
- Everything a visitor can see is in Danish: text, addresses, element ids, class names and the keys in the browser's storage. `/taarnet/` is a page a Dane can read aloud, and an id becomes part of an address.

## Files

- What is in `site/` is what the browser gets. There is no bundler, so an import path is a real address and an error names a real file. The release takes out comments, adds the credit on top, joins a page's stylesheets, names its modules in the head and writes the hashes of inline code into the content policy.
- One module, one job, named after what it does: `street/jump.js`, `sun/shade-tiles.js`.
- One stylesheet, one part of a page, in the folder its scripts lie in: `street/castle.css`. What two pages share goes to `css/core/` or `css/pages/`.
- At most 350 lines in a script, and 60 lines of its own in a function: the functions inside it are counted for themselves (`tools/lint/max-own-lines.js`). The one file over 350 lines is `site/assets/js/pages/door-layer.js`, which runs before the first paint. A test may take 800 and 120. What the builders in `tools/` write is left alone. The drawings in `tools/art/` are lists of shapes, so there a function may be longer and a shape may take up to ten values.

## Large pieces of interface

A feature that grew is split along the same seams everywhere:

1. **Parts.** The elements are looked up once, in one place.
2. **Measures.** One module reads sizes and positions from the page and returns numbers.
3. **Motion.** One module turns numbers into numbers. It knows nothing about elements and can be tested in Node.
4. **View.** One module writes to the page.
5. **Setup.** A short function creates the four and connects them.

Reading and writing never alternate inside a frame, so the browser lays out the page once.

The ride down the tower is the plainest example: `site/taarnet/ride/ride-physics.js` knows nothing but numbers, `ride-hud.js` writes them on the page and `ride.js` ties them together. The street has all five in `site/assets/js/street/`: `parts.js`, `way.js`, `walk.js`, `view.js` and `street.js`. The cards on the map are smaller, and there one module often holds both the view and the setup.

## Scripts

- `const` first, `let` when it changes. `===`, except `== null` for "missing".
- Return early instead of nesting. A lookup table instead of a chain of `if`. No ternary inside a ternary.
- Pages are built with `createElement` and `textContent`. The content policy refuses inline scripts, inline styles and a plain string as markup. The few drawings that are markup are our own constants and go through `front/trusted-types.js`; a value goes into the page as a custom property.
- Movement uses `transform` and `opacity`, and has a still version for `prefers-reduced-motion`.
- A failure the visitor can do nothing about is caught where it happens, and the page goes on without that part.

## Comments

Names and small functions say what the code does. A comment says why, in one line, when the reason cannot be read from the code: a browser that behaves differently, a number that was measured, an order that must hold.

## Checks

```sh
npm install
npm run lint           # scripts, stylesheets, pages, formatting
npm test               # logic and API
npm run test:browser   # everything in real browsers
npm run test:studio    # BMO Studio
composer install       # once, for the next line
npm run lint:php       # types in the server code
npm run lint:python    # the Python, with ruff through uv
node --test "tests/browser/map/*.test.mjs"   # one area
```

A suite is a plain script. It starts the site on a port of its own, opens it as a visitor, calls `check(name, condition)` and ends with `finish()`. The test server reads its headers, redirects and refusals from `site/.htaccess`, so a page that breaks the content policy fails here and not in production.

A change is done when the linters are quiet, the suites for the area are green and the page has been looked at on a phone and a computer, light and dark.
