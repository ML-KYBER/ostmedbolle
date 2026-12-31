# Changelog

What a visitor or a reader of the code would notice, newest first. The commits hold the rest.

## 31 December 2026

- BMO Studio: the team's key can be changed. When a device that had it is removed, Studio says so, and one member makes a new key with Face ID. Every draft, private note and closed hour of statistics is sealed again with the new one, also when the phone loses its connection on the way.
- BMO Studio: a new phone gets the key once two people have compared a fingerprint, and a phone that sees the team's key for the first time asks its owner before it uses it.
- BMO Studio: a Face ID counts for one kind of action. Publishing, giving access and changing a key each ask for their own. After five minutes without a touch the phone forgets its keys, and what was being written is still there. A draft is signed when it is saved, so a stolen login cannot write over it.
- BMO Studio: the server no longer believes what a phone says about its own passkey.
- BMO Studio: a phone notices when the server goes back to an older key, the commands do not take the last copy of the key away by accident, and when the last phone is lost the next one makes a new key.
- BMO Studio: a master key that has been replaced can be deleted from the server for good.
- BMO Studio: a backup can also be made where SQLite is older than 2019. The command failed there.
- High scores and the games count per network. With IPv6 one line used to have as many addresses as it liked.
- The site and Studio say whether they run as a test, and neither starts on a PHP older than 8.5.
- three.js is copied from its npm package by a script, and a test holds the copies against it.

## 29 December 2026

- A first visit walks into the town. The title screen with its button is gone: the bun comes in along the quay at Bollehavet, past the capsule he landed in, and up to a town gate where Tælleren asks the counting question. The barrier lifts and he walks on to the castle. A key, a tap or a scroll hurries him.
- On a phone held sideways the whole counting question can be read without scrolling.
- Bollekortet shows the bakeries BMO has not reviewed from the start, as small pale buns under BMO's own. The switch in the globe menu takes them away, and that is remembered.
- A fourth button in the menu at the bottom of the front page leads to the code on GitHub. The name of a button comes up in place of the line above the menu, close to the button it belongs to.
- The privacy text and the README say in four short sentences what the site is and who made it.

## 28 December 2026

- The newsletter asks for a second yes. After a sign-up a mail comes with a link, and only the button behind it puts you on the list. A sign-up nobody confirms is deleted after 48 hours.
- What has run out of time is deleted the next time the site fetches or sends anything: the traces behind ratings and votes, old statistics, yesterday's scores outside the best 200, and sign-ups nobody confirmed. Each of them used to wait until somebody did the same thing again.
- Rows deleted from the databases are wiped from their files, and each file is cleaned once of what was deleted before.
- With less motion asked for, the front page opens on the town without the flight through space.
- The line on Bolleborgen about how many places are open right now can be read on a phone.
- A part of the front page that cannot be fetched no longer takes the others with it. A game that cannot be fetched says so and tries again at a click.
- The menus on Bolleindekset, Bollebørsen and the other pages of numbers come at once. They used to wait for the list of places.
- In a paused or finished game Tab stays inside the card, and a screen reader hears each slide of Bolleregnskabet.
- The sea is sharp again after a slow spell, and it is drawn anew when the window changes size.
- A link with a stray % in its address opens Bollekortet and Bollegalaksen like any other.
- Scores: a run can be saved for two hours after it began, the server plays at most four again at a time, and the cheese game is played again in milliseconds where it took seconds.
- Bollekortet refuses a signed list of places that is older than the one built into the site.
- The privacy text names every key the browser keeps, says what the server keeps with each code and when it deletes, and says that the code is free under the MIT licence.
- BMO Studio: a draft that was changed on another device meanwhile is kept as a draft of its own. It used to be overwritten. Deleting a draft is in the logbook.
- The pitch deck has left the repository. Its address leads to the front page.
- `NOTICE` says what the MIT licence covers, `.github/SECURITY.md` says where to report a hole, and the documents were held against the code line by line.
- GitHub's checks also run BMO Studio's tests and the server's rules under Apache.
- On the quay at Bollehavet the bun walks on the same legs as in the town. They swung from the wrong place and stood still behind a slow finger.
- The gull lands on the mast while the boat sails, stays there when it rolls, and leans with it. It used to float beside the mast.
- The quay has no row of links over the water. Menu leads to the other pages, and Cookies og statistik is its last line.
- A jump on the quay sounds as in the town and lands on the planks, and the rubber duck squeaks.
- On the captain's chart the islands pop up where they lie. In Chrome they slid in from the side.
- Bolleflugten on a phone held sideways: Spil igen and Hjem til byen are both in view when the flight is over.
- Bollesimulatoren: a toasted bun steams as well as the pan, and it never gets darker again after a long proving.
- The page for a wrong address no longer moves sideways while its bun rolls.
- At the first visit both arrows at the edges come up together with the town.
- The quay is seen from as far away as the town. The bun is the same size in both, and he walks just as fast.
- "Læg til i havnen" lays the boat at a berth by the quay. It is the film of casting off played backwards: the camera swings out to the side, the drawn harbour folds up around him, and he hops ashore.
- The jetties at sea are solid. The boat sailed through them, and so did its way in to land.
- Close to land the camera stays over the water. With the bow to the sea it used to end up inside houses and rocks, and on the way in to an island it could sweep right through it.
- The autopilot finds its way out from behind the quay, where it went round in circles.
- A phone turned in the middle of a film at the quay gets a harbour that fits its new shape.
- On a phone held sideways the sun stays in view while Kaptajn Krumme asks for a tap on it.
- The moat at Bolleborgen reads as one: water inside a stone edge, a drawbridge in its chains, and the sea serpent swimming in it. Skyggeborgen has the same moat, with lava.
- One signpost where Skyggelandet begins shows the way to both Skyggeborgen and Bolleflugten. The sign beside Skyggeborgen's gate is gone.
- Lulu stands at Bolleteket's own wall, out of the crowded gap beside it.
- The names over the doors of Bolleborgen hang at one height and never touch, on a phone held sideways too.
- BMO Studio: a draft can be deleted while it is open. That takes Face ID, and it does not go to the bin.

