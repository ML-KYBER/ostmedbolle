import { setupTitleLetters } from './page/title-letters.js';
import { setupDarkMode, setupThemeSync } from './page/dark-mode.js';
import { setupLeaderboard } from './scores/leaderboard.js';
import { setupSoundButton } from './games/session.js';
import { setupInput } from './page/input.js';
import { setupLogo } from './page/logo.js';
import { setupTabTitle } from './page/tab-title.js';
import { setupMenus } from './page/menus.js';
import { setupSongs } from './page/songs.js';
import { setupGameLoader } from './games/loader.js';
import { setupArcade, setupGameButtons } from './games/arcade.js';
import { openPolicy, setupPrivacy } from './privacy/privacy.js';
import { introLanded, setupSpaceIntro } from './intro/space-intro.js';
import { setupMapLayer } from './page/map-layer.js';
import { setupConsoleGreeting } from './page/console-greeting.js';
import { startFrameLoop } from './canvas/frame-loop.js';
import { setupPirateVideo } from './privacy/pirate-video.js';
import { setupNewsletter } from './page/newsletter.js';
import { setupKiosk } from './kiosk/kiosk.js';
import { openConsent, setupConsent } from './privacy/consent.js';
import { setupSign } from './page/sign.js';
import { setupOpenNow } from './page/open-now.js';
import { setupUnivers } from './town/universe.js';
import { hero, query, root } from './core/dom.js';
import { state } from './core/state.js';
import { stillTown } from './town/still.js';

setupTitleLetters();
setupSign();
setupOpenNow();
setupUnivers();
setupDarkMode();
setupLeaderboard();
setupSoundButton();
setupInput();
setupLogo();
setupTabTitle();
setupMenus();
setupSongs();
setupGameLoader();
setupArcade();
setupPrivacy();
setupGameButtons();
setupSpaceIntro();
setupMapLayer();
setupThemeSync();
setupConsoleGreeting();
startFrameLoop();
setupPirateVideo();
setupNewsletter();
setupKiosk();
setupConsent({
  page: 'forside',
  policy: openPolicy,
  choice: query('#cookies-valg'),
  presenter: () =>
    import('./town/gate.js').then(gate => gate.counterSpeaks()).catch(() => openConsent()),
  calm: () =>
    !root.classList.contains('velkomst') &&
    !hero.main.inert &&
    state.mode === 'idle' &&
    !state.privacyOpen &&
    !history.state?.kort &&
    !document.querySelector('dialog:modal') &&
    document.visibilityState === 'visible',
});

const startTown = async () => {
  root.classList.add('by-klar');
  if (root.classList.contains('velkomst'))
    try {
      await introLanded;
      await (await import('./town/welcome.js')).runWelcome();
    } catch (error) {
      root.classList.remove('velkomst');
    }
  try {
    (await import('./town/gate.js')).setupCounter();
  } catch (error) {}
  try {
    const { startStreetGame } = await import('./street/game.js');
    await stillTown();
    startStreetGame();
  } catch (error) {}
  try {
    const { dressStreet } = await import('./street/calendar.js');
    await stillTown();
    dressStreet();
  } catch (error) {}
};
startTown();
