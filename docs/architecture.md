# Architecture

Two sites and one signed file between them.

- **ostmedbolle.dk** is open to everyone: eleven pages, served as finished files, with seven small PHP endpoints beside them.
- **studio.ostmedbolle.dk** is where Bolle med Ost's reviews are written, signed and published. It has its own code, its own database and a stricter policy.

```mermaid
flowchart LR
  subgraph Before a release
    osm[OpenStreetMap] --> tools[tools/]
    dst[Statistics Denmark] --> tools
    city[The cities' 3D models] --> tools
  end
  tools --> files[site/<br>pages, modules, map archives]
  subgraph In the browser
    page[Pages<br>town, map, 3D, prices]
    studio[BMO Studio]
  end
  files --> page
  page <--> api[site/api/<br>seven endpoints]
  api <--> db[(One file per feature:<br>SQLite, and JSON for the scores)]
  studio <--> app[studio/app/]
  app <--> sdb[(Studio's database,<br>every field sealed)]
  studio -- signs on the phone --> signed[/signed list of places/]
  signed --> api
```

## Four ideas

**Static first.** Every page is a file on disk. The web server sends it without running code, so no visit waits for PHP and a page still opens when an endpoint is down.

**The browser does the work.** Routes, questions, the quiz, the price statistics, the daily games and the position of the sun are worked out on the visitor's own device. It keeps the server small, and where somebody is or what they like never has to leave the browser.

**The server believes nothing.** Scores are found by playing the game again. The list of places is checked by signature. Every endpoint checks where a request comes from, how large it is and how often it comes.

**A failure stays where it happens.** The parts of a page start on their own. If the map's archive does not load, if there is no WebGL or if an endpoint is down, that part shows something simpler and the rest goes on.

## How a page starts

1. A few lines of inline script, allowed by their hash, run before the first paint. They set dark mode and decide whether the visit opens on the space intro, the welcome or the town.
2. The first picture is HTML and CSS, so it stands before any module has arrived.
3. `site/assets/js/main.js` is a table of contents. It calls one setup function per part.
4. What is heavy or rare comes later through `import()`: the games when one is chosen, three.js when the intro plays, the people of the town when the street is still.

The other pages work the same way on a smaller scale: one HTML file, their stylesheets, one entry module and modules with one job each.

What several pages need lies in two folders of `site/assets/js/`:

- `core/`, one subject a module. `elements` and `pictures` make nodes and canvases, `easing` has the curves a movement follows, `storage` remembers and never throws, `day` knows the date in Copenhagen, `text` writes numbers, prices and dates in Danish, `random` holds the seeded rows that give everybody the same puzzle on the same day, `proof-of-work` solves the small task a form asks for, `day-night` turns the sky on the front page and on the map.
- `places/`, the list of bakeries: where it is fetched and checked, the districts, and what is open now.

`front/` belongs to the front page alone and `pages/` to the pages behind the houses. The other folders are features, such as `street/`, `town/`, `doors/`, `games/` and `cheese/`.

The stylesheets in `site/assets/css/` lie in folders of the same names. `core/` holds the fonts, the colours of day and night, the reset and the turns from page to page. `pages/` holds what the houses' pages share: the menu, the frame of a page with sections, the controls around a 3D scene. What only one page needs lies beside it, as in `boersen/css/`. A page names its sheets in its head, the shared ones first, and the release makes one file of them.

## The town

The town is an HTML list of links, and the street is how the list is drawn. A screen reader, or a browser without JavaScript, gets the same links in the same order.

Where the Bollenaut stands is **one number**. Keys, wheel, swipe, arrows and clicks only say where he is going; a damped spring moves the number there.

```mermaid
flowchart LR
  input[input.js<br>keys, wheel, swipe] --> walk[walk.js<br>the spring]
  way[way.js<br>measures] --> walk
  parts[parts.js<br>elements] --> way
  walk --> view[view.js<br>writes to the page]
  parts --> view
  view -- street:step --> rest[cheese, roofs, people,<br>doors, seasons, the chase]
```

For each step the view sends one event, `street:step`, with the place and the nearest building. Everything else in the street listens to it, so something new in town never means a change in the engine. What can cover the town, such as the map, a game or a film, is listed once in `site/assets/js/town/elsewhere.js`, and whatever moves in the street asks there whether anybody is looking.

