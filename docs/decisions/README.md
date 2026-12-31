# Decisions

Short records of the choices that shaped the code: what was decided, why, and what it costs. A record is only changed when the decision is.

| Decision                                                         | In one line                                                                  |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [No framework, no bundler](no-framework.md)                      | The code is written, sent and read in the same form                          |
| [Everything from our own domain](own-domain.md)                  | No third party sees a visitor, and the content policy can start from nothing |
| [The map as files](map-as-files.md)                              | Tiles are byte ranges of an archive, read without a tile server              |
| [One database file per feature](one-database-per-feature.md)     | SQLite outside the web root, no database server                              |
| [Always ask for the code again](always-ask-again.md)             | No service worker, no long cache on code                                     |
| [Scores are played again](scores-are-played-again.md)            | The server runs the visitor's inputs through the same game                   |
| [Reviews are signed on the phone](reviews-are-signed.md)         | The browser checks a signature and a Merkle tree before it shows a place     |
| [Passkeys only](passkeys-only.md)                                | Studio has its own origin and no passwords                                   |
| [One key for the team](team-key.md)                              | The server never has it, two people compare it, and it can be changed        |
| [New cryptography beside the old](post-quantum-in-pairs.md)      | Post-quantum algorithms never stand alone                                    |
| [Routes are worked out in the browser](routes-in-the-browser.md) | A walking network of our own and a worker instead of a route service         |
| [Shadows on the graphics chip](shadows-on-the-gpu.md)            | The houses are sent once, only the sun moves                                 |
| [A regression, not a median](price-index.md)                     | Prices are compared for the same kind of bun                                 |
| [Counting only after a yes](statistics-after-a-yes.md)           | And the server cannot read the hours it has closed                           |
| [A yes counts only where a no can be saved](yes-needs-a-no.md)   | Nothing is counted in a browser that could not remember a no                 |
| [Danish outside, English inside](two-languages.md)               | Addresses, ids and text are Danish, code is English                          |
