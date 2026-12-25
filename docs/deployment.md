# Deployment

The site runs on ordinary web hosting: a web server that reads `.htaccess`, PHP 8.6 and a Node binary for the replay. A release is an upload over SSH.

| Script                       | What it does                                                            |
| ---------------------------- | ----------------------------------------------------------------------- |
| `tools/deploy.sh`            | The whole public site                                                   |
| `tools/deploy-files.sh LIST` | A dry run for the files in the list. With `go` at the end it sends them |
| `studio/deploy.sh`           | Builds BMO Studio, checks it and sends it                               |

Each of them:

1. checks the syntax of every PHP and JavaScript file;
2. works on a copy, never in the working folder;
3. fills the hashes of all inline scripts and styles into the content policy;
4. sends the files with the right permissions;
5. asks the live site for its key addresses and compares the answers.

`studio/build.mjs` adds an integrity hash to every file and to the import map, and refuses to build when a rule is broken, such as an inline style or an address on another domain.

Files a release replaces are copied first, so it can be taken back. Nothing is deleted on the server by a release.

## What is not in the repository

- Keys and settings. They live in the data folder on the server, outside the web root.
- Two media files that come from elsewhere: a short video in the privacy policy and the 3D figure in the space intro. The code runs without them.

## A new server

There is nothing to install. Every endpoint creates its own database at the first request, and the first key is made the same way. `studio/app/cli/selftest.php` says what is missing.
