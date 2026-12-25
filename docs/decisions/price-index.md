# A regression, not a median

**Decision.** Bolleindekset measures what a bun with cheese costs from year to year with a regression over single visits, not with the median of each year.

**Why.** Bolle med Ost did not eat the same buns every year. They went to other districts and better bakeries, so a plain median mixes rising prices with a changed route. The first version of the page did that, and it was wrong in a way that looked right.

**How.** `site/indeks/hedonic.js` explains the logarithm of a price with the year, the district and the grade, so buns from the same area with the same grade are compared. The intervals come from a bootstrap with a fixed seed, so every visitor sees the same numbers. The result stands beside six series from Statistics Denmark.

The page shows its formulas and sources, and where the data are too thin it says so. A second program in Python, `tools/kort/indeks_reference.py`, computes the same model on its own, and a test compares the two.

**What it costs.** It takes longer to explain than a median. The page does it with a picture first and the method underneath.
