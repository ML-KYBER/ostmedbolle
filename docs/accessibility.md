# Accessibility

The town is a list first. Everything the street shows is a link in an HTML list, so a screen reader and a keyboard get the same places in the same order as the eye.

## Rules the code follows

- **Keyboard.** Every game, the town, the tower and the bakery can be played with keys. Escape closes what is open, and focus goes back to the button that opened it. A click or a tap leaves no focus ring; the keyboard always gets one.
- **Nothing hidden takes focus.** A control that cannot be seen cannot be reached. A test walks every page with Tab, also while it loads, and fails on a stop that is invisible, covered or outside the screen.
- **Reduced motion.** `prefers-reduced-motion` has a version of its own everywhere: the walk becomes a step, the map jumps instead of flying, the disco keeps still lights.
- **No flashing.** The disco never flashes more than twice a second.
- **Screen readers.** The speech boxes are labelled dialogs whose full text is there at once; the typing is only how it looks. Icon buttons have names, toggles say whether they are on, results are announced.
- **Text.** What is there to be read is at least 13.6 px. Labels can be smaller: the second line on a house's sign, the words under the map's buttons, the small print in a table. Contrast is checked in both themes, and the pages are tested with text at 200 percent.
- **Touch.** Buttons are about 44 px high, from an iPhone SE at 320 px and up.
- **Not by colour alone.** Charts have a table view, pins carry their grade as a number, and a closed place says "Lukket".

## Where it is not perfect

- Two coloured words on Bolleindekset have a contrast of 3.75 to 1, where 4.5 is asked for.
- The two source links on the map are 17 px high, where 24 is asked for.
- On a phone the smallest labels are 10 px in the town, held sideways, and 10.6 px on the map.

Lighthouse gives 100 on every page but Bolleindekset and the map, which get 96.