Layers move at different speeds, and that is all the depth there is: the skyline at 28 percent of the street, the back row at 60, the nearest things at 135. Day, dusk, lit windows and snow are the same drawings with other values in the CSS variables.

Around the walk lie the features, a folder each in `site/assets/js/`:

| Folder              | What is in it                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `intro/`            | The flight through space that opens a first visit, and every fourth one after it                                                                |
| `town/`             | The welcome, the gate, the people who speak and the card with the visitor's cheese                                                              |
| `street/`           | The walk itself and what stands along it, from the harbour to the abyss                                                                         |
| `doors/`            | The film into a house with a page. One timeline plays a scene for each, and that page draws the last picture before its first paint and goes on |
| `games/`, `scores/` | The games: rules in `sim/`, drawings in `views/`, one frame around them all. The high scores and the names on them                              |
| `flugt/`            | What Bolleflugten looks like: its rules lie with the other games'                                                                               |
| `cheese/`, `kiosk/` | The purse and the bets, and the shop where cheese becomes a hat                                                                                 |
| `heist/`            | What happens to somebody who takes the crown without paying                                                                                     |
| `disco/`            | Ten seconds of it, for those who type `bmo`                                                                                                     |
| `privacy/`          | The question about statistics, the answer, and the policy                                                                                       |
| `canvas/`           | The one drawing loop of the front page, and the buns that float in it                                                                           |

## The map

`/kort/` is a page of its own. From the town it opens in a frame on top, so a playing song goes on and the way back is there at once. The two talk over `postMessage`, and each side checks the sender.

- **One panel.** Every feature shows itself in the same card through one swap function (`site/kort/js/core/panel.js`). It measures before and after the change and animates between the two, so a card grows in one move and never jumps.
- **Names instead of circles.** The list opens a card, the card leads back to the list, and the quiz to both. Such features call each other by name through one small object (`actions` in `site/kort/js/core/state.js`), which `kort.js` fills at the start. Where the way only goes in one direction, a module imports the other as usual.
- **Tiles without a tile server.** See [the map as files](decisions/map-as-files.md).
- **Three threads.** MapLibre reads tiles in one worker, the walking route is found in another, and the shadows are drawn by the graphics chip. The page stays free to answer a tap.

## One list of places

`site/assets/js/places/place-data.js` fetches the list, has it checked by `publication.js` beside it and hands it on. The map, the castle's line about open bakeries, the price index, the exchange, the galaxy and the tower import that module, so a new review appears in all of them at once.

```mermaid
sequenceDiagram
  participant M as Member's phone
  participant S as Studio's server
  participant A as site/api/steder.php
  participant V as Visitor's browser
  M->>S: review, sealed
  S->>M: the complete public list
  M->>M: build the Merkle tree, show every change
  M->>S: root, signed with Ed25519 and ML-DSA-87
  S->>S: rebuild the list, check both signatures
  S->>A: one signed file
  V->>A: GET, with an ETag
  A->>V: the file, or "not modified"
  V->>V: check signature and tree, then draw
```

If the file is missing, late or wrong, the page uses the list that is built into the site. A browser too old to check an Ed25519 signature still checks the tree.

## Rules apart from pictures

Every game, the chase after the crown, the ride down the tower, the baking and the sailing have modules that hold the rules and know nothing about the screen. They are told what was pressed and how much time has passed, and answer with where everything is now. That is why they can be tested in Node, why they run the same at 60 and 120 frames a second, and why the server can [play a run again](decisions/scores-are-played-again.md).

## 3D

Five places are built with three.js: the space intro, the galaxy, the tower, the bakery and the sea. A small module (`site/assets/js/core/graphics.js`) asks whether WebGL works before a scene is built. If not, the galaxy and the tower show the same places as a list, the bakery draws its bun by hand, and the sea stays at its quay. The intro has to know before the first paint, so it asks in the head of `site/index.html` and is left out.

The look is the town's: flat colours in hard bands, an ink outline, hard shadows. No texture comes from elsewhere.

## The server

Each endpoint is one file with one job. Nobody logs in on the public site, so the server has no sessions to keep.

| Endpoint         | Job                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `score.php`      | Start tokens, inputs while a game is played, the replay, the lists and the names on them |
| `bedom.php`      | The visitors' ratings, one per browser and place                                         |
| `stem.php`       | The monthly vote on where to go next, one per browser and round                          |
| `nyhedsbrev.php` | Signup, the confirmation mail, unsubscribing                                             |
| `samtykke.php`   | A record of each yes and each withdrawal                                                 |
| `stat.php`       | Totals per hour, after a yes                                                             |
| `steder.php`     | The signed list of places, read only                                                     |

