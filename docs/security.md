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
- Limits per network and per day. An address is only kept as a keyed hash, and for the limits the key changes every day. Two things have to be known for longer, so there the key stays the same: that a network has rated or voted for one place before (30 days for a rating, until the round is over for a vote), and how much a network has played (a little over two hours). What is past its time is deleted after a request to any endpoint, at most every five minutes ([expiry.php](../site/api/lib/expiry.php)), and a game's runs when a later game begins. A rating's trace keeps no order and no time, and its day can only be read with the server's key. The databases overwrite what they delete (`secure_delete`).
- Values reach the database through prepared statements only. A failure answers with a short code and nothing else; the log gets one line that says what broke, with nothing in it about the visitor.
- A mail address with a quote, a backslash, a space or an angle bracket is refused, so nothing in it can end a header or a command to the mail server.
- `lib/` cannot be asked for: the web server refuses every script that is not on its list, and shows no folder.

High scores are [played again on the server](decisions/scores-are-played-again.md).

## BMO Studio

- [Passkeys only](decisions/passkeys-only.md), checked by our own code. Before a change Face ID is asked for again if the last time is more than five minutes ago. Publishing, giving a device access and changing a key each ask for their own, which is good for that action once. For the rest of its five minutes it counts for changes to places and reviews, like any other.
- Sessions in a `__Host-` cookie, half an hour idle, twelve hours at most. Only the hash is stored.
- A phone nobody has touched for five minutes forgets the keys, and Face ID brings them back. What is being written stays, but a private note leaves the screen meanwhile.
- Every content field is sealed on its own with XChaCha20-Poly1305. The associated data binds a value to its table, column, row and key version, so values cannot be swapped.
- Drafts and private notes are encrypted in the browser with a key only the members' devices have. The server cannot open them. A draft is saved without asking for Face ID, but signed with the team's key, so a stolen login cannot write over it. [That key](decisions/team-key.md) goes from phone to phone after two people have compared a fingerprint, and it is changed when somebody who had it leaves.
- What a device says about itself decides nothing on the server. Whether a passkey can open the key shows when it does.
- The server's own master key can be changed too. A retired one can be deleted for good on the server with `noegler slet <number>`. It is refused while any value in the database is still sealed with it, and earlier backups carry their own copy of the key.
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
| A former member with a copy of the key     | The team's key is changed, and everything is sealed again with the new one                       |
| A key slipped in by the server             | Two people compare the fingerprint of every new device, and of the team's key                    |
| A phone left open                          | The keys are forgotten after five minutes, and so is the last Face ID                            |
| A stolen login                             | It opens no draft and no note. It can edit reviews for five minutes after its owner's Face ID    |
| Forged mail                                | SPF, DKIM and DMARC set to reject                                                                |
| A stolen database                          | Hashes instead of codes, Studio's content fields sealed, no addresses where they are not needed  |

## The limits

- A phone knows an older team key by a number in the browser's own storage. A new browser, or one that has been emptied, takes the key the server has, once its owner has said yes to that key before.
- A program that plays a game in real time looks like a person who does. One can also work a run out ahead from the seed and send it once that time has passed.
- Ratings are not checked against receipts. The form says so.
- The games count per network, and for IPv6 that is a /64. A line that is given a shorter prefix has many of those, so there the limit is weak and the replay is what holds.
- A browser that does not know Ed25519 checks the Merkle tree alone. That finds a damaged list, not a forged one.
- Whoever takes over the web server controls the code it sends, and could read the hour of statistics that is still open. A stolen copy of the files is another matter: it opens neither the drafts nor the closed hours, and the key that signs reviews lies in it locked. The whole data folder does hold the server's own keys, `secret.key` and Studio's master key, and with them what the server itself seals.
- Changing the team's key protects what is stored from then on. Somebody who copied the old one and has a copy of the database from before the change can still open what was in it.
- The site knows the new key only once it has been released with it. Until then a list signed with the old one still counts, for somebody who can also write to the server.
- Deleting a retired master key writes over its file first. On an SSD, or in the host's own snapshots, that promises nothing about the old bytes.

## Found something?

Write to the address in [security.txt](../site/.well-known/security.txt). Please do not try it out on the live site.
