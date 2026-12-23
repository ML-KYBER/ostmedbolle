import { setupTitleLetters } from './title-letters.js';
import { setupDarkMode, setupThemeSync } from './dark-mode.js';
import { setupLeaderboard } from './leaderboard.js';
import { setupSoundButton } from './game-session.js';
import { setupInput } from './input.js';
import { setupLogo } from './logo.js';
import { setupTabTitle } from './tab-title.js';
import { setupMenus } from './menus.js';
import { setupSongs } from './songs.js';
import { setupGameLoader } from './game-loader.js';
import { setupArcade, setupGameButtons } from './arcade.js';
import { openPolicy, setupPrivacy } from './privacy.js';
import { introLanded, setupSpaceIntro } from './space-intro.js';
import { setupMapLayer } from './map-layer.js';
import { setupConsoleGreeting } from './console-greeting.js';
import { startFrameLoop } from './frame-loop.js';
import { setupPirateVideo } from './pirate-video.js';
import { setupNewsletter } from './newsletter.js';
import { setupKiosk } from './kiosk.js';
import { openConsent, setupConsent } from './consent.js';
import { setupSign } from './sign.js';
import { setupOpenNow } from './open-now.js';
import { setupUnivers } from './univers.js';
import { hero, query, root } from './dom.js';
import { state } from './state.js';
import { stillTown } from './town-still.js';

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
    import('./town-gate.js').then(gate => gate.counterSpeaks()).catch(() => openConsent()),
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
      await (await import('./welcome.js')).runWelcome();
    } catch (error) {
      root.classList.remove('velkomst');
    }
  try {
    (await import('./town-gate.js')).setupCounter();
  } catch (error) {}
  try {
    const { startStreetGame } = await import('./street-game.js');
    await stillTown();
    startStreetGame();
  } catch (error) {}
  try {
    const { dressStreet } = await import('./street-calendar.js');
    await stillTown();
    dressStreet();
  } catch (error) {}
};
startTown();
