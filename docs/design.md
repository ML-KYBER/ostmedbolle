# Design

121 grades fit in a table. Here they are a town: every way of looking at the list is a house in the street, the map is the castle, and the visitor is a small astronaut who walks from door to door.

## What it is for

Bolle med Ost's reviews come out in a feed, newest first. Whoever stands on a corner and wants a good bun has to scroll: there is no way to ask for a district, a cheese or a price. The map answers that, and it has to do so with one hand. The rest of the town is for whoever has the time, and most of it asks the same list another question.

## A house says what is inside

Eight of the houses began as one drawing with eight different roofs. Side by side they looked like one toy, bought many times. Now each is a kind of building people in Copenhagen know: Bolleindekset is a merchant's warehouse with a hoist, Bollebørsen an exchange with a twisted spire, Bolletårnet a round tower with a ramp, Bollehoroskopet a fortune teller's pavilion.

![The first five houses of the street, twice. Above they share one front and differ in the roof, below each is a building of its own](images/houses.webp)

Above the street on 19 December 2026, below as it has stood since the 22nd. The Christmas calendar had made room for the tower.

The ground floor never changes. Sign, window, door and board have the same place and size on every house, so the street is read the same way all along and the door is where the thumb was last time. Above the sign a house may do what it likes.

## One hand

No picture was drawn in a drawing program. The scripts in [tools/art/](../tools/art) write them, one file a house, and they share a few habits:

- One ink, `#2B1D14`, in lines two to three and a half units wide.
- Every point of a line is moved a little, by a random number with a fixed seed. The line looks drawn by hand, and the same script always gives the same picture, so a change to a house can be read in a diff.
- Flat colours and one hard shadow. The light comes from the upper left.
- One material per house, in a few short strokes of a darker shade of the wall: brick, stone, copper, tiles.

The 3D pages follow the same rules with other means: colours in hard bands, an outline in ink, hard shadows, and no texture from elsewhere.

## Colour

Ten names carry the site. What turns with the night asks for the name. What looks the same day and night, such as the outline of a bun, has the value.

| Name            | Used for                  | Day       | Night     |
| --------------- | ------------------------- | --------- | --------- |
| `--cream`       | The page                  | `#F9F3E8` | `#141B2F` |
| `--paper`       | Cards and signs           | `#FFF9EE` | `#1E2843` |
| `--ink`         | Text and outlines         | `#2B1D14` | `#EDEFFA` |
| `--ink-soft`    | Quieter text              | `#6B5A4C` | `#A3ABCF` |
| `--line`        | Rules and borders         | ink, 20 % | ink, 20 % |
| `--orange`      | What can be pressed       | `#FF632C` | `#8C8CFF` |
| `--orange-dark` | The same, as text         | `#E0501D` | `#B8AEFF` |
| `--cheese`      | What is worth noticing    | `#FFB43F` | `#8FE3C6` |
| `--jam`         | The third colour          | `#7CC8F2` | `#FF9AC8` |
| `--on`          | Text on a coloured button | `#2B1D14` | `#141B2F` |

Night is the same drawings with the right-hand column. The first try at dark walls multiplied the day's colours, and the street went brown. Now one formula makes them all ([dusk.py](../tools/art/dusk.py)): about half as light, with less colour, and turned a third of the way towards violet. The house the visitor stands at keeps its day colours, so the eye always knows where it is.

The switch between the two is a dusk of nearly three seconds, by way of peach, coral and violet. The colours are registered with the browser as colours, so it can work out the steps itself.

## Type

Two typefaces. Caveat Brush is the hand that paints signs, headings and names. DM Sans is everything that has to be read or compared.

## Movement

- **It says where something lies.** A game or a card rises from below, a page comes in from the side, and going back is the same way in reverse. A house with a page of its own has a film that starts on the house's front and ends on its page. A house that only has a card opens it at once, where it lies.
- **Depth is speed.** There is no perspective in the street. The skyline moves at 28 percent of the street, the back row at 60, the nearest things at 135.
- **One thing at a time.** The houses stand still while the visitor walks. Clocks, flags and smoke start when they stop.
- **The first visit is a walk.** The bun comes in from the left past the capsule he landed in, along the harbour and up to the town gate. Nothing has to be pressed on the way, and the one question the site has is asked where one would expect to be stopped.
- **It can be hurried.** A second tap plays a film three times as fast, and Escape turns around. On the way in from the quay a key or a tap makes him run, and the next one puts him there. The flight through space is the one film that cannot be hurried.
- **It can be left out.** With `prefers-reduced-motion` there are no films, the flight through space is left out altogether, a walk is a step, and the map jumps.

## On a phone

The phone is not the computer made smaller. The map's features sit in a dock at the thumb, and what was a panel at the side is a sheet from below. One house stands in the middle of the street with its neighbours showing on both sides, so there is always somewhere to swipe to. The town is one screen high on every screen, also when the phone is held sideways.

## What went out

- **A front page with a sign and three buttons.** It fitted on one screen, and the pages behind it had no door. In the town each has a house.
- **A bun simulator that was a form.** It opened on a finished bun with the grade already showing. Now the bun is made by hand, one step at a time, and the grade comes when it has been tasted.
- **A title screen.** A first visit opened on the town's name, a hint to scroll and a button. It was a still picture between a flight through space and a town that moves, and all it said was that one could go on. Now one does.
- **The same slide into every house.** A page came in from the side whether it was a stock exchange or a crystal ball. A film for each house with a page of its own took its place.
- **The median of each year** as a price index. That one is [a decision of its own](decisions/price-index.md).

And two ideas that stayed ideas. Houses in 3D on the map would hide the pavement, and the pavement is where one sits in the sun. The 577 cafés we have on a list would drown the bakeries.

## Cheese

The town pays in cheese, and it was important that this stays a game. It is found on the way, it can be spent on a hat or lost in a cave, and it is never bought, sold or exchanged for anything outside. It lives in the visitor's own browser. The house called Kasinoet has five games, no money and nobody who asks for any.
