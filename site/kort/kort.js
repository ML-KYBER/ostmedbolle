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
import { openUnvisited, openUnvisitedLink } from './js/unvisited-card.js';
import { setupUnvisited } from './js/unvisited.js';
import { setupRandomPick, showList, showSunny } from './js/place-list.js';
import { showQuizResult, startQuiz } from './js/quiz.js';
import { openCandidate, openVote, withdrawVote } from './js/vote.js';
import { openRoute, routeViewChanged, setupRoute } from './js/route.js';
import { openMore, setupMore } from './js/more-menu.js';
import { openGuess } from './js/guess.js';
import { openAsk, openAskFromHash } from './js/ask.js';
import { openTimeMachine } from './js/time-machine.js';
import { openTaste } from './js/taste.js';
import { setupTheme } from './js/theme.js';
import { setupJumpMenu } from './js/jump-menu.js';
import { setupSun } from './js/sun-button.js';
import { setupListPage } from './js/list-page.js';
import {
  forwardTopBarClicks,
  setupDeepLinks,
  setupEmbeddedPage,
  setupHomePortal,
  setupStoryTransition,
} from './js/site-links.js';
import { actions } from './js/state.js';
import { hasMap, isEmbedded } from './js/helpers.js';
import { setupConsent } from '../assets/js/consent.js';

installTrustedTypesPolicy();
registerPmtilesProtocol();
await loadMarkerAssets();
createMap();

Object.assign(actions, {
  closePanel,
  openPlace,
  openUnvisited,
  openUnvisitedLink,
  showList,
  showSunny,
  startQuiz,
  showQuizResult,
  openVote,
  openCandidate,
  withdrawVote,
  openRoute,
  routeViewChanged,
  openMore,
  openGuess,
  openAsk,
  openAskFromHash,
  openTimeMachine,
  openTaste,
});

setupToolbar();
setupRandomPick();
setupMapInteractions();
setupPanelClosing();
setupMapButtons();
setupUnvisited();
if (hasMap()) {
  setupJumpMenu();
  setupSun();
} else setupListPage();
setupRoute();
setupMore();
setupTheme();
showPlaceCount();
setupCredits();
setupDeepLinks();
if (isEmbedded) setupEmbeddedPage();
else setupHomePortal();
setupStoryTransition();
forwardTopBarClicks();
setupConsent({ page: 'kort', framed: isEmbedded });
