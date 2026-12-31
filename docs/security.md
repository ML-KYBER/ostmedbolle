# Security

The principle: start from nothing allowed, let in what each page needs, and believe nothing that comes from a browser.

## In the browser

- **Content policy.** `default-src 'none'`, then only the site itself. Inline code is allowed by hash alone, and the release computes the hashes, so there is no `'unsafe-inline'`, no inline event handler and no style attribute. The policy is in [site/.htaccess](../site/.htaccess).
- **Trusted Types.** The front page has one policy for the few places that need it. The map has another that lets through the addresses of its two workers and no HTML at all. The headers name one more, `decodeHTMLEntitiesPolicy`. That one belongs to a Safari extension, and without the name every page would fill the console of a visitor who has it.
- **Isolation.** COOP, COEP and CORP, no framing by other sites, a strict referrer policy, and a permissions policy that turns off the camera, the microphone, the sensors and the rest of what the site has no use for. The location is left on for the map, which asks when the visitor taps "Nær mig".
- **No third party.** Nothing is loaded from another domain, so there is no script to change at its source.

The test server reads its headers from the same `.htaccess` as production. A page that breaks the policy fails in the tests.

## At the endpoints

Every endpoint goes through the same door, [http.php](../site/api/lib/http.php):

- `POST` only as JSON, from our own origin, checked by `Origin` and `Sec-Fetch-Site`. That stops other pages. A script can send any header it likes, and is what the rest of the list is for. One exception: the button behind the link in the confirmation mail is a plain form, and the token in the link is its proof.
- At most 4 KB (64 KB for the inputs of a game, 1 KB for a consent or a count) and four levels deep.
- A rating, a vote and a signup need a signed challenge and a small proof of work, solved while the form is filled in.
- Limits per network and per day. An address is only kept as a keyed hash, and for the limits the key changes every day. Two things have to be known for longer, so there the key stays the same: that a network has rated or voted for one place before (30 days for a rating, until the round is over for a vote), and how much an address has played (a little over two hours). What is past its time is deleted after a request to any endpoint, at most every five minutes ([expiry.php](../site/api/lib/expiry.php)), and a game's runs when a later game begins. A rating's trace keeps no order and no time, and its day can only be read with the server's key. The databases overwrite what they delete (`secure_delete`).
- Values reach the database through prepared statements only. A failure answers with a short code and nothing else; the log gets one line that says what broke, with nothing in it about the visitor.
- A mail address with a quote, a backslash, a space or an angle bracket is refused, so nothing in it can end a header or a command to the mail server.
- `lib/` cannot be asked for: the web server refuses every script that is not on its list, and shows no folder.

High scores are [played again on the server](decisions/scores-are-played-again.md).

## BMO Studio

- [Passkeys only](decisions/passkeys-only.md), checked by our own code, with Face ID asked for again before anyone is given access, and before anything is published or deleted if the last time was more than a few minutes ago.
- Sessions in a `__Host-` cookie, half an hour idle, twelve hours at most. Only the hash is stored.
- Every content field is sealed on its own with XChaCha20-Poly1305. The associated data binds a value to its table, column, row and key version, so values cannot be swapped.
- Drafts and private notes are encrypted in the browser with a key from the passkey. The server cannot open them.
- [Publishing is signed twice](decisions/reviews-are-signed.md) on the member's phone, with [new cryptography beside the old](decisions/post-quantum-in-pairs.md).
- Every login, change and key event, the deleting of a draft among them but not the saving of one, goes into a hash chain that is checked whenever the log or the security page is opened. A new line carries a salt, sealed with it.
- Backups are sealed to a key whose private half is not on the server.
- Subresource Integrity on every script and stylesheet, also in the import map.
- There is no upload endpoint. Photos for the Instagram cards are drawn on the phone and never sent.

## What is guarded against what

| Threat                                     | Guard                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Foreign code in a page                     | Content policy, Trusted Types                                                                    |
| A library changed at its source            | Nothing is loaded from elsewhere; versions are pinned                                            |
| The page inside somebody's frame           | Framing by other sites is refused                                                                |
| A foreign page posting in a visitor's name | Origin checks, and no cookie to misuse                                                           |
| Invented scores                            | The replay                                                                                       |
| Stuffed ballots                            | One vote per browser, proof of work, limits per network, a mean without the top and bottom fifth |
| Forged reviews                             | A signature checked by every page, in every browser that knows Ed25519                           |
| Forged mail                                | SPF, DKIM and DMARC set to reject                                                                |
| A stolen database                          | Hashes instead of codes, Studio's content fields sealed, no addresses where they are not needed  |

## The limits

- A program that plays a game in real time looks like a person who does. One can also work a run out ahead from the seed and send it once that time has passed.
- Ratings are not checked against receipts. The form says so.
- The games count per network, and for IPv6 that is a /64. A line that is given a shorter prefix has many of those, so there the limit is weak and the replay is what holds.
- A browser that does not know Ed25519 checks the Merkle tree alone. That finds a damaged list, not a forged one.
- Whoever takes over the web server controls the code it sends, and could read the hour of statistics that is still open. A stolen copy of the files is another matter: it opens neither the drafts nor the closed hours, and the key that signs reviews lies in it locked. The whole data folder does hold the server's own keys, `secret.key` and Studio's master key, and with them what the server itself seals.
- Removing a member ends the sessions and deletes the passkeys, but the team key stays the same: there is no way yet to replace it. Somebody who copied it out of the browser before leaving could still open old drafts and closed hours of statistics with a copy of the database, or sign a list that counts if they can also write to the server.

## Found something?

Write to the address in [security.txt](../site/.well-known/security.txt). Please do not try it out on the live site.
