import { steder } from '../assets/js/places/place-data.js';
import { setupConsent } from '../assets/js/privacy/consent.js';
import { drawOrList } from '../assets/js/core/graphics.js';
import { setupSiteMenu } from '../assets/js/pages/site-menu.js';
import { byId } from '../assets/js/core/elements.js';
import { showFallback, showPlacesUnderMessage } from './galaxy-list.js';
import { buildGalaxy } from './planets.js';

const galaxy = buildGalaxy(steder);

const start = async () => {
  const view = await import('./view/galaxy-view.js');
  view.start(galaxy);
};

const fallBack = failed => {
  byId('tabt').hidden = !failed;
  if (failed) showPlacesUnderMessage(galaxy);
  else showFallback(galaxy);
};

setupConsent();
setupSiteMenu();
byId('genindlaes').addEventListener('click', () => location.reload());
drawOrList(start, fallBack);
