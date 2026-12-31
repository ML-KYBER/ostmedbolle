# Glossary

What a visitor can meet is Danish, and the code is English ([why](decisions/two-languages.md)). These are the words where the two meet, and at the end some words from the trade.

## The pages

| Name             | Address      | What it is                        |
| ---------------- | ------------ | --------------------------------- |
| Bollebyen        | `/`          | "Bun Town", the front page        |
| Bollekortet      | `/kort/`     | The map                           |
| Bolleindekset    | `/indeks/`   | The price index                   |
| Bolleregnskabet  | `/regnskab/` | The annual report, as a story     |
| Bollebørsen      | `/boersen/`  | The stock exchange                |
| Bollegalaksen    | `/galaksen/` | The galaxy                        |
| Bolletårnet      | `/taarnet/`  | The tower                         |
| Bollehavet       | `/havet/`    | The sea                           |
| Bydelskampen     | `/bydel/`    | The contest between the districts |
| Bollesimulatoren | `/bag/`      | The bakery (`bag` is "bake")      |
| Bollehoroskopet  | `/horoskop/` | The horoscope                     |

## In the town

| Name         | What it is                                                                    |
| ------------ | ----------------------------------------------------------------------------- |
| Bollenaut    | The visitor's own figure, an astronaut                                        |
| Bolleborgen  | The castle, with the gate to the map                                          |
| Skyggeborgen | The dark castle, with the gate to Studio                                      |
| Afgrunden    | The abyss at the end of the street                                            |
| Bolleflugten | The runner game in its cave                                                   |
| Bolleteket   | The house with the songs                                                      |
| Kasinoet     | The house with the games. Everything is played for cheese, nothing for money  |
| Kiosken      | The hat shop                                                                  |
| Tælleren     | "The counter", the figure at the gate who asks whether he may count the visit |
| Vogteren     | The guard of the dark castle                                                  |
| Holger       | The old bun on the bench in the park                                          |

## On the map

| Name                | What it is                           |
| ------------------- | ------------------------------------ |
| Bolleruten          | Walking routes                       |
| Bolle i solskin     | The sun and the shadows              |
| Flere bagerier      | Bakeries that have not been reviewed |
| Find din bolle      | The quiz                             |
| Gæt bollen          | The daily guessing game              |
| Smagsprofilen       | The taste profile                    |
| Spørg bollen        | The question box                     |
| Tidsmaskinen        | The map in earlier years             |
| Tjek prisen         | Is this price fair?                  |
| Folkets næste bolle | The monthly vote                     |

## In the markup and in stored data

| Word                                 | English                                                             |
| ------------------------------------ | ------------------------------------------------------------------- |
| `gade`                               | street                                                              |
| `by`, `bydel`                        | town, district                                                      |
| `hus`, `sal`, `port`, `uk`           | house, room, gate, "out of the corner": a stop on the street        |
| `havn`, `kaj`, `oe`                  | harbour, quay, island                                               |
| `sted`, `steder`                     | place, places                                                       |
| `bolle`, `ost`, `smoer`              | bun, cheese, butter                                                 |
| `dej`, `haevning`, `ovn`, `skaering` | dough, rising, oven, slicing                                        |
| `knap`, `kort`, `luk`                | button, map or card, close                                          |
| `spil`, `topliste`, `navn`           | game, high scores, name                                             |
| `velkomst`, `privat`, `samtykke`     | welcome, privacy, consent                                           |
| `ankomst`, `velk-`                   | arrival, and what stands along it on a first visit                  |
| `slange`, `vende`, `brud`, `fang`    | snake, memory, breakout, catch                                      |
| `nat`, `dag`, `skygge`, `sol`        | night, day, shadow, sun                                             |
| `hold`, `aftryk`, `skift`, `boks`    | team, fingerprint, change, something sealed                         |
| `BMO`, `KIT`                         | Bolle med Ost's grade, and the same with coffee and something sweet |

## From the trade

| Word           | What it is                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| ES module      | A script that says which other files it needs. The browser fetches them itself                                           |
| Content policy | A header that says what a page may load and run. An inline script gets in by its hash, a short number made from its text |
| Trusted Types  | A rule in the browser: text only becomes markup through a function the page has named                                    |
| Worker         | A script that runs beside the page, so a long calculation does not hold up a tap                                         |
| Byte range     | A request for one piece of a file. The map reads single tiles out of an archive that way                                 |
| ETag           | A short name for the version of a file. The browser sends it back and hears whether anything has changed                 |
| Passkey        | A key that belongs to one address and stays on the device, opened with a face or a finger instead of a password          |
| Fingerprint    | A short print of a key. Two people read it to each other, and know that they look at the same key                        |
| Proof of work  | A small calculation that has to come with a form. One visitor does not notice it, somebody who sends thousands does      |
| Merkle tree    | Hashes of hashes, up to a single one at the top. Whoever signs that one has signed every line below it                   |
| HKDF           | Makes several keys out of one secret, each good for one thing only                                                       |
| Post-quantum   | Encryption and signatures that are expected to hold against a quantum computer as well                                   |
