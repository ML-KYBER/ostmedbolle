# Passkeys only

**Decision.** BMO Studio lives on its own subdomain with its own code, database and content policy, and the only way in is a passkey.

**Why.** Studio holds the reviews before they are public. A password can be guessed, reused, given away or typed into the wrong page; a passkey is bound to the address and unlocked with a face or a finger. The people who use it write reviews on a phone, where a passkey is also the shortest way in.

A subdomain is an origin of its own. A mistake on a public page cannot reach Studio's session, and Studio can have a stricter policy than a playful site needs.

**How.** `studio/app/webauthn.php` checks the answer from the browser step by step: a challenge that works once and for two minutes, the exact origin, the hash of the domain, the flags for presence and verification, the signature and the counter. `studio/app/cbor.php` reads the format it arrives in. Members join with a link that works once and for a day. Editing and deleting ask for Face ID again when the last time is more than five minutes ago. Publishing, giving a device access and changing a key each ask for a Face ID of their own, which counts for that one action and is used up by it (`stepup_require()` in `studio/app/session.php`).

**Why by hand.** The check is 350 lines and the reader 280, with a specification behind both. A library would have brought a package manager to the server and more code than it replaced. The tests in `tests/studio/attack/` try the known ways around it.

**What it costs.** Somebody who loses every device needs a new invitation from a teammate, or from the command line on the server.
