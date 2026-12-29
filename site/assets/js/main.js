import { hero, query, root } from './front/dom.js';
import { state } from './front/state.js';
import { stillTown } from './town/still.js';

const isCalm = () =>
  !root.classList.contains('velkomst') &&
  !hero.main.inert &&
  state.mode === 'idle' &&
  !state.privacyOpen &&
  !history.state?.kort &&
  !document.querySelector('dialog:modal') &&
  document.visibilityState === 'visible';

const askConsent = ([{ openConsent, setupConsent }, { openPolicy }]) =>
  setupConsent({
    page: 'forside',
    policy: openPolicy,
    choice: query('#cookies-valg'),
    presenter: () =>
      import('./town/gate.js').then(gate => gate.counterSpeaks()).catch(() => openConsent()),
    calm: isCalm,
  });

// Each part is fetched and started for itself, so one that fails takes no other with it.
const PARTS = [
  [import('./front/title-letters.js'), part => part.setupTitleLetters()],
  [import('./front/sign.js'), part => part.setupSign()],
  [import('./front/open-now.js'), part => part.setupOpenNow()],
  [import('./town/universe.js'), part => part.setupUniverse()],
  [import('./front/dark-mode.js'), part => part.setupDarkMode()],
  [import('./scores/leaderboard.js'), part => part.setupLeaderboard()],
  [import('./games/session.js'), part => part.setupSoundButton()],
  [import('./front/input.js'), part => part.setupInput()],
  [import('./front/logo.js'), part => part.setupLogo()],
  [import('./front/tab-title.js'), part => part.setupTabTitle()],
  [import('./front/menus.js'), part => part.setupMenus()],
  [import('./front/songs.js'), part => part.setupSongs()],
  [import('./games/arcade.js'), part => part.setupArcade()],
  [import('./privacy/privacy.js'), part => part.setupPrivacy()],
  [import('./games/arcade.js'), part => part.setupGameButtons()],
  [import('./intro/space-intro.js'), part => part.setupSpaceIntro()],
  [import('./front/map-layer.js'), part => part.setupMapLayer()],
  [import('./front/dark-mode.js'), part => part.setupThemeSync()],
  [import('./front/console-greeting.js'), part => part.setupConsoleGreeting()],
  [import('./canvas/frame-loop.js'), part => part.startFrameLoop()],
  [import('./privacy/pirate-video.js'), part => part.setupPirateVideo()],
  [import('./front/newsletter.js'), part => part.setupNewsletter()],
  [import('./kiosk/kiosk.js'), part => part.setupKiosk()],
  [Promise.all([import('./privacy/consent.js'), import('./privacy/privacy.js')]), askConsent],
];

const files = await Promise.allSettled(PARTS.map(([file]) => file));
files.forEach(({ value, reason }, i) => {
  try {
    if (reason) throw reason;
    PARTS[i][1](value);
  } catch (error) {
    reportError(error);
  }
});
// An intro that could not start must not leave its sky over the town.
if (!state.introPlaying) root.classList.add('no-space');

const startTown = async () => {
  root.classList.add('by-klar');
  if (root.classList.contains('velkomst'))
    try {
      const { runWelcome } = await import('./town/welcome.js');
      const landed = state.introPlaying && (await import('./intro/space-intro.js')).introLanded;
      await runWelcome(landed);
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
