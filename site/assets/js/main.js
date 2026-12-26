import { setupTitleLetters } from './front/title-letters.js';
import { setupDarkMode, setupThemeSync } from './front/dark-mode.js';
import { setupLeaderboard } from './scores/leaderboard.js';
import { setupSoundButton } from './games/session.js';
import { setupInput } from './front/input.js';
import { setupLogo } from './front/logo.js';
import { setupTabTitle } from './front/tab-title.js';
import { setupMenus } from './front/menus.js';
import { setupSongs } from './front/songs.js';
import { setupArcade, setupGameButtons } from './games/arcade.js';
import { openPolicy, setupPrivacy } from './privacy/privacy.js';
import { introLanded, setupSpaceIntro } from './intro/space-intro.js';
import { setupMapLayer } from './front/map-layer.js';
import { setupConsoleGreeting } from './front/console-greeting.js';
import { startFrameLoop } from './canvas/frame-loop.js';
import { setupPirateVideo } from './privacy/pirate-video.js';
import { setupNewsletter } from './front/newsletter.js';
import { setupKiosk } from './kiosk/kiosk.js';
import { openConsent, setupConsent } from './privacy/consent.js';
import { setupSign } from './front/sign.js';
import { setupOpenNow } from './front/open-now.js';
import { setupUniverse } from './town/universe.js';
import { hero, query, root } from './front/dom.js';
import { state } from './front/state.js';
import { stillTown } from './town/still.js';

setupTitleLetters();
setupSign();
setupOpenNow();
setupUniverse();
setupDarkMode();
setupLeaderboard();
setupSoundButton();
setupInput();
setupLogo();
setupTabTitle();
setupMenus();
setupSongs();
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
    } catch {
      root.classList.remove('velkomst');
    }
  try {
    (await import('./town/gate.js')).setupCounter();
  } catch {}
  try {
    const { startStreetGame } = await import('./street/game.js');
    await stillTown();
    startStreetGame();
  } catch {}
  try {
    const { dressStreet } = await import('./street/calendar.js');
    await stillTown();
    dressStreet();
  } catch {}
};

startTown();
