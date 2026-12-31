# Reviews are signed on the phone

**Decision.** The list of places is published from BMO Studio as one file with two signatures, made on the member's own phone. Every page checks the file before it shows a place.

**Why.** The list is what the whole site stands on: the map, the price index, the exchange, the galaxy and the tower all read it. If somebody got into the server they should not be able to give a bakery another grade without it showing.

**How.**

1. On publishing, the member's browser gets the complete list, one entry per place. It hashes the entries into a Merkle tree and compares it with the tree it signed last time.
2. A sheet names every place that is added, changed, hidden or removed. The member confirms with Face ID and signs the root of the tree, once with Ed25519 and once with ML-DSA-87.
3. The server builds the list again from its own data, checks both signatures and writes the file.
4. `site/api/steder.php` hands the file out. `site/assets/js/places/publication.js` checks the Ed25519 signature and the whole tree against a public key that is part of the site's own code. A browser that does not know Ed25519 checks the tree alone.

An entry that does not match its hash is left out. A wrong root or signature rejects the file, and so does a number lower than that of the list built into the site (`site/kort/udgivelse.js`). The page then falls back to the built-in list, so there is always a map. The same happens when there is no answer within a second, or the file is not read within four more.

**What it costs.**

- A [new team key](team-key.md) means a release of the public site, since the key is in its code. Until then Studio publishes nothing.
- The check is only as good as the code that makes it. Whoever controls the web server controls that code too. [security.md](../security.md) says what that means.