An endpoint reads its request, calls the parts it needs and answers. The parts are in `site/api/lib/`, one job a file, and the web server refuses to serve them. `http.php` is the door all requests go through: which methods, who may ask, how large and how deep a request may be, and what a refusal looks like. `database.php` opens the databases, `score-list.php` keeps the scores in a JSON file under a lock, `visitor.php` has the keyed hashes that stand in for addresses, and `proof-of-work.php` the signed challenge.

### One vote, from the button to the database

1. A place opens on the map, and the browser asks `stem.php` for a task right away. It looks for a number whose hash begins with 18 zero bits while the visitor reads (`site/assets/js/core/proof-of-work.js`).
2. The button sends the place, the number and a code the browser once made up for itself (`site/kort/js/community/vote.js`).
3. `http.php` lets small requests from our own pages through. `proof-of-work.php` checks that the task is ours, at least four seconds and at most half an hour old, solved, and not used before.
4. `votes.php` counts what has come from the same network and writes one row per browser and month. The browser's code and the address are kept as keyed hashes only. A new vote in the same month moves the old one.
5. The answer is the whole standing, and the page draws the count from that.

## BMO Studio

Studio is one page. `core/shell.js` reads the address after `#`, loads the module for that screen with `import()` and shows it in the frame around it. A screen exports `mount(root, params)` and gives back the function that takes it down again. On a wide screen the list of places stays open beside the place that is being edited.

The screens lie in folders by subject: `review/`, `places/`, `publish/`, `instagram/`, `stats/`, `security/`, `pages/` and `showcase/`. The last one is a tour for people who are not members. It draws the screens again with invented places and never asks the server, so nothing real can slip into it. `core/` holds what they share. `keys/` holds the passkey, the team's key, the signatures and the Merkle tree over the signed list.

Studio loads nothing from any address but its own, so it carries copies of what it shares with the site: the map's code, the rule for the scores, the pictures and the fonts. `tests/unit/studio-copies.test.mjs` fails as soon as one of them is changed on one side only.

Studio's server has one address, `api.php`, with the name of the action in it. `studio/app/start.php` checks the request and finds the action in `studio/app/actions/`, where each one says who may use it: anybody, a member, or a member who has just shown the passkey again (`routes.php`). The work is done in the files beside it: `data*.php` for places and visits, `publish*.php` for the signed list, `team-keys.php` and `drafts.php` for what only the members' devices can open, `stats*.php` for the totals and `security-*.php` for what the security page checks. `database.php` and `crypto.php` store and seal it, and `cli/` has the commands for the shell.

## What keeps it this way

A drawing of an architecture is soon out of date, so the rules are a test. `tests/unit/modules.test.mjs` reads all our modules and fails when

- two of them wait for each other,
- a module imports something that is not there, or reads a field that its object does not have,
- a module exports something nobody imports, or is never asked for,
- a module with rules, or anything it imports, reaches for the page,
- the start of the town, the map, the galaxy, the sea or the bakery would bring three.js along.

The documents are held to the same standard: `tests/unit/docs.test.mjs` fails when one of them names a file that is not there.

## Where things are

| Folder                                                         | What is in it                                                                                                |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `site/`                                                        | The public site, as it is served                                                                             |
| `site/assets/js/`                                              | The front page and what the pages share                                                                      |
| `site/kort/`                                                   | Bollekortet, the map                                                                                         |
| `site/havet/`, `taarnet/`, `galaksen/`, `bag/`                 | The sea, the tower, the galaxy, the bakery                                                                   |
| `site/indeks/`, `boersen/`, `bydel/`, `horoskop/`, `regnskab/` | The pages made of numbers                                                                                    |
| `site/api/`                                                    | The endpoints                                                                                                |
| `site/llms.txt`                                                | The whole site told in one text, page by page                                                                |
| `studio/public/`, `studio/app/`                                | BMO Studio in the browser and on the server                                                                  |
| `tools/`                                                       | Builders for the map data and the drawings, and the deploy                                                   |
| `tests/`                                                       | See [testing.md](testing.md)                                                                                 |
| `pitch/`, `site/pitch/`                                        | The deck that presented the site: its builder and the finished page. The address now leads to the front page |

The Danish names are explained in the [glossary](glossary.md).
