# Testing

A page here is a game, a map or a street that moves, so most of what can break only breaks in a browser. The tests open the real site, do what a visitor does and look at what came of it.

| Folder           | What it covers                                                                                                                   | Needs           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `tests/unit/`    | Rules without a page: the games, the routes, the question box, the prices, the baking, the chase. How the modules hang together  | Node, PHP       |
| `tests/balance/` | Whether Bolleflugten is fair: bots play it to 1,500 metres, and every crash has to have been avoidable                           | Node            |
| `tests/api/`     | The endpoints against an empty data folder: every limit, wrong origins, a broken database, a moved clock, a stand-in mail server | PHP             |
| `tests/studio/`  | BMO Studio: login, encryption, signatures, publishing, and the attacks on them                                                   | PHP, Playwright |
| `tests/browser/` | The site as a visitor meets it, by area: `town`, `games`, `map`, `pages`, `sea`, `site`                                          | PHP, Playwright |
| `tests/support/` | The shared parts: the server, the visitor, the count, the browsers, the players for the games                                    |                 |

```sh
npm test                                           # rules and endpoints
npm run test:pages                                 # opens every page in three browsers
npm run test:browser                               # everything in browsers
npm run test:studio                                # BMO Studio, on the server and on the screen
npm run test:balance                               # 250 long runs of Bolleflugten
node tests/browser/map/route.test.mjs              # one suite
VERBOSE=1 node tests/browser/map/route.test.mjs    # with the checks that passed
ONLY=iPhone node tests/browser/map/sun.test.mjs    # in the long ones: the parts with that word in their name
LANES=2 node tests/browser/site/firefox.test.mjs    # Firefox and the house films: two pages at a time, not four
```

`npm test` needs Node 24 and PHP with `mbstring` on the path, and no settings, build or browser. The suites in browsers need `npx playwright install` once; those for Studio build it themselves. `tests/browser/sea/pages.test.mjs` needs `ffmpeg` too. No test can send a mail: without mail settings the development server writes each one into the data folder, and the suite of the newsletter talks to a mail server of its own on this computer.

A game, a vote and a signup all take time on the real site. The suites move the server's clock instead of waiting. What only Apache does with `.htaccess` is in `tests/api/server-rules.test.mjs`, which runs where Apache is installed the way macOS or Debian and Ubuntu have it, and says that it is skipped elsewhere.

On a push to `main` and on every pull request GitHub runs the linters, `npm test` with Apache at hand, part of Studio's suites and `npm run test:pages` ([checks.yml](../.github/workflows/checks.yml)). The whole set runs before a release, on a computer of our own: the balance runs alone take a quarter of an hour of processor time, more than GitHub's machines have for a push.

## Measurements

`tests/balance/` measures more than it tests. Bots play Bolleflugten and the numbers must lie in a range:

| What                                                        | Runs            | Good                                |
| ----------------------------------------------------------- | --------------- | ----------------------------------- |
| Every obstacle piece alone, at its lowest and highest speed | 20 seeds a case | no crash                            |
| A player who looks ahead, to 1,500 m                        | 50              | at least 45 get there               |
| Its cheese                                                  | the same 50     | median 6 to 9 slices a 100 m        |
| Every crash of that player, played again with other presses | each            | one of them survives                |
| A casual player                                             | 200             | median 150 to 350 m, 8 to 25 slices |

`FAR=3000` also looks for unfair spots that far out, and `EVERY=1` prints what slower decisions cost.

## A suite

A suite is a plain script. It starts the site on a port of its own, so suites can run side by side, and it ends with the number of checks. Give it an address and it looks at that site instead. The suites in `sea/` and `pages/tower/` need a local address: they reach into the drawn scene through a handle that the site only gives on `localhost` and `127.0.0.1`.

What one suite is made of lies beside it, in a folder with its name. What several share lies in `tests/support/`, by subject.

```js
const address = await siteAddress();
const { check, finish } = createSuite();
const browser = await webkit.launch();

const { page, violations } = await openVisitor(browser, address, {
  device: devices['iPhone 13'],
  dark: true,
});
await page.goto(`${address}/kort/`);
check('no policy violations', (await violations()).length === 0, await violations());

await browser.close();
finish();
```

`openVisitor` opens a page for somebody who has been here before and said no to statistics. A first visit, a stored score, a date or the dark mode is one more word.

## Choices behind it

- **The rules that ship.** The test server reads headers, redirects and refusals from `site/.htaccess`. A page that breaks the content policy fails here and not in production.
- **The games are played.** `tests/support/games/bots.mjs` and `tests/support/flugt/bot.mjs` play whole rounds, and the same inputs are played again the way the server does it. Both have to reach the same score.
- **Two engines, two sizes, two themes.** What a visitor sees is tested in Chromium and WebKit, on a phone and a computer, light and dark. Firefox opens every page and plays every film.
- **The keyboard walks along.** One suite presses Tab through every page, also while it loads, and fails on a stop that is invisible, covered or outside the screen.
- **Things go wrong on purpose.** Without WebGL, without the map's archive, with an endpoint that answers 500, with storage that is full.
- **One list of places.** A test reads the list and holds every page, the server's own lists and the numbers in the texts up against it.
- **The attacks are written down.** Replayed and expired challenges, wrong origins, a changed line in the log, swapped ciphertext, a script that tries to run: each is a check in `tests/studio/`.
- **One visit answers many questions.** A page takes seconds to open, so a suite looks at everything on the way instead of starting over for each check, and Studio's suites are told in order: a member joins, writes, publishes. For that `node --test` stops too soon. `createSuite` is some forty lines that count, print what failed and go on.
- **Some waits are by the clock.** A walk, a film and a fade have a length, and there is nothing else to wait for. On a very busy computer such a check can come too early, so a red one is run again by itself before it is believed.
- **Now and then no answer comes.** PHP's own server closes the connection after every file. With many pages open at once WebKit sometimes waits for an answer that never arrives, and the suite stops with a timeout on `goto` or `goBack`. It is run again. A server that keeps its connections, as the live one does, never showed it.
- **Nothing makes a sound.** `tests/support/browsers.mjs` turns the volume to zero behind the page's back, so the page still believes it plays.

## What a test cannot tell

Whether the walk feels right, whether a joke is understood, whether a button is where the thumb expects it. That takes a person with a phone.