## 27 December 2026

- The code is in one repository with its documentation: smaller modules, rules apart from pictures everywhere, linters, and one way to test. The site looks and behaves as before.
- Most pages stand sooner on a slow phone line: one stylesheet each, and the scripts a page starts with are named in its head.
- You walk into the harbour as into Bolleflugten: stop at the barricade and push once more, or hold left and go straight in. The back button from the sea leaves you at the barricade.
- Bolleteket, Kasinoet and Kiosken open at once, without a film, and a double press presses nothing inside the card. The films are for the houses with a page of their own.
- The Bollebyen sign stands on phones too, with a board under it that points to Havnen.
- It no longer snows in Skyggelandet or past it.
- A signpost at Skyggeborgen shows the way on to Bolleflugten.
- In a low window the logo is small with the counter beside it, clear of the roofs, and the names on the houses keep clear of their frames. On a phone held sideways the counter no longer covers those names, and the welcome's arrow stays off the footer.
- The quay at Bollehavet is walked like the street, on a phone too: a finger, two round arrows, the keys or the wheel, and two fingers zoom. Walking on past the signpost leads back to Bollebyen.
- Kaptajn Krumme starts talking by himself only at the first meeting. After that he waits for you, with a bubble over his head when he has news.
- His story is three short pages whose buttons say what they do, and on a phone you stay in the picture while he talks.
- Everyone who talks in Bollehavet has a softer voice.
- On the quay nothing walks or sails behind an open card, and M opens the chart there as it does at sea.
- A rating on Bollekortet can be deleted straight from its form, and also when the place has closed. Keyboard focus then goes to the name of the place.
- A high score name is no longer lost when the first save fails or its answer never arrives, and a slow answer from one game no longer lands on the card of the next.
- A no to statistics holds at once, also when the browser cannot save it. A yes counts only in a browser that can also save a no, and the site says so when a yes does not count.
- Ratings and votes keep their owner when the browser cannot save anything. They can be changed or taken back while the map is open, and the visitor is told.
- A reply from the server that cannot be read counts as a failure, so a signup or a high score name is only reported as deleted when the server says it is.
- A full day at the newsletter turns nobody away: past 300 confirmations a signup is still taken, and the card says that the mail did not go out.
- The record of each yes to statistics has a daily limit per network. Privatliv og cookies says what is kept for it: a code made from the IP address, removed at the first stored answer the day after.
- The castle gate opens the map on a slow line too. In Chrome the dive could stop before the map's page had begun, and the map stayed away.
- In Folkets næste bolle a candidate that is on the map by now opens its place card, with a way back to the vote, and no bakery card offers a vote for it. As last winner it says that BMO has reviewed it.
- Bolleruten with "Kun åbne steder" no longer suggests a place whose opening hours are not known.
- On a computer the cards of Kasinoet and Bolleteket are wider, and every name and line in them can be read.
- A second finger no longer stops the walk while a round arrow is held, and after a click on an arrow Enter opens the house you stand at.
- Enter opens what you stand at, in the street and on the quay, also when you walked there with the wheel, a finger or a round arrow.
- A short tap on a round arrow or a key moves you one stop, also while the page is busy loading the map.
- Bollehoroskopet with large text: the facts stack, and a long word no longer reaches out of its card.
- Two quick taps on a cheese no longer stop Bollesimulatoren, and a screen reader says how many lives are left in the games.
- A place that is open one day a week says when it opens next, also after it has closed that day.
- Bolleindekset no longer stops at a year with a single visit, and claims no rise or fall when its basis year has fewer than 10. A year that Statistics Denmark has no figure for says "intet tal", not 0,0.
- Bollebørsen no longer mixes two visits from the same day, and a score of zero says "ingen" for the price per point.
- The old address of the Christmas calendar leads to Bolletårnet, which took its place.
- BMO Studio: a publish that fails leaves the public map, the ratings and the vote as they were.
- BMO Studio: a map without a single place cannot be published, and Studio says why.
- BMO Studio: on a screen about as wide as a tablet the preview no longer covers the button that publishes.
- BMO Studio: drafts, and a device that waits for access, show on the home screen as soon as it is unlocked. A review that is reloaded halfway asks for Face ID and goes on, where it showed an empty form before.
- BMO Studio: a score that ends in 5 is rounded up, as on the site. The map comes back after a request that failed, and the keys N and / leave the page alone behind an open sheet.
- BMO Studio: the latest date a visit can have is tomorrow, also on the nights when the clock changes.

