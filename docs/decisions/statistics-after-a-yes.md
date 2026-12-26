# Counting only after a yes

**Decision.** Nothing is counted before the visitor has said yes, and what is counted cannot be followed back to anybody.

**Why.** The first design counted visits without cookies and without asking. Whether that is allowed is unsettled, and the project's rule is that an unsettled reading means it does not ship. So there is a question, with two answers of the same size and colour.

**How.** After a yes a page sends at most two small messages: one when it has gone quiet, one when it is hidden. `site/api/lib/statistics.php` adds them to totals per hour. There is no visitor id, no address and no combination of values.

When an hour is over, the next request seals it to the team's public key, and from then on the server cannot read it. The numbers are opened in Studio, on the team's own devices.

**What it costs.**

- The numbers cover the visitors who said yes, and Studio says so.
- Four of the eleven pages are counted: the town, the map, the price index and the annual report. Beside them it is counted how often a few things are opened, such as a song, a game or the sun on the map.
- The hour that is still open can be read on the server.
- A lost team key is lost statistics.
