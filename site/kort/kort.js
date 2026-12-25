import { registerPmtilesProtocol } from './js/map/setup.js';
import { installTrustedTypesPolicy } from './js/map/trusted-types.js';
import { loadMarkerAssets } from './js/map/images.js';
import {
  createMap,
  setupCredits,
  setupMapButtons,
  setupMapInteractions,
  showPlaceCount,
} from './js/map/map.js';
import { closePanel, setupPanelClosing, setupToolbar } from './js/core/panel.js';
import { openPlace } from './js/places/place-card.js';
import { openUnvisited, openUnvisitedLink } from './js/places/unvisited-card.js';
import { setupUnvisited } from './js/places/unvisited.js';
import { showList, showSunny } from './js/places/place-list.js';
import { setupRandomPick } from './js/places/random-pick.js';
import { showQuizResult, startQuiz } from './js/quiz/quiz.js';
import { openCandidate, openVote, withdrawVote } from './js/community/vote.js';
import { openRoute, routeViewChanged, setupRoute } from './js/route/route.js';
import { openMore, setupMore } from './js/core/more-menu.js';
import { openGuess } from './js/guess/guess.js';
import { openAsk, openAskFromHash } from './js/ask/ask.js';
import { openTimeMachine } from './js/time/time-machine.js';
import { openTaste } from './js/taste/taste.js';
import { setupTheme } from './js/core/theme.js';
import { setupJumpMenu } from './js/core/jump-menu.js';
import { setupSun } from './js/sun/sun-button.js';
import { setupListPage } from './js/places/list-page.js';
import {
  forwardTopBarClicks,
  setupDeepLinks,
  setupEmbeddedPage,
  setupHomePortal,
  setupStoryTransition,
} from './js/core/site-links.js';
import { actions } from './js/core/state.js';
import { hasMap, isEmbedded } from './js/core/helpers.js';
import { setupConsent } from '../assets/js/privacy/consent.js';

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
