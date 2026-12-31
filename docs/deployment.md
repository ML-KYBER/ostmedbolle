# Deployment

The site runs on ordinary web hosting: a web server that reads `.htaccess`, PHP 8.5 or newer and a Node binary for the replay. A release is an upload over SSH.

```sh
npm run release -- site          # what would change on the server
npm run release -- site --go     # sends it
npm run release -- studio --go   # the same for BMO Studio
```

Before a release, run `node tools/map/build_fallback.mjs`, so the list of places that travels with the site equals the live publication. It also writes the publication's number to `site/kort/udgivelse.js`, and a browser refuses a live list with a lower one. The release tool does not run it. If BMO Studio is put back from an older backup, the live list's number can be lower than the built-in one, and browsers then keep the built-in list: publish until the number has caught up, or run the tool and release the site.

`tools/release/release.mjs` goes through the same steps every time:

1. **Copy.** It works on a copy in a temporary folder, so nothing half done can be sent.
2. **Check.** Every PHP file and every script has to parse, and no file may hold a word that `NEVER_PUBLISH` in `.env` keeps back.
3. **Finish.** The stylesheets a page names become one file, and the modules it starts with are named in it. Comments are taken out, the credit goes on top of every file, and the hashes of all inline scripts and styles go into the content policy. For Studio every script and stylesheet also gets an integrity hash, and the import map is filled.
4. **Compare.** The server's files are compared by checksum, so only what differs is sent. Files that exist only on the server are listed and left alone.
5. **Send.** Scripts, styles and pictures first, pages and endpoints last, so neither asks for a file that has not arrived. What is replaced is kept on the server in `rollback/`, in a folder named after the time in UTC.
6. **Ask.** The live site is asked for every page and what it loads, and the answers are compared with what was sent. For Studio the header tests run against the live address.

To take a release back, copy its folder in place again. For Studio that is `studio-app` and `studio`:

```sh
ssh ostmedbolle 'cp -a rollback/2026-12-25-17-45/public_html/. public_html/'
```

In December 2026 the databases of the ratings and the newsletter went to schema 3 and Studio's went to 4, and they change the first time the new code opens them. A release from before that cannot be put back by its code alone: fix forward. The databases of the game runs, the names, the ratings, the votes and the newsletter are also cleaned once (`VACUUM`), which needs free disk space about the size of each file. When that fails, the log gets a line and a later request tries again.

A test builds both releases and compares every script, and every rule a page gets, with the source, so the finishing never changes what the code does (`tests/unit/release.test.mjs`).

## When the team has a new key

A member [changes the team's key](decisions/team-key.md) in Studio, under Sikkerhed. The public site has the key in its code, so Studio then refuses to publish until the site has been released with the new one. It looks in the `public_html/` beside it, and where there is none it does not ask.

1. `ssh ostmedbolle php studio-app/studio_admin.php udgivet noegle` prints the finished `TEAM_KEYS` line. The new key stands in it, and beside it the old one with the root of the list it signed last, so that list and no other still counts. If the published list is not in order, the old key is left out, and the command says why.
2. Put the line in `site/assets/js/places/publication.js` and release the site.
3. Publish from Studio. The old key can leave the line at the release after that.

## Putting a backup back

Keep the `studio.sqlite` in use before an older one takes its place. If the team's key was changed after the backup, the newer file has the only copy of the newer key, and that key is what opens the statistics: they are not part of a backup, since the hour that is still open lies there in the clear.

The phones notice that the key is an older one and ask before they use it. The statistics then say that the key does not fit. The button there gives them the older key and deletes the hours it cannot open, so press it only when the newer database is not coming back.

## Updating three.js

The files in `site/assets/three/` are copied out of the npm package by `tools/vendor/three.mjs`, which changes only the import paths. The exact version in `package.json` and the checksum in `package-lock.json` are the pin, and `tests/unit/three-copies.test.mjs` fails when a file is edited by hand.

```sh
npm install --save-dev --save-exact three@<version>
npm run vendor:three
npm test
node --test "tests/browser/pages/tower/*.test.mjs"
node --test "tests/browser/pages/galaxy/*.test.mjs"
node --test "tests/browser/pages/simulator/*.test.mjs"
node --test "tests/browser/sea/*.test.mjs"
node --test "tests/browser/town/welcome/*.test.mjs"
```

A new release also means its number in `THIRD-PARTY.md`. A release can split or rename its files (0.188.0 has no minified build), and then the imports in `site/` and the preload list in `site/index.html` follow what the script wrote. The browser suites do not judge a picture, so somebody looks at the tower, the galaxy, the bakery, the sea and the way into the town.

## What is not in the repository

- Keys and settings. They live in the data folder on the server, outside the web root.
- The mail account. `tools/server/mail-account.sh` takes the host, the user and the password from `.env` ([.env.example](../.env.example) has the names), writes them to `smtp.json` in the data folder and tries the login. Without that file, or without a host in it, nobody gets on the newsletter list: the form still answers ok, no mail leaves, and the log gets the line `a confirmation mail was not sent`.
- Two media files that come from elsewhere: a short video in the privacy policy and the 3D figure in the space intro. The code runs without them.

## The data folder

`data/` lies beside the web root and is `0700`: nobody but the account of the site can open it. The first request that finds no folder makes it so (`data_folder()` in `site/api/lib/storage.php`). Studio does the same for its own folder inside it, and puts the rights back if they have changed (`data_dir_ready()` in `studio/app/database.php`). The databases, the keys and `smtp.json` are `0600` on top of that. Beside them lie `expiry.last`, the time of the last clean-up, and `replay-0.lock` to `replay-3.lock`, one for each replay that may run at once.

The site does not change a folder that is already there. One that was made by hand or copied back needs it once:

```sh
ssh ostmedbolle 'chmod 700 data'
```

## Looking after it

Three tools in `tools/server/` show what visitors have sent and take away what does not belong there: `votes.php`, `ratings.php` and `names.php`. Each is one file that travels with the command, so nothing has to lie on the server. The first two only count what would go until they are told `--yes`.

```sh
ssh ostmedbolle php -- report < tools/server/votes.php
```

## A new server

There is nothing to install, and the mail account is the only thing to set. SQLite 3.26 from 2018 is enough, and a test keeps newer words out of the queries. Both the site and Studio are in production unless they are told otherwise: `BMO_MODE=test` and `STUDIO_MODE=test` only work on PHP's built-in server, and any other mode, or a PHP older than 8.5, gets the answer 500 and a line in the log. The host has to allow `Options`, rewrite rules and headers in `.htaccess`: where it refuses one of them, every page answers 500, so try the file in a folder of its own first. Every endpoint creates its own database at the first request, and the first key is made the same way. `studio/app/cli/selftest.php` says what is missing.
