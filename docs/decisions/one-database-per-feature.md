# One database file per feature

**Decision.** Ratings, votes, scores, newsletter, statistics and consent each have an SQLite file of their own, in a folder outside the web root.

**Why.** The data are small counts and short lists with few writes. A database server would be one more thing to run, to log in to and to protect. With a file per feature a fault or a flood in one stops that feature and nothing else, and a feature can be moved or deleted together with its data.

Each file creates its tables at the first request, under a lock and with a version number, so a new server needs no installation and a new version upgrades itself.

**What it costs.**

- One writer at a time per file. A rating, a vote and a score take the write lock at once and wait up to five seconds. Counting and consent give up after 50 milliseconds: a number is never worth a visitor's time.
- No queries across features. Nothing on the site needs one.
