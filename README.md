# ostmedbolle.dk

One IT-Architect. One month. 121 cheese bun reviews. An experiment in deliberate overengineering to see how far a simple premise can be pushed, technically and creatively.

The result is a whole digital universe. There is a town to walk through, with a shadow land past its last house and a sea behind its harbour. There is a map of every reviewed place that knows where the sun falls, minute by minute. There are six games, a tower to climb, a galaxy, four original songs and a police chase.

It even has an economy, and it runs on cheese: earned in the street, in the cave and at sea, spent on hats, boats and bail, and never worth a krone.

[Bolle med Ost](https://bollemedost.dk), BMO for short, eats its way through Denmark's bakeries and grades the bun, the butter and the cheese. This is a fan site, live on **[ostmedbolle.dk](https://ostmedbolle.dk)**.

It was built in December 2026 as a side project next to a group project at EK in Copenhagen. It is neither the group's exam delivery nor Bolle med Ost's official site.

<a href="https://ostmedbolle.dk">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/town.webp">
    <img src="docs/images/town-walk.webp" alt="A walk through Bollebyen, the front page: a small astronaut passes the drawn houses by day and reaches the castle at night">
  </picture>
</a>

<table>
  <tr>
    <td width="50%">
      <a href="https://ostmedbolle.dk/kort/#sol"><img src="docs/images/sun.webp" alt="The map of Copenhagen with the shadows of the houses at 13:20"></a><br>
      <b><a href="https://ostmedbolle.dk/kort/#sol">Bolle i solskin</a></b>: where to sit in the sun, by the minute
    </td>
    <td width="50%">
      <a href="https://ostmedbolle.dk/havet/"><img src="docs/images/sea.webp" alt="A quay with a red boathouse, a captain and a boat made of bread"></a><br>
      <b><a href="https://ostmedbolle.dk/havet/">Bollehavet</a></b>: a sea to sail in a boat of bread
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://ostmedbolle.dk/bag/"><img src="docs/images/bakery.webp" alt="A bakery before sunrise, with a baker at the table"></a><br>
      <b><a href="https://ostmedbolle.dk/bag/">Bollesimulatoren</a></b>: a bun by hand, from dough to verdict
    </td>
    <td width="50%">
      <a href="https://ostmedbolle.dk"><img src="docs/images/night.webp" alt="The same street at night with lit windows"></a><br>
      <b>Bollebyen by night</b>: the same drawings with other colours
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="https://ostmedbolle.dk/galaksen/"><img src="docs/images/galaxy.webp" alt="Small planets on rings around a glowing sun in a dark sky"></a><br>
      <b><a href="https://ostmedbolle.dk/galaksen/">Bollegalaksen</a></b>: every place is a planet
    </td>
    <td width="50%">
      <a href="https://studio.ostmedbolle.dk"><img src="docs/images/studio.webp" alt="The front page of BMO Studio with invented names: numbers, a draft and a log"></a><br>
      <b><a href="https://studio.ostmedbolle.dk">BMO Studio</a></b>: where reviews are written and signed
    </td>
  </tr>
</table>

HTML, CSS and JavaScript as ES modules, sent to the browser almost the way they are written, with small PHP endpoints on SQLite. Everything a page needs comes from the site's own domain, and the public site sets no cookies.

## Ten minutes

1. Walk through [the town](https://ostmedbolle.dk) with the arrow keys or a finger, and go into a house.
2. Open [Bolle i solskin](https://ostmedbolle.dk/kort/#sol) and move the time of day. The shadows come from the city's real houses and are drawn on your own device.
3. Read [four ideas](docs/architecture.md#four-ideas) and one decision, [scores are played again](docs/decisions/scores-are-played-again.md).
4. Open [the rules of the snake](site/assets/js/games/sim/slange.js). The browser plays that file, and the server plays it again before a score counts.
5. Run `npm install` and `npm test`.

## Where to start reading

- **High scores nobody can type in.** The browser sends what was pressed, and the server plays the game again with the same code. See [how it works](docs/decisions/scores-are-played-again.md) and [the games' rules](site/assets/js/games/sim).
- **A list signed on a phone.** The reviews are published as one list with two signatures over a Merkle tree, and each visitor's browser checks it before it draws a pin. See [how it works](docs/decisions/reviews-are-signed.md) and [the check](site/assets/js/places/publication.js).
- **Shadows from the real houses.** The city's 3D models become edges on the graphics chip, and only the sun moves. See [how it works](docs/decisions/shadows-on-the-gpu.md) and [the layer](site/kort/js/sun).
- **Walking routes worked out on the phone.** 88,515 junctions in a file of 0.86 MB, searched in a worker. See [how it works](docs/decisions/routes-in-the-browser.md) and [the search](site/kort/js/route).
- **A street that is one number.** Keys, wheel, swipe and clicks only say where to go, and a spring takes the walker there. See [how it works](docs/architecture.md#the-town) and [the street](site/assets/js/street).

## Run it

You need PHP 8.5 or newer with SQLite, sodium and mbstring, and Node 24.

```sh
npm install
npm start              # the site on http://localhost:8000
npm run start:studio   # BMO Studio on port 8001, with an invitation for you
npm test               # rules and endpoints
```

The endpoints make their own databases in `data/` at the first request. The invitation to Studio asks for a passkey, so it takes a computer with a fingerprint reader or a phone beside it. The browser tests need their browsers installed once: `npx playwright install`.

## Read more

| Document                                                                   | What is in it                                               |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [Architecture](docs/architecture.md)                                       | How it hangs together, and where things are                 |
| [Decisions](docs/decisions/README.md)                                      | Fifteen choices, why they were made and what they cost      |
| [Design](docs/design.md)                                                   | Why a list became a town, and the rules the drawings follow |
| [Security](docs/security.md)                                               | What is guarded against what, and where it stops            |
| [Performance](docs/performance.md), [accessibility](docs/accessibility.md) | The habits and the measurements                             |
| [Testing](docs/testing.md)                                                 | How a street, a map and a game are tested                   |
| [Data](docs/data.md)                                                       | Where every number comes from                               |
| [Deployment](docs/deployment.md)                                           | From this folder to the server                              |
| [Glossary](docs/glossary.md)                                               | The Danish words in the code, and a few from the trade      |
| [How the code is written](CONTRIBUTING.md)                                 | The rules it follows                                        |
| [Changelog](CHANGELOG.md)                                                  | What came when                                              |
| [The site in one text](site/llms.txt)                                      | Every page and feature, one after the other                 |

## Rights

The code is free under the [MIT licence](LICENSE): use it, change it, learn from it. That includes the earlier versions in the history, which still carry an older notice. The licence does not cover the name Bolle med Ost, the logo, the reviews and the grades, which are Bolle med Ost's, nor the songs, all rights reserved. Libraries, fonts and data by others keep their own licences and are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
