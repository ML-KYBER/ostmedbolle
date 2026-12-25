# Security

The principle: start from nothing allowed, let in what each page needs, and believe nothing that comes from a browser.

## In the browser

- **Content policy.** `default-src 'none'`, then only the site itself. Inline code is allowed by hash alone, and `tools/deploy.sh` computes the hashes, so there is no `'unsafe-inline'`, no inline event handler and no style attribute. The policy is in [site/.htaccess](../site/.htaccess).
- **Trusted Types.** The front page has one policy for the few places that need it. The map has another that lets through the addresses of its two workers and no HTML at all.
- **Isolation.** COOP, COEP and CORP, no framing by other sites, a strict referrer policy, and a permissions policy that turns off the camera, the microphone, the sensors and the rest of what the site has no use for. The location is left on for the map, which asks when the visitor taps "Nær mig".
- **No third party.** Nothing is loaded from another domain, so there is no script to change at its source.

The test server reads its headers from the same `.htaccess` as production. A page that breaks the policy fails in the tests.

## At the endpoints

Every endpoint goes through the same door, [_faelles.php](../site/api/_faelles.php):

- `POST` only as JSON, from our own origin, checked by `Origin` and `Sec-Fetch-Site`.
- At most 4 KB (64 KB for the inputs of a game) and four levels deep.
- A rating, a vote and a signup need a signed challenge and a small proof of work, solved while the form is filled in.
- Limits per network and per day. An address is only kept as a keyed hash, with a key that changes every day.
- Queries are prepared statements. An error is a short code and nothing else.

High scores are [played again on the server](decisions/scores-are-played-again.md).

## BMO Studio

- [Passkeys only](decisions/passkeys-only.md), checked by our own code, with Face ID asked for again before anything is published, deleted or given access.
- Sessions in a `__Host-` cookie, half an hour idle, twelve hours at most. Only the hash is stored.
- Every content field is sealed on its own with XChaCha20-Poly1305. The associated data binds a value to its table, column, row and key version, so values cannot be swapped.
- Drafts and private notes are encrypted in the browser with a key from the passkey. The server cannot open them.
- [Publishing is signed twice](decisions/reviews-are-signed.md) on the member's phone, with [new cryptography beside the old](decisions/post-quantum-in-pairs.md).
- Every login, change and key event goes into a hash chain that is checked on every load.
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
| Forged reviews                             | Signatures checked by every page                                                                 |
| Forged mail                                | SPF, DKIM and DMARC set to reject                                                                |
| A stolen database                          | Hashes instead of codes, sealed fields, no addresses where they are not needed                   |

## The limits

- A program that plays a game in real time looks like a person who does.
- Ratings are not checked against receipts. The form says so.
- Whoever takes over the web server controls the code it sends, and could read the hour of statistics that is still open. A stolen copy of the files is another matter: it opens neither the drafts nor the closed hours, and the key that signs reviews lies in it locked.

## Found something?

Write to the address in [security.txt](../site/.well-known/security.txt). Please do not try it out on the live site.
