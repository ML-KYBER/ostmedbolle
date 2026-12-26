# ostmedbolle.dk

A town, a map and a small sea, all made out of 121 reviews of cheese buns.

[Bolle med Ost](https://bollemedost.dk) eats its way through Denmark's bakeries and grades the bun, the butter and the cheese. This is a fan site that asks how far one list can carry. It is live on **[ostmedbolle.dk](https://ostmedbolle.dk)**.

It was built in December 2026 as a side project next to a group project at EK in Copenhagen. It is neither the group's exam delivery nor Bolle med Ost's official site.

<a href="https://ostmedbolle.dk">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/town.webp">
    <img src="docs/images/town-walk.webp" alt="A walk through Bollebyen, the front page: a small astronaut passes the drawn houses by day and reaches the castle at night">
  </picture>
</a>

|                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![The map of Copenhagen with the shadows of the houses at 13:20](docs/images/sun.webp)](https://ostmedbolle.dk/kort/#sol)<br>**[Bolle i solskin](https://ostmedbolle.dk/kort/#sol)**: where to sit in the sun with a bun, minute by minute | [![A quay with a red boathouse, a captain and a boat made of bread](docs/images/sea.webp)](https://ostmedbolle.dk/havet/)<br>**[Bollehavet](https://ostmedbolle.dk/havet/)**: a sea behind the harbour, sailed in a boat of bread                                 |
| [![A bakery before sunrise, with a baker at the table](docs/images/bakery.webp)](https://ostmedbolle.dk/bag/)<br>**[Bollesimulatoren](https://ostmedbolle.dk/bag/)**: a morning in the bakery, from dough to verdict                        | [![The same street at night with lit windows](docs/images/night.webp)](https://ostmedbolle.dk)<br>**Bollebyen by night**: the same drawings with other colours                                                                                                    |
| [![Small planets on rings around a glowing sun in a dark sky](docs/images/galaxy.webp)](https://ostmedbolle.dk/galaksen/)<br>**[Bollegalaksen](https://ostmedbolle.dk/galaksen/)**: every place is a planet, and each ring is a district    | [![The front page of BMO Studio with numbers, a draft and a log](docs/images/studio.webp)](https://studio.ostmedbolle.dk)<br>**[BMO Studio](https://studio.ostmedbolle.dk)**: where the reviews are written, signed and published, shown here with invented names |

HTML, CSS and JavaScript as ES modules, sent to the browser the way they are written, with small PHP endpoints on SQLite. Everything a page needs comes from the site's own domain, and the public site sets no cookies.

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
- **Walking routes that never leave the phone.** 88,515 junctions in a file of 0.86 MB, searched in a worker. See [how it works](docs/decisions/routes-in-the-browser.md) and [the search](site/kort/js/route).
- **A street that is one number.** Keys, wheel, swipe and clicks only say where to go, and a spring takes the walker there. See [how it works](docs/architecture.md#the-town) and [the street](site/assets/js/street).

## Run it

You need PHP 8.5 or newer with SQLite and sodium, and Node 24.

```sh
npm install
npm start          # http://localhost:8000
npm test           # rules and endpoints
```

The endpoints make their own databases in `data/` at the first request.

## Read more

|                                                                            |                                                             |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [Architecture](docs/architecture.md)                                       | How it hangs together, and where things are                 |
| [Decisions](docs/decisions/README.md)                                      | Fourteen choices, why they were made and what they cost     |
| [Design](docs/design.md)                                                   | Why a list became a town, and the rules the drawings follow |
| [Security](docs/security.md)                                               | What is guarded against what, and where it stops            |
| [Performance](docs/performance.md), [accessibility](docs/accessibility.md) | The habits and the measurements                             |
| [Testing](docs/testing.md)                                                 | How a street, a map and a game are tested                   |
| [Data](docs/data.md)                                                       | Where every number comes from                               |
| [Deployment](docs/deployment.md)                                           | From this folder to the server                              |
| [Glossary](docs/glossary.md)                                               | The Danish words in the code                                |
| [How the code is written](CONTRIBUTING.md)                                 | The rules it follows                                        |
| [Changelog](CHANGELOG.md)                                                  | What came when                                              |
| [The site in one text](site/llms.txt)                                      | Every page and feature, one after the other                 |

## Rights

The code is under the [MIT licence](LICENSE): use it, change it, learn from it. The licence does not cover the name Bolle med Ost, the logo, the reviews and the grades, which belong to Bolle med Ost, nor the songs. Libraries, fonts and data by others keep their own licences and are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
