# Shadows on the graphics chip

**Decision.** Bolle i solskin draws the shadows of the houses in Copenhagen and Frederiksberg for any minute of the year, in the browser.

**Why.** The question is simple: can I sit in the sun with my bun, and until when? The answer changes by the minute. Pictures made in advance would be thousands of pictures per place, and working the shadows out in a script is too slow on a phone.

**How.**

- `tools/kort/skygge/` reads the municipalities' 3D models house by house, works out the height of every roof edge and writes them as vector tiles.
- `site/kort/js/sun/shade-layer.js` sends the edges to the graphics chip once. For each new time only the direction of the sun changes, and the chip stretches every edge into its shadow.
- `site/kort/js/sun/sun-path.js` knows where the sun is.
- The line "sun until 14:20" on a card does not come from the picture. It comes from a skyline measured in advance from each bakery's own door (`site/kort/horisonter.js`), so it also works where the shadows are not drawn.

The tiles were checked against a separate method that follows a ray through the full model. The two agree in 99.2 percent of the samples.

**What it costs.** The models are from about 2011 to 2013, so newer houses are missing, and trees, parasols and clouds are not in them. The map says so.
