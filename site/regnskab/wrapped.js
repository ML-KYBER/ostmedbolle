import { steder } from '../assets/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { collectFacts } from './facts.js';
import { setupInput } from './input.js';
import { setupLeaving } from './leaving.js';
import { sharePicture } from './share.js';
import { favouriteSlides } from './slides/favourites.js';
import { openingSlides } from './slides/opening.js';
import { recordSlides } from './slides/records.js';
import { closingSlides } from './slides/closing.js';
import { createStory } from './story.js';

setupConsent({ page: 'wrapped' });

const slides = [...openingSlides, ...favouriteSlides, ...recordSlides, ...closingSlides];
const facts = collectFacts(steder);

const story = createStory(slides, facts, {
  start: () => story.start(),
  replay: () => story.show(1),
  share: button => sharePicture(button, facts),
});

setupInput(story);
setupLeaving();
story.show(0);
