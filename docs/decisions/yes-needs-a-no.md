# A yes counts only where a no can be saved

**Decision.** A yes to statistics is used only in a browser that could also save a no.

**Why.** After a no nothing may be counted. A browser that cannot save the no would go on reading the older yes, so a yes is only worth what a no would be.

**How.** The rule is in `site/assets/js/privacy/consent-store.js`. A yes is kept for twelve months. Right before anything is sent, it writes a new random text to a key of its own, `bmo-samtykke-proeve`, reads it back and removes it. It never writes over the answer itself, so a tab with an old copy cannot change it. When the trial fails, nothing is counted.

A no holds at once. When it cannot be saved, the older yes is removed, the no is held in the tab, and it is saved as soon as the browser takes it, unless a newer answer has been saved in the meantime.

**What it costs.**

- A visitor who has said yes is not counted while the browser has no room to save.
- One case is not covered. If a browser could neither save a no nor remove the older yes, and later saves again after that tab is gone, the older yes stands again. We know of no browser that behaves so, and the card tells the visitor how to clear the site's data.
