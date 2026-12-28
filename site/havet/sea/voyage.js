import { wornHat } from '../../assets/js/kiosk/hats.js';
import { byId } from '../../assets/js/core/elements.js';
import { FACTS } from '../game/facts.js';
import { createGoal } from '../game/goal.js';
import { createHelp, createTries } from '../game/help.js';
import { RADIO, STUCK } from '../game/lines.js';
import { sea, tell } from '../game/state.js';
import { createReward } from '../hud/reward.js';
import { createBeam } from './beam.js';
import { createBorders } from './borders.js';
import { createControls } from './controls.js';
import { createCrew } from './crew.js';
import { createDirector } from './director.js';
import { createDocking } from './docking.js';
import { createDrift } from './drift.js';
import { createFilm } from './film.js';
import { createFrame } from './frame.js';
import { createFriend } from './friend.js';
import { createGlasses } from './glasses.js';
import { createGull } from './gull.js';
import { createHarbourSet } from './harbour-set.js';
import { createHomecoming } from './homecoming.js';
import { createLamp } from './lamp.js';
import { createMissions } from './mission-desk.js';
import { createOcean } from './ocean.js';
import { createPickups } from './pickups.js';
import { createPilot } from './pilot.js';
import { createRoller } from './roller.js';
import { createShorecraft } from './shorecraft.js';
import { createStall } from './stall.js';
import { createSteering } from './steering.js';
import { createStory } from './story.js';
import { createTags } from './tags.js';
import { createTraffic } from './traffic.js';
import { createShowState, createTrip } from './trip.js';
import { createWeather } from './weather.js';
import { createWildlife } from './wildlife.js';

const BOUGHT = ['koeb', 'pynt', 'fane'];

const BUMPS = { land: RADIO.bump, jetty: RADIO.bump.slice(1), afloat: RADIO.knock };

const createBumps = ({ radio, sound }) => {
  const told = { land: 0, jetty: 0, afloat: 0 };
  return kind => {
    sound.play('bump');
    if (radio.talking) return;
    radio.say(BUMPS[kind][told[kind]++ % BUMPS[kind].length]);
  };
};

const launch = async options => {
  const { canvas, radio, hud, sound, still, onLost, onBack, onStep } = options;
  const used = { horn: false };
  const onBump = createBumps(options);
  const ocean = await createOcean({ canvas, onLost, onBack, onStep, onBump });
  return {
    ...options,
    ocean,
    at: ocean.at,
    places: ocean.places,
    used,
    crew: createCrew({ ocean }),
    gull: createGull({ ocean, sound }),
    traffic: createTraffic({ ocean, sound }),
    weather: await createWeather({ ocean, sound, still }),
    pilot: createPilot({ ocean }),
    docking: createDocking({ ocean }),
    goal: createGoal(),
    tries: createTries(),
    roller: createRoller({ ocean, sound }),
    stall: createStall({ ocean }),
    reward: createReward({ sound }),
    beam: createBeam({ ocean, still }),
    lamp: createLamp({ ocean }),
    story: createStory({ radio, hud, used }),
    night: false,
    busy: false,
    out: false,
    bound: null,
    carried: false,
    offer: null,
    freight: null,
    helm: null,
    film: null,
  };
};

const createNudges = voyage =>
  createHelp({
    onNudge(target, round) {
      voyage.gull.show(target);
      voyage.radio.say(round === 1 ? STUCK.gull : STUCK.gullAgain);
    },
    onOffer(target) {
      voyage.radio.say(target.how);
      voyage.offer = { target, left: 14 };
    },
  });

// The parts read each other when they are made, so the order must hold.
const fitOut = voyage => {
  const { ocean, canvas, hud, radio, sound } = voyage;
  const pickups = createPickups(voyage);
  const controls = createControls(voyage);
  const friend = createFriend(voyage);
  const { act, horn, takeOver, setCourse } = controls;
  Object.assign(voyage, { controls, friend, act, horn, takeOver, setCourse });
  voyage.cheer = pickups.cheer;
  voyage.beast = friend.beast;
  voyage.wildlife = createWildlife({
    ocean,
    sound,
    onSplit: first => {
      if (first) tell('hollandaise');
      radio.say(FACTS.hollandaise.line);
    },
  });
  voyage.steering = createSteering({
    surface: canvas,
    thumb: byId('tommel'),
    onAction: act,
  });
  voyage.drift = createDrift({ ocean, onPick: pickups.pick });
  voyage.glasses = createGlasses({
    ocean,
    steering: voyage.steering,
    hud,
    sound,
    animals: voyage.wildlife.all,
    onLogged: pickups.logged,
  });
  voyage.director = createDirector(voyage);
  voyage.help = createNudges(voyage);
  voyage.missions = createMissions(voyage);
  voyage.borders = createBorders(voyage);
  voyage.paper = createHarbourSet(voyage);
  voyage.homecoming = createHomecoming(voyage);
  voyage.shorecraft = createShorecraft(voyage);
  voyage.tags = createTags(voyage);
};

const spotFor = places => current => {
  const place = places.get(current.to ?? current.id);
  return place?.model && current.x === place.x ? { ...current, ...place.dock } : current;
};

export const createVoyage = async options => {
  const voyage = await launch(options);
  const { ocean, hud, sound, still } = voyage;
  await voyage.crew.wear(wornHat());
  fitOut(voyage);
  Object.assign(voyage, createTrip(voyage), {
    applyState: createShowState(voyage),
    spotOf: spotFor(voyage.places),
    step: createFrame(voyage),
    start: () => ocean.stage.start(voyage.step),
    stop() {
      ocean.stage.stop();
      sound.hush();
    },
    setNight(on) {
      voyage.night = on;
      ocean.setNight(on);
      voyage.wildlife.setNight(on);
    },
    setCalm: on => ocean.setCalm(on || still),
    async readyFilm(host) {
      voyage.film ??= createFilm({ voyage, host, sound, still });
      await voyage.paper.prepare(voyage.night);
    },
    cast: ({ first }) => voyage.film.play({ first }),
  });

  document.addEventListener('cheese:change', event => hud.setBank(event.detail.bank));
  document.addEventListener('sea:change', event => {
    if (BOUGHT.includes(event.detail.what)) voyage.applyState();
  });
  voyage.setCalm(sea().calm);
  voyage.applyState();
  voyage.missions.preload();
  return voyage;
};
