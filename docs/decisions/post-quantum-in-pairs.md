# New cryptography beside the old

**Decision.** Where Studio signs or wraps a key, it uses a post-quantum algorithm and a classic one together. ML-DSA-87 stands beside Ed25519, ML-KEM-1024 beside X25519.

**Why.** What is recorded today can be opened by a quantum computer later, so keys that protect drafts and backups should not rest on elliptic curves alone. The new algorithms are young. In a pair, a flaw in either of them opens nothing.

**How.** The two shared secrets are combined with HKDF-SHA-512 before anything is encrypted (`studio/public/assets/js/keys/hybrid-wrap.js`). Browsers that have the algorithms in WebCrypto use them. The others load a pinned copy of the noble libraries from our own domain. PHP has none of them yet, so `studio/app/pq.php` asks a small Node helper that uses OpenSSL. If the helper does not answer, nothing is published.

**What it costs.**

- Larger signatures and keys: an ML-DSA-87 signature is 4,627 bytes, an Ed25519 signature 64.
- The public pages check only the Ed25519 signature, since few browsers can check the other one yet. Studio checks both.
- One more moving part on the server.
