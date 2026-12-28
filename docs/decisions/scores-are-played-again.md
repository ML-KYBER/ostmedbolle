# Scores are played again

**Decision.** A browser never tells the server what a score is. It sends the visitor's inputs, and the server plays the game again with the same code to find the score.

**Why.** Everything a browser sends can be made up. The first version signed a token at the start of a game and trusted the number at the end, which only stops those who do not read the source. This source is open.

**How.**

1. `site/api/score.php` hands out a start token, bound to the game and signed, with a random seed.
2. The rules of a game live in one module without a screen, in `site/assets/js/games/sim/`. They advance in fixed steps of 1/240 second and take whole-number inputs, so the same inputs give the same result on every device.
3. While the game is played, the inputs go to the server in small pieces. The server's clock is compared with the game's as the pieces arrive. A run that gets more than half a minute ahead, stays that far behind, or is longer than the time since it began, is refused.
4. When the score is saved, PHP starts Node on `games/sim/verify.js`, which plays the run and prints the score. At most four runs are played at once, ten seconds each.

Browsers differ in the last digit of a sine. The games therefore use sine, cosine and angle functions of their own, in `games/sim/core.js`. A test plays recorded runs in Chromium, WebKit, Firefox and Node and compares the points.

**What it costs.**

- Rules and pictures have to be kept strictly apart. It is also what makes the games testable.
- The server needs Node.
- A program that plays in real time still looks like a person who does, and one can work a run out ahead from the seed and send it when the time has passed. That is as far as it goes for a list of high scores.
