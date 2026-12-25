# ostmedbolle.dk

A town, a map and a small sea, all made out of 121 reviews of cheese buns.

[Bolle med Ost](https://bollemedost.dk) eats its way through Denmark's bakeries and grades the bun, the butter and the cheese. This is a fan site that asks how far one list can carry. It is live on **[ostmedbolle.dk](https://ostmedbolle.dk)**.

<a href="https://ostmedbolle.dk">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/town.webp">
    <img src="docs/images/town-walk.webp" alt="A walk through Bollebyen, the front page: a small astronaut passes the drawn houses by day and reaches the castle at night">
  </picture>
</a>

|                                                                                                                                                                                                                                             |                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![The map of Copenhagen with the shadows of the houses at 13:20](docs/images/sun.webp)](https://ostmedbolle.dk/kort/#sol)<br>**[Bolle i solskin](https://ostmedbolle.dk/kort/#sol)**: where to sit in the sun with a bun, minute by minute | [![A quay with a red boathouse, a captain and a boat made of bread](docs/images/sea.webp)](https://ostmedbolle.dk/havet/)<br>**[Bollehavet](https://ostmedbolle.dk/havet/)**: a sea behind the harbour, sailed in a boat of bread |
| [![A bakery before sunrise, with a baker at the table](docs/images/bakery.webp)](https://ostmedbolle.dk/bag/)<br>**[Bollesimulatoren](https://ostmedbolle.dk/bag/)**: a morning in the bakery, from dough to verdict                        | [![The same street at night with lit windows](docs/images/night.webp)](https://ostmedbolle.dk)<br>**Bollebyen by night**: the same drawings with other colours                                                                    |

HTML, CSS and JavaScript as ES modules, with small PHP endpoints on SQLite. No framework, no bundler, no cookies, and not one request to another domain.

## Where to start reading

- **High scores nobody can type in.** The browser sends what was pressed, and the server plays the game again with the same code. See [how it works](docs/decisions/scores-are-played-again.md) and [the games' rules](site/assets/js/games/sim).
- **A list signed on a phone.** The reviews are published as one list with two signatures over a Merkle tree, and each visitor's browser checks it before it draws a pin. See [how it works](docs/decisions/reviews-are-signed.md) and [the check](site/kort/js/places).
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

|                                                                            |                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------- |
| [Architecture](docs/architecture.md)                                       | How it hangs together, and where things are             |
| [Decisions](docs/decisions/README.md)                                      | Fourteen choices, why they were made and what they cost |
| [Security](docs/security.md)                                               | What is guarded against what, and where it stops        |
| [Performance](docs/performance.md), [accessibility](docs/accessibility.md) | The habits and the measurements                         |
| [Testing](docs/testing.md)                                                 | How a street, a map and a game are tested               |
| [Data](docs/data.md)                                                       | Where every number comes from                           |
| [Deployment](docs/deployment.md)                                           | From this folder to the server                          |
| [Glossary](docs/glossary.md)                                               | The Danish words in the code                            |
| [How the code is written](CONTRIBUTING.md)                                 | The rules it follows                                    |
| [Changelog](CHANGELOG.md)                                                  | What came when                                          |

## Rights

The code is under the [MIT licence](LICENSE): use it, change it, learn from it. The licence does not cover the name Bolle med Ost, the logo, the reviews and the grades, which belong to Bolle med Ost, nor the songs. Libraries, fonts and data by others keep their own licences and are listed in [THIRD-PARTY.md](THIRD-PARTY.md).
