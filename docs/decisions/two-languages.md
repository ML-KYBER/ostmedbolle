# Danish outside, English inside

**Decision.** What a visitor can meet is Danish: the text, the addresses, element ids, class names and the keys in the browser's storage. The commands of BMO Studio (`studio/app/cli/`) answer in Danish too, for the team runs them. The code is English: files, functions, variables, tests, commit messages and what the tools tell a developer.

The page's own events are English: they never leave the code. The fields of the endpoints are older than the rule and are both, `sted` and `kode` beside `action` and `token`. They stay, because a page that is open during a release still sends the old ones.

**Why.** An id is part of an address. `/kort/#smagsprofil` is a link a Dane can read aloud, and class names follow the ids they stand beside. Code is read by other developers.

**What it costs.** Two languages meet where the code touches the page: `querySelector('.gade')` in a file called `street.js`. [glossary.md](../glossary.md) has the words. Games, houses and steps whose name is also a key, in an address or in stored data, keep that name as their file name: `games/sim/slange.js`, `bag/steps/dej.js`. The map's data files are addresses themselves and keep theirs too: `kort/steder.js`, `kort/flere.js`.
