import { installTrustedTypesPolicy, registerPmtilesProtocol } from './js/maplibre-setup.js';
import { loadMarkerAssets } from './js/map-images.js';
import {
  createMap,
  setupCredits,
  setupMapButtons,
  setupMapInteractions,
  showPlaceCount,
} from './js/map.js';
import { closePanel, setupPanelClosing, setupToolbar } from './js/panel.js';
import { openPlace } from './js/place-card.js';
import { setupRandomPick, showList } from './js/place-list.js';
import { showQuizResult, startQuiz } from './js/quiz.js';
import { openCandidate, openVote, withdrawVote } from './js/vote.js';
import { setupTheme } from './js/theme.js';
import {
  forwardTopBarClicks,
  setupDeepLinks,
  setupEmbeddedPage,
  setupHomePortal,
  setupStoryTransition,
} from './js/site-links.js';
import { actions } from './js/state.js';
import { isEmbedded } from './js/helpers.js';
import { setupConsent } from '../assets/js/consent.js';

installTrustedTypesPolicy();
registerPmtilesProtocol();
await loadMarkerAssets();
createMap();

Object.assign(actions, {
  closePanel,
  openPlace,
  showList,
  startQuiz,
  showQuizResult,
  openVote,
  openCandidate,
  withdrawVote,
});

setupToolbar();
setupRandomPick();
setupMapInteractions();
setupPanelClosing();
setupMapButtons();
setupTheme();
showPlaceCount();
setupCredits();
setupDeepLinks();
if (isEmbedded) setupEmbeddedPage();
else setupHomePortal();
setupStoryTransition();
forwardTopBarClicks();
setupConsent({ page: 'kort', framed: isEmbedded });