## 25 December 2026

- Without WebGL the map, the galaxy and the tower show every place as a list.
- The tests also run in Firefox.

## 23 December 2026

- A film for every house in the town, on the way in and on the way out.
- The harbour comes in behind the castle without covering the town.

## 22 December 2026

- Bollehavet: a harbour, a boat made of bread and eight missions at sea.
- Bolletårnet: every reviewed place in a round tower, walked up and rolled down.
- Bollesimulatoren is a bakery now, with a bun baked by hand in seven steps. It was a form before.
- Ten houses drawn anew, a back row of roofs, and dusk tones at night.

## 20 December 2026

- Bolle i solskin: the shadows of the houses for any minute of the year.
- Flere bagerier: 59 bakeries that have not been reviewed.
- Kiosken sells hats for cheese.

## 19 December 2026

- Afgrunden and Bolleflugten, a runner game in a cave.
- Names on the high scores.
- Bolleindekset compares the same kind of bun with a regression. It was a yearly median before.
- The crown can be stolen, and the police notice.
- A new disco.

## 17 December 2026

- A tour of BMO Studio for those who cannot log in.

## 15 December 2026

- Every high score is played again on the server.
- One stage for all the games.

## 13 and 14 December 2026

- The front page is a town: Bollebyen, with a castle, a welcome and people to talk to.
- Skyggeborgen is the way to BMO Studio.
- Dark mode on every page.

## 11 and 12 December 2026

- Bollebørsen, Bollegalaksen, Bydelskampen, Bollesimulatoren, Bollehoroskopet and a Christmas calendar.
- On the map: walking routes, the daily guess, earlier years, the taste profile and a question box.

## 6 December 2026

- The first list of places signed in BMO Studio drives the map.

## 4 December 2026

- BMO Studio, the newsletter, and statistics that start with a yes.

## 3 December 2026

- Bollekortet with ratings, a monthly vote and a quiz.
- Bolleindekset and Bolleregnskabet.

## 1 and 2 December 2026

- The first front page, the games, the songs, the space intro and dark mode.
