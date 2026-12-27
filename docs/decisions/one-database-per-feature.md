# One database file per feature

**Decision.** Ratings, votes, the runs of the games, the names on the high scores, newsletter, statistics and consent each have an SQLite file of their own, in a folder outside the web root. The high scores themselves are one JSON file.

**Why.** The data are small counts and short lists with few writes. A database server would be one more thing to run, to log in to and to protect. With a file per feature a fault or a flood in one stops that feature and nothing else, and a feature can be moved or deleted together with its data.

**How.** `open_database()` in `site/api/lib/database.php` creates a file's tables at the first request, under a lock and with a version number, so a new server needs no installation and a new version upgrades itself. Two are different: consent makes its two tables when it writes, and Studio makes the database for the statistics, because it has the key they are sealed with.

The high scores are read as a whole and written as a whole, a list per game, so there is nothing for a database to look up. `score-list.php` changes the file under a lock. A save holds the write lock of the names while it changes `scores.json`, so a save that fails takes no name. Whatever needs both locks takes the names first.

**What it costs.**

- One writer at a time per file. A rating, a vote and a run take the write lock at once and wait up to five seconds. Counting and consent give up after 50 milliseconds: a number is never worth a visitor's time.
- No queries across features. Nothing on the site needs one.
