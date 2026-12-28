# Accessibility

The town is a list first. The houses and people of the street are links and buttons in an HTML list, so a screen reader and a keyboard get the same places in the same order as the eye.

## Rules the code follows

- **Keyboard.** Every game, the town, the tower and the bakery can be played with keys. Escape closes what is open, and focus goes back to the button that opened it. A click or a tap leaves no focus ring; the keyboard always gets one.
- **Nothing hidden takes focus.** A control that cannot be seen cannot be reached. A test walks every page with Tab, also while it loads, and fails on a stop that is invisible, covered or outside the screen.
- **Reduced motion.** `prefers-reduced-motion` has a version of its own everywhere: the walk becomes a step, the map jumps instead of flying, the disco keeps still lights.
- **No flashing.** The disco never flashes more than twice a second.
- **Screen readers.** The speech boxes are labelled dialogs whose full text is there at once; the typing is only how it looks. Icon buttons have names, toggles say whether they are on, results are announced.
- **Text.** The text of the pages is 13.6 px or more. Labels and small print can be smaller: the second line on a house's sign, the words under the map's buttons, the foot of a page, the table of the exchange, the line on the castle about open bakeries. Contrast is checked in both themes, and the pages are tested with text at 200 percent.
- **Touch.** Buttons are about 44 px high, from an iPhone SE at 320 px and up.
- **Not by colour alone.** Charts have a table view, pins carry their grade as a number, and a closed place says "Lukket".

## Where it is not perfect

- Two coloured words on Bolleindekset have a contrast of 3.75 to 1, where 4.5 is asked for.
- The two source links on the map are 17 px high, where 24 is asked for.
- On a phone the line on the castle about open bakeries is 7 px on a screen 320 px wide, and 9 px on an iPhone 13. The smallest labels are 10 px in the town, held sideways, and 9.5 px on the map at 320 px.

On 22 and 23 December 2026 Lighthouse gave 100 on every page but Bolleindekset and the map, which got 96.
