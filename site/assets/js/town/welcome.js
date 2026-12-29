import { storage } from '../core/storage.js';
import { twoFrames, wait } from '../core/timing.js';
import { consentChoice } from '../privacy/consent.js';
import { createCamera, hideCrest } from './arrival/camera.js';
import { hurryOnInput } from './arrival/hurry.js';
import { planWalk, walkIn, walkOn } from './arrival/path.js';
import { buildStage } from './arrival/stage.js';
import { askToCount, counterIsHeard, roomForQuestion } from './counter.js';
import { reduced } from './figures.js';
import { standByGate } from './gate.js';
import { askAtCastle } from './herald.js';

const ENTERED = 'bmo-by';
const OPENING_MS = 350;
const PATIENCE_MS = 5000;

// How high the gate's sign reaches, how far its ropes let it down, and how far below the ground
// line his feet stand. In the width of a house.
const SIGN = 1.17;
const ROPE = 0.34;
const FEET = 0.04;
const CLEAR = 10;
const AS_IT_IS = { lift: 0, lowered: 0, crowded: false };

const root = document.documentElement;

const measure = (section, walker) => {
  const figure = walker.getBoundingClientRect().width;
  const house = figure / getComputedStyle(section).getPropertyValue('--figur');
  const [street, sign] = ['.gade-strip', '.gade-strip .gadeskilt b'].map(
    name => section.querySelector(name).getBoundingClientRect().left,
  );
  const signpost = sign - street;
  return planWalk({ width: section.clientWidth, house, figure, home: walker.offsetLeft, signpost });
};

/** The question lies at the bottom of the screen, so the picture is raised to stand on top of it. */
const makeRoom = async (section, { house }) => {
  const ground = section.querySelector('.gade-jord').offsetHeight;
  const lift = Math.max(0, (await roomForQuestion()) + CLEAR + house * FEET - ground);
  const sign = section.clientHeight - ground - lift - house * SIGN;
  const crest = document.querySelector('main > .logo').getBoundingClientRect().bottom;
  const missing = CLEAR - sign;
  const lowered = missing > 0 && missing < house * ROPE ? missing : 0;
  return { lift, lowered, crowded: sign < crest };
};

const greet = async counter => {
  await wait(250);
  const hop = ['0 0', '0 -10px', '0 0', '0 -6px', '0 0'].map(translate => ({ translate }));
  await counter.animate(hop, { duration: 420, easing: 'ease-out' }).finished;
  await wait(200);
};

const setTheStage = async (section, stopping) => {
  const walker = section.querySelector('.bollenaut');
  const stage = await buildStage(section, measure(section, walker));
  const camera = createCamera(section, walker, document.querySelector('main > .logo'));
  const view = { plan: null, ...AS_IT_IS };

  const fit = async () => {
    view.plan = measure(section, walker);
    if (stopping) Object.assign(view, await makeRoom(section, view.plan));
    Object.assign(camera, { home: view.plan.home, crowded: view.crowded });
    stage.fit(view.plan, view.lowered);
  };
  const wayIn = () => walkIn(view.plan, stopping, view.lift);
  return {
    ...stage,
    strike() {
      camera.release();
      stage.strike();
    },
    async standOnQuay() {
      await fit();
      camera.stand(wayIn().frames[0]);
    },
    async standAtGate() {
      await fit();
      hideCrest(view.crowded);
      camera.stand({ spot: view.plan.stop, gone: view.plan.away, lift: view.lift });
    },
    walkIn() {
      stage.begin();
      return hurryOnInput(camera.filmIn(wayIn()));
    },
    walkOn: () => hurryOnInput(camera.filmOn(walkOn(view.plan, view.lift))),
  };
};

/** Stands there while the rest goes on, also when the window gets another size meanwhile. */
const holding = async (stand, until) => {
  await stand();
  addEventListener('resize', stand);
  try {
    await until();
  } finally {
    removeEventListener('resize', stand);
  }
};

const atTheGate = async (scene, calm) => {
  await holding(scene.standAtGate, async () => {
    if (!calm) await greet(scene.counter);
    await askToCount();
  });
  scene.open();
  if (calm) return;
  await wait(OPENING_MS);
  await scene.walkOn();
};

const enterTown = () => {
  storage.set(ENTERED, '1');
  root.classList.remove('velkomst', 'velk-klar', 'velk-hoej');
};

const arrive = async (scene, { stopping, calm, landed }) => {
  if (!stopping) scene.open();
  await holding(calm ? scene.standAtGate : scene.standOnQuay, async () => {
    root.classList.add('velk-klar');
    await twoFrames();
    await landed;
  });
  if (!calm) await scene.walkIn();
  if (stopping) await atTheGate(scene, calm);
};

/** On a slow line the town is worth more than the way to it, so the quay is not waited for long. */
const inTime = async (building, landed) => {
  const late = Promise.resolve(landed).then(() => wait(PATIENCE_MS));
  const built = building.catch(() => null);
  const scene = await Promise.race([built, late]);
  if (scene) return scene;
  built.then(stage => stage?.strike());
  await landed;
  return null;
};

/** The first visit: he comes in along the quay, is asked at the gate and walks on into the town. */
export async function runWelcome(landed) {
  const section = document.querySelector('.gade');
  const strip = section.querySelector('.gade-strip');
  const stopping = !consentChoice();
  const calm = reduced();
  let scene = null;
  strip.inert = true;
  try {
    if (stopping || !calm) {
      scene = await inTime(setTheStage(section, stopping), landed);
      if (scene) await arrive(scene, { stopping, calm, landed });
    }
  } finally {
    scene?.strike();
    strip.inert = false;
    enterTown();
  }
  standByGate();
  await counterIsHeard();
  await askAtCastle().catch(() => null);
}
